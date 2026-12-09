import { Prisma } from "@prisma/client";
import httpStatus from "http-status";
import prisma from "../../utils/prisma";
import AppError from "../../errors/AppError";
import { logAudit } from "../../utils/audit";

export interface StockCheckRequestItem {
  serviceId: string;
  quantity?: number | null;
}

const ACTIVE_EVENT_STATUSES = [
  "DRAFT",
  "PLANNING",
  "BOOKING_IN_PROGRESS",
  "PARTIALLY_CONFIRMED",
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
] as const;

export const normalizeDateWindow = (dateInput: Date | string) => {
  let rawKey: string;
  if (dateInput instanceof Date) {
    if (isNaN(dateInput.getTime())) {
      throw new AppError(httpStatus.BAD_REQUEST, "Invalid event date format!");
    }
    rawKey = dateInput.toISOString().slice(0, 10);
  } else {
    const str = String(dateInput || "").trim();
    const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) {
      rawKey = match[1];
    } else {
      const parsed = new Date(str);
      if (isNaN(parsed.getTime())) {
        throw new AppError(httpStatus.BAD_REQUEST, "Invalid event date format!");
      }
      rawKey = parsed.toISOString().slice(0, 10);
    }
  }

  return {
    dateKey: rawKey,
    dateOnly: new Date(`${rawKey}T00:00:00.000Z`),
    dayStart: new Date(`${rawKey}T00:00:00.000Z`),
    dayEnd: new Date(`${rawKey}T23:59:59.999Z`),
  };
};

/**
 * Concurrency-safe, transaction-scoped service stock verification & reservation.
 * Locks each requested Service row (`SELECT ... FOR UPDATE` in sorted ID order to prevent deadlocks),
 * blocks full/disabled dates, merges duplicate items, and prevents overbooking past `dailyStock`
 * or date-specific `ServiceDateStock` overrides.
 */
const assertAndReserveServiceStockTx = async (
  tx: Prisma.TransactionClient,
  params: {
    eventDate?: Date | string | null;
    requestedServices: StockCheckRequestItem[];
    excludeEventId?: string;
  }
) => {
  const dateWindow = params.eventDate ? normalizeDateWindow(params.eventDate) : null;

  if (dateWindow) {
    // Check if the date is explicitly BLOCKED by Admin
    const dateBlock = await tx.eventDateBlock.findUnique({
      where: { date: dateWindow.dateOnly },
    });
    if (dateBlock && dateBlock.status === "BLOCKED") {
      throw new AppError(
        httpStatus.CONFLICT,
        `Bookings are blocked on ${dateWindow.dateKey}${dateBlock.reason ? ` (${dateBlock.reason})` : ""}. Please choose another date.`
      );
    }
  }

  // Aggregate & strictly sanitize quantities per serviceId so duplicate lines cannot bypass stock
  const qtyMap = new Map<string, number>();
  for (const item of params.requestedServices || []) {
    if (!item?.serviceId) continue;
    const rawQty = item.quantity === undefined || item.quantity === null ? 1 : Number(item.quantity);
    if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > 100) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        "Invalid service quantity. Quantity must be a whole number between 1 and 100."
      );
    }
    qtyMap.set(item.serviceId, (qtyMap.get(item.serviceId) || 0) + rawQty);
  }

  if (qtyMap.size === 0) {
    return;
  }

  // Sort IDs deterministically to guarantee deadlock-free lock acquisition across concurrent transactions
  const sortedServiceIds = Array.from(qtyMap.keys()).sort();

  const lockedServices = await tx.$queryRaw<
    Array<{
      id: string;
      name: string;
      dailyStock: number;
      isActive: boolean;
      deletedAt: Date | null;
    }>
  >`
    SELECT id, name, "dailyStock", "isActive", "deletedAt"
    FROM "services"
    WHERE id IN (${Prisma.join(sortedServiceIds)})
    ORDER BY id ASC
    FOR UPDATE
  `;

  const lockedMap = new Map(lockedServices.map((s) => [s.id, s]));

  // Verify every requested service exists, is active, and not soft-deleted
  for (const serviceId of sortedServiceIds) {
    const svc = lockedMap.get(serviceId);
    if (!svc || svc.deletedAt !== null || !svc.isActive) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        `One or more selected services are unavailable or inactive.`
      );
    }
  }

  // If no eventDate is selected yet (draft), still strictly reject zero-stock / exceeded dailyStock services
  if (!dateWindow) {
    const outOfStockMessages: string[] = [];
    for (const serviceId of sortedServiceIds) {
      const svc = lockedMap.get(serviceId)!;
      const requestedQty = qtyMap.get(serviceId) || 1;
      if (svc.dailyStock <= 0 || requestedQty > svc.dailyStock) {
        outOfStockMessages.push(
          svc.dailyStock <= 0
            ? `${svc.name} is currently out of stock (0 daily stock)`
            : `${svc.name} only has ${svc.dailyStock} slot(s) per day (requested ${requestedQty})`
        );
      }
    }

    if (outOfStockMessages.length > 0) {
      throw new AppError(
        httpStatus.CONFLICT,
        `Out of stock: ${outOfStockMessages.join("; ")}. Cannot add out-of-stock services to an event.`
      );
    }
    return;
  }

  const { dateKey, dateOnly, dayStart, dayEnd } = dateWindow;

  // Fetch date-specific stock overrides & current bookings on this date inside the locked transaction
  const [dateOverrides, existingSelections] = await Promise.all([
    tx.serviceDateStock.findMany({
      where: {
        serviceId: { in: sortedServiceIds },
        date: dateOnly,
      },
    }),
    tx.eventServiceSelection.findMany({
      where: {
        serviceId: { in: sortedServiceIds },
        status: { not: "CANCELLED" },
        event: {
          ...(params.excludeEventId ? { id: { not: params.excludeEventId } } : {}),
          eventDate: { gte: dayStart, lte: dayEnd },
          status: { notIn: ["CANCELLED", "ARCHIVED"] },
          isActive: true,
        },
      },
      select: {
        serviceId: true,
        quantity: true,
      },
    }),
  ]);

  const overrideMap = new Map(dateOverrides.map((o) => [o.serviceId, o]));
  const bookedQtyMap = new Map<string, number>();
  for (const sel of existingSelections) {
    const qty = Math.max(1, Number(sel.quantity || 1));
    bookedQtyMap.set(sel.serviceId, (bookedQtyMap.get(sel.serviceId) || 0) + qty);
  }

  const exceededMessages: string[] = [];
  for (const serviceId of sortedServiceIds) {
    const svc = lockedMap.get(serviceId)!;
    const override = overrideMap.get(serviceId);
    const effectiveStock = override ? override.stockLimit : svc.dailyStock;
    const alreadyBooked = bookedQtyMap.get(serviceId) || 0;
    const remaining = Math.max(0, effectiveStock - alreadyBooked);
    const requestedQty = qtyMap.get(serviceId) || 1;

    if (requestedQty > remaining) {
      exceededMessages.push(
        remaining === 0
          ? `${svc.name} is sold out on ${dateKey} (${alreadyBooked}/${effectiveStock} slots booked)`
          : `${svc.name} only has ${remaining} slot(s) left on ${dateKey} (requested ${requestedQty}, daily limit ${effectiveStock})`
      );
    }
  }

  if (exceededMessages.length > 0) {
    throw new AppError(
      httpStatus.CONFLICT,
      `Stock limit reached: ${exceededMessages.join("; ")}. Please pick another date or reduce quantity.`
    );
  }
};

/**
 * Public / Client availability checker for a given YYYY-MM-DD date.
 */
const getDateStockAvailability = async (
  dateStr: string,
  serviceIds?: string[],
  excludeEventId?: string
) => {
  if (!dateStr) {
    throw new AppError(httpStatus.BAD_REQUEST, "Date query parameter is required (YYYY-MM-DD)");
  }

  const { dateKey, dateOnly, dayStart, dayEnd } = normalizeDateWindow(dateStr);

  const [services, dateOverrides, bookedSelections, dateBlock] = await Promise.all([
    prisma.service.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        ...(serviceIds && serviceIds.length > 0 ? { id: { in: serviceIds } } : {}),
      },
      select: {
        id: true,
        name: true,
        slug: true,
        dailyStock: true,
      },
    }),
    prisma.serviceDateStock.findMany({
      where: {
        date: dateOnly,
        ...(serviceIds && serviceIds.length > 0 ? { serviceId: { in: serviceIds } } : {}),
      },
    }),
    prisma.eventServiceSelection.findMany({
      where: {
        ...(serviceIds && serviceIds.length > 0 ? { serviceId: { in: serviceIds } } : {}),
        status: { not: "CANCELLED" },
        event: {
          ...(excludeEventId ? { id: { not: excludeEventId } } : {}),
          eventDate: { gte: dayStart, lte: dayEnd },
          status: { in: [...ACTIVE_EVENT_STATUSES] },
          isActive: true,
        },
      },
      select: {
        serviceId: true,
        quantity: true,
      },
    }),
    prisma.eventDateBlock.findUnique({
      where: { date: dateOnly },
    }),
  ]);

  const isDateBlocked = dateBlock?.status === "BLOCKED";
  const overrideMap = new Map(dateOverrides.map((o) => [o.serviceId, o]));
  const bookedQtyMap = new Map<string, number>();

  for (const sel of bookedSelections) {
    const qty = Math.max(1, Number(sel.quantity || 1));
    bookedQtyMap.set(sel.serviceId, (bookedQtyMap.get(sel.serviceId) || 0) + qty);
  }

  const serviceStocks: Record<
    string,
    {
      serviceId: string;
      serviceName: string;
      dailyStock: number;
      effectiveStock: number;
      bookedCount: number;
      remainingStock: number;
      isSoldOut: boolean;
      isDateOverridden: boolean;
      note: string | null;
    }
  > = {};

  const bookedServiceIds: string[] = [];
  const conflicts: Array<{ serviceId: string; serviceName: string; remainingStock: number; effectiveStock: number }> = [];

  for (const svc of services) {
    const override = overrideMap.get(svc.id);
    const effectiveStock = isDateBlocked ? 0 : override ? override.stockLimit : svc.dailyStock;
    const bookedCount = bookedQtyMap.get(svc.id) || 0;
    const remainingStock = Math.max(0, effectiveStock - bookedCount);
    const isSoldOut = remainingStock <= 0;

    serviceStocks[svc.id] = {
      serviceId: svc.id,
      serviceName: svc.name,
      dailyStock: svc.dailyStock,
      effectiveStock,
      bookedCount,
      remainingStock,
      isSoldOut,
      isDateOverridden: Boolean(override),
      note: override?.note || null,
    };

    if (isSoldOut) {
      bookedServiceIds.push(svc.id);
      conflicts.push({
        serviceId: svc.id,
        serviceName: svc.name,
        remainingStock,
        effectiveStock,
      });
    }
  }

  return {
    date: dateKey,
    isDateBlocked,
    blockReason: dateBlock?.reason || null,
    available: !isDateBlocked && bookedServiceIds.length === 0,
    bookedServiceIds,
    serviceStocks,
    conflicts,
  };
};

/**
 * Admin ERP Stock Overview:
 * Shows stock status per service on `targetDate` (plus all events booked per service on that date)
 * AND a full upcoming ledger showing which service is booked on which date & event.
 */
const getAdminStockOverview = async (params: { date?: string; serviceId?: string }) => {
  const todayKey = new Date().toISOString().slice(0, 10);
  const { dateKey, dateOnly, dayStart, dayEnd } = normalizeDateWindow(params.date || todayKey);
  const todayStart = new Date(`${todayKey}T00:00:00.000Z`);

  const [services, dateOverrides, selectionsOnDate, upcomingSelections, upcomingOverrides, dateBlock] =
    await Promise.all([
      prisma.service.findMany({
        where: {
          deletedAt: null,
          ...(params.serviceId ? { id: params.serviceId } : {}),
        },
        include: {
          category: { select: { id: true, name: true, slug: true } },
        },
        orderBy: [{ category: { displayOrder: "asc" } }, { name: "asc" }],
      }),
      prisma.serviceDateStock.findMany({
        where: { date: dateOnly },
      }),
      prisma.eventServiceSelection.findMany({
        where: {
          status: { not: "CANCELLED" },
          ...(params.serviceId ? { serviceId: params.serviceId } : {}),
          event: {
            eventDate: { gte: dayStart, lte: dayEnd },
            status: { notIn: ["CANCELLED", "ARCHIVED"] },
            isActive: true,
          },
        },
        include: {
          event: {
            select: {
              id: true,
              eventNo: true,
              title: true,
              eventDate: true,
              eventTime: true,
              venue: true,
              status: true,
              user: { select: { name: true, phone: true, email: true } },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.eventServiceSelection.findMany({
        where: {
          status: { not: "CANCELLED" },
          ...(params.serviceId ? { serviceId: params.serviceId } : {}),
          event: {
            eventDate: { gte: todayStart },
            status: { notIn: ["CANCELLED", "ARCHIVED"] },
            isActive: true,
          },
        },
        include: {
          service: {
            select: {
              id: true,
              name: true,
              dailyStock: true,
              category: { select: { name: true } },
            },
          },
          event: {
            select: {
              id: true,
              eventNo: true,
              title: true,
              eventDate: true,
              eventTime: true,
              venue: true,
              status: true,
              user: { select: { name: true, phone: true } },
            },
          },
        },
        orderBy: [{ event: { eventDate: "asc" } }, { createdAt: "asc" }],
      }),
      prisma.serviceDateStock.findMany({
        where: { date: { gte: todayStart } },
      }),
      prisma.eventDateBlock.findUnique({
        where: { date: dateOnly },
      }),
    ]);

  const overrideMap = new Map(dateOverrides.map((o) => [o.serviceId, o]));
  const upcomingOverrideMap = new Map(
    upcomingOverrides.map((o) => [`${o.serviceId}::${o.date.toISOString().slice(0, 10)}`, o.stockLimit])
  );

  // Group bookings on selected date by serviceId
  const bookingsByService = new Map<string, any[]>();
  const bookedQtyByService = new Map<string, number>();

  for (const sel of selectionsOnDate) {
    const qty = Math.max(1, Number(sel.quantity || 1));
    bookedQtyByService.set(sel.serviceId, (bookedQtyByService.get(sel.serviceId) || 0) + qty);
    const list = bookingsByService.get(sel.serviceId) || [];
    list.push({
      selectionId: sel.id,
      quantity: qty,
      eventId: sel.event.id,
      eventNo: sel.event.eventNo,
      eventTitle: sel.event.title,
      eventDate: sel.event.eventDate,
      eventTime: sel.event.eventTime,
      venue: sel.event.venue,
      eventStatus: sel.event.status,
      clientName: sel.event.user?.name || "Client",
      clientPhone: sel.event.user?.phone || "",
    });
    bookingsByService.set(sel.serviceId, list);
  }

  let totalDailyCapacity = 0;
  let totalBookedOnDate = 0;
  let soldOutCount = 0;
  let lowStockCount = 0;

  const isDateBlocked = dateBlock?.status === "BLOCKED";

  const items = services.map((svc) => {
    const override = overrideMap.get(svc.id);
    const effectiveStock = isDateBlocked ? 0 : override ? override.stockLimit : svc.dailyStock;
    const bookedQty = bookedQtyByService.get(svc.id) || 0;
    const remainingStock = Math.max(0, effectiveStock - bookedQty);
    const isSoldOut = svc.isActive && remainingStock <= 0;
    const isLowStock = svc.isActive && remainingStock === 1 && effectiveStock > 1;

    if (svc.isActive) {
      totalDailyCapacity += effectiveStock;
      totalBookedOnDate += bookedQty;
      if (isSoldOut) soldOutCount += 1;
      else if (isLowStock) lowStockCount += 1;
    }

    return {
      serviceId: svc.id,
      serviceName: svc.name,
      slug: svc.slug,
      categoryName: svc.category?.name || "Uncategorized",
      isActive: svc.isActive,
      pricingModel: svc.pricingModel,
      basePrice: Number(svc.basePrice || 0),
      defaultDailyStock: svc.dailyStock,
      effectiveStock,
      bookedQty,
      remainingStock,
      isDateOverridden: Boolean(override),
      overrideNote: override?.note || null,
      isSoldOut,
      isLowStock,
      bookings: bookingsByService.get(svc.id) || [],
    };
  });

  // Compute aggregated usage per (serviceId, dateKey) for upcoming bookings ledger
  const upcomingUsageMap = new Map<string, number>();
  for (const sel of upcomingSelections) {
    if (!sel.event.eventDate) continue;
    const dKey = sel.event.eventDate.toISOString().slice(0, 10);
    const k = `${sel.serviceId}::${dKey}`;
    upcomingUsageMap.set(k, (upcomingUsageMap.get(k) || 0) + Math.max(1, Number(sel.quantity || 1)));
  }

  const upcomingBookings = upcomingSelections
    .filter((sel) => Boolean(sel.event.eventDate))
    .map((sel) => {
      const dKey = sel.event.eventDate!.toISOString().slice(0, 10);
      const k = `${sel.serviceId}::${dKey}`;
      const limit = upcomingOverrideMap.get(k) ?? sel.service.dailyStock;
      const totalUsedOnDay = upcomingUsageMap.get(k) || 1;
      return {
        selectionId: sel.id,
        date: dKey,
        serviceId: sel.serviceId,
        serviceName: sel.service.name,
        categoryName: sel.service.category?.name || "Uncategorized",
        quantity: Math.max(1, Number(sel.quantity || 1)),
        totalUsedOnDay,
        stockLimitOnDay: limit,
        eventId: sel.event.id,
        eventNo: sel.event.eventNo,
        eventTitle: sel.event.title,
        eventTime: sel.event.eventTime,
        venue: sel.event.venue,
        eventStatus: sel.event.status,
        clientName: sel.event.user?.name || "Client",
        clientPhone: sel.event.user?.phone || "",
      };
    });

  return {
    date: dateKey,
    isDateBlocked,
    blockReason: dateBlock?.reason || null,
    summary: {
      totalServices: items.filter((i) => i.isActive).length,
      totalDailyCapacity,
      totalBookedOnDate,
      totalRemainingOnDate: Math.max(0, totalDailyCapacity - totalBookedOnDate),
      soldOutCount,
      lowStockCount,
      upcomingBookingsCount: upcomingBookings.length,
    },
    items,
    upcomingBookings,
  };
};

const updateDefaultDailyStock = async (serviceId: string, dailyStock: number, adminId?: string) => {
  if (!Number.isInteger(dailyStock) || dailyStock < 0 || dailyStock > 100) {
    throw new AppError(httpStatus.BAD_REQUEST, "Daily stock must be a whole number between 0 and 100.");
  }

  const existing = await prisma.service.findUnique({ where: { id: serviceId } });
  if (!existing || existing.deletedAt) {
    throw new AppError(httpStatus.NOT_FOUND, "Service not found!");
  }

  const updated = await prisma.service.update({
    where: { id: serviceId },
    data: { dailyStock },
    include: { category: true },
  });

  await logAudit({
    actorId: adminId,
    action: "UPDATE_SERVICE_DEFAULT_STOCK",
    entity: "Service",
    entityId: serviceId,
    before: { dailyStock: existing.dailyStock },
    after: { dailyStock },
  });

  return updated;
};

const upsertDateStockOverride = async (
  serviceId: string,
  payload: { date: string; stockLimit: number; note?: string },
  adminId?: string
) => {
  if (!Number.isInteger(payload.stockLimit) || payload.stockLimit < 0 || payload.stockLimit > 100) {
    throw new AppError(httpStatus.BAD_REQUEST, "Date stock limit must be a whole number between 0 and 100.");
  }

  const existingService = await prisma.service.findUnique({ where: { id: serviceId } });
  if (!existingService || existingService.deletedAt) {
    throw new AppError(httpStatus.NOT_FOUND, "Service not found!");
  }

  const { dateKey, dateOnly } = normalizeDateWindow(payload.date);

  const result = await prisma.serviceDateStock.upsert({
    where: {
      serviceId_date: {
        serviceId,
        date: dateOnly,
      },
    },
    create: {
      serviceId,
      date: dateOnly,
      stockLimit: payload.stockLimit,
      note: payload.note?.trim() || null,
    },
    update: {
      stockLimit: payload.stockLimit,
      note: payload.note?.trim() || null,
    },
  });

  await logAudit({
    actorId: adminId,
    action: "UPSERT_SERVICE_DATE_STOCK",
    entity: "ServiceDateStock",
    entityId: result.id,
    after: { serviceId, date: dateKey, stockLimit: payload.stockLimit, note: payload.note },
  });

  return result;
};

const deleteDateStockOverride = async (serviceId: string, dateStr: string, adminId?: string) => {
  const { dateKey, dateOnly } = normalizeDateWindow(dateStr);

  const existing = await prisma.serviceDateStock.findUnique({
    where: {
      serviceId_date: {
        serviceId,
        date: dateOnly,
      },
    },
  });

  if (!existing) {
    return { message: "No custom date stock override existed for this date." };
  }

  await prisma.serviceDateStock.delete({
    where: { id: existing.id },
  });

  await logAudit({
    actorId: adminId,
    action: "DELETE_SERVICE_DATE_STOCK",
    entity: "ServiceDateStock",
    entityId: existing.id,
    before: { serviceId, date: dateKey, stockLimit: existing.stockLimit },
  });

  return { message: `Restored ${dateKey} to default daily stock.` };
};

export const ServiceStockService = {
  normalizeDateWindow,
  assertAndReserveServiceStockTx,
  getDateStockAvailability,
  getAdminStockOverview,
  updateDefaultDailyStock,
  upsertDateStockOverride,
  deleteDateStockOverride,
};
