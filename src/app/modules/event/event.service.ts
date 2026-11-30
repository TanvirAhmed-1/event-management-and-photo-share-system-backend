import prisma from "../../utils/prisma";
import cloudinary from "../../utils/cloudinary";
import AppError from "../../errors/AppError";
import httpStatus from "http-status";
import crypto from "crypto";
import {
  ICreateEventRequest,
  IUpdateEventDetailsRequest,
  ISelectServicesRequest,
  ISelectFoodRequest,
  IConfirmEventRequest,
} from "./event.interface";
import { PricingService } from "../pricing/pricing.service";
import { toDecimal, roundMoney } from "../../utils/money";
import { SettingsService } from "../settings/settings.service";

// ==========================================
// 1. Create and List Events
// ==========================================

const createEvent = async (userId: string, payload: ICreateEventRequest) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found!");
  }

  // Ensure user account is active for organizing events
  if (!user.isActive) {
    await prisma.user.update({
      where: { id: userId },
      data: { isActive: true },
    });
  }

  let resolvedEventTypeId = payload.eventTypeId || null;
  let resolvedCoverImage = payload.coverImage || null;
  let selectedPackage: any = null;

  if (payload.eventPackageId) {
    selectedPackage = await prisma.eventPackage.findUnique({
      where: { id: payload.eventPackageId },
    });
    if (!selectedPackage || !selectedPackage.isActive) {
      throw new AppError(httpStatus.BAD_REQUEST, "Selected event package is invalid or inactive!");
    }
    if (!resolvedEventTypeId) {
      resolvedEventTypeId = selectedPackage.eventTypeId;
    }
    if (!resolvedCoverImage && selectedPackage.coverImage) {
      resolvedCoverImage = selectedPackage.coverImage;
    }
  }

  // Validate eventTypeId if provided
  if (resolvedEventTypeId) {
    const eventType = await prisma.eventType.findUnique({
      where: { id: resolvedEventTypeId },
    });
    if (!eventType || eventType.deletedAt || !eventType.isActive) {
      throw new AppError(httpStatus.BAD_REQUEST, "Selected event type is invalid or inactive!");
    }
    if (!resolvedCoverImage && eventType.imageUrl) {
      resolvedCoverImage = eventType.imageUrl;
    }
  }

  // Enforce Event Date Capacity & Same-Date Request Policy
  let dateConflictWarning = false;
  if (payload.eventDate) {
    const parsedDate = new Date(payload.eventDate);
    if (!isNaN(parsedDate.getTime())) {
      const dateStr = parsedDate.toISOString().split("T")[0];
      const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
      const dayEnd = new Date(`${dateStr}T23:59:59.999Z`);

      const settings = await SettingsService.getPlatformSettings();
      const existingOnDate = await prisma.event.count({
        where: {
          eventDate: { gte: dayStart, lte: dayEnd },
          status: { notIn: ["CANCELLED", "ARCHIVED"] },
          isActive: true,
        },
      });

      if (existingOnDate >= settings.maxEventsPerDay) {
        if (!settings.allowSameDateRequests) {
          throw new AppError(
            httpStatus.CONFLICT,
            `Date ${dateStr} is already full (Max ${settings.maxEventsPerDay} event(s)/day). Please choose another date.`
          );
        }
        dateConflictWarning = true;
      }
    }
  }

  // Merge package-included services & food items with any custom selections
  const serviceMap = new Map<string, any>();
  if (selectedPackage?.includedServiceIds) {
    for (const sId of selectedPackage.includedServiceIds) {
      serviceMap.set(sId, { serviceId: sId, quantity: 1 });
    }
  }
  for (const s of payload.services || []) {
    serviceMap.set(s.serviceId, s);
  }
  const mergedServices = Array.from(serviceMap.values());

  const foodMap = new Map<string, any>();
  if (selectedPackage?.includedFoodItemIds) {
    for (const fId of selectedPackage.includedFoodItemIds) {
      foodMap.set(`item:${fId}`, { foodItemId: fId });
    }
  }
  for (const f of payload.foods || []) {
    if (f.foodItemId) {
      foodMap.set(`item:${f.foodItemId}`, f);
    } else if (f.foodPackageId) {
      foodMap.set(`pkg:${f.foodPackageId}`, f);
    }
  }
  const mergedFoods = Array.from(foodMap.values());

  const effectiveGuestCount =
    payload.guestCount ?? selectedPackage?.includedGuests ?? 100;
  const bookingMode =
    payload.bookingMode || (payload.eventPackageId ? "PACKAGE" : "CUSTOM");

  const shouldCalculateAndBook =
    Boolean(resolvedEventTypeId) &&
    (Boolean(payload.eventPackageId) ||
      mergedServices.length > 0 ||
      mergedFoods.length > 0 ||
      Boolean(payload.autoConfirm));

  const breakdown =
    shouldCalculateAndBook && resolvedEventTypeId
      ? await PricingService.calculatePrice({
          eventTypeId: resolvedEventTypeId,
          eventPackageId: payload.eventPackageId || null,
          guestCount: effectiveGuestCount,
          services: mergedServices,
          foods: mergedFoods,
        })
      : null;

  const result = await prisma.$transaction(async (tx) => {
    const year = new Date().getFullYear();
    const count = await tx.event.count();
    const eventNo = `EVT-${year}-${String(count + 1).padStart(6, "0")}`;

    const initialStatus = shouldCalculateAndBook
      ? dateConflictWarning
        ? "BOOKING_IN_PROGRESS"
        : "CONFIRMED"
      : "DRAFT";

    const createdEvent = await tx.event.create({
      data: {
        title: payload.title,
        coverImage: resolvedCoverImage,
        userId,
        eventNo,
        eventTypeId: resolvedEventTypeId,
        bookingMode,
        eventPackageId: payload.eventPackageId || null,
        status: initialStatus,
        confirmedAt: initialStatus === "CONFIRMED" ? new Date() : null,
        eventDate: payload.eventDate ? new Date(payload.eventDate) : null,
        eventTime: payload.eventTime || null,
        venue: payload.venue || null,
        guestCount: effectiveGuestCount,
        description: payload.description || null,
        additionalRequirements: payload.additionalRequirements || null,
        customFieldValues: payload.customFieldValues ? payload.customFieldValues : undefined,
        wizardStep: shouldCalculateAndBook ? 6 : resolvedEventTypeId ? 2 : 1,
      },
    });

    if (breakdown) {
      // Save service selections with snapshots
      if (breakdown.services.items.length > 0) {
        await tx.eventServiceSelection.createMany({
          data: breakdown.services.items.map((line) => {
            const raw = serviceMap.get(line.serviceId);
            return {
              eventId: createdEvent.id,
              serviceId: line.serviceId,
              packageId: line.packageId || null,
              vendorId: raw?.vendorId || null,
              quantity: line.quantity ?? 1,
              hours: line.hours ?? null,
              days: line.days ?? null,
              includeAiAddon: line.hasAiAddon,
              notes: raw?.notes || null,
              status: "CONFIRMED",
              pricingModelSnapshot: line.pricingModel,
              unitPriceSnapshot: toDecimal(line.unitPrice),
              lineTotalSnapshot: toDecimal(line.lineTotal),
              nameSnapshot: line.serviceName,
            };
          }),
        });
      }

      // Save food selections with snapshots
      if (breakdown.foods.items.length > 0) {
        await tx.eventFoodSelection.createMany({
          data: breakdown.foods.items.map((line) => ({
            eventId: createdEvent.id,
            foodItemId: line.foodItemId || null,
            foodPackageId: line.foodPackageId || null,
            quantity: line.quantity,
            isQuantityOverridden: line.isQuantityOverridden,
            unitPriceSnapshot: toDecimal(line.pricePerPerson),
            quantitySnapshot: line.quantity,
            lineTotalSnapshot: toDecimal(line.lineTotal),
            nameSnapshot: line.name,
          })),
        });
      }

      // Save price snapshot & budget
      const inputHash = crypto
        .createHash("sha256")
        .update(JSON.stringify(breakdown))
        .digest("hex");

      const snapshot = await tx.priceSnapshot.create({
        data: {
          eventId: createdEvent.id,
          version: 1,
          breakdown: breakdown as any,
          inputHash,
          grandTotal: toDecimal(breakdown.grandTotal),
          reason:
            bookingMode === "PACKAGE"
              ? `Booked Package: ${selectedPackage?.name || "Curated Package"}`
              : "Booked Custom Service & Food Package",
          createdById: userId,
        },
      });

      await tx.eventBudget.create({
        data: {
          eventId: createdEvent.id,
          subtotal: toDecimal(breakdown.subtotal),
          charges: toDecimal(breakdown.totalCharges),
          tax: toDecimal(breakdown.totalTax),
          discount: toDecimal(breakdown.discount),
          grandTotal: toDecimal(breakdown.grandTotal),
          currentSnapshotId: snapshot.id,
        },
      });

      // Provision AI Photo Share entitlement if included
      const hasAiEntitlement =
        Boolean(selectedPackage?.includesAiPhotoShare) ||
        breakdown.services.items.some((s) => s.hasAiAddon);

      if (hasAiEntitlement) {
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 90);
        await tx.aiPhotoShareEntitlement.create({
          data: {
            eventId: createdEvent.id,
            ownerId: userId,
            storageLimitMB: selectedPackage?.aiStorageLimitMB || 5000,
            usedStorageMB: 0,
            isActive: true,
            expiresAt,
            source: bookingMode === "PACKAGE" ? "PACKAGE_INCLUDED" : "CUSTOM_ADDON",
          },
        });
      }
    }

    return tx.event.findUnique({
      where: { id: createdEvent.id },
      include: {
        eventType: true,
        eventPackage: true,
        budget: true,
        serviceSelections: { include: { service: true } },
        foodSelections: { include: { foodItem: true, foodPackage: true } },
      },
    });
  });

  return { ...result, dateConflictWarning, breakdown };
};

const getAllEvents = async (userId: string, isAdmin = false) => {
  const result = await prisma.event.findMany({
    where: isAdmin ? {} : { userId },
    include: {
      eventType: {
        select: { id: true, name: true, slug: true, imageUrl: true },
      },
      eventPackage: {
        select: {
          id: true,
          name: true,
          slug: true,
          basePrice: true,
          pricePerPerson: true,
          includedGuests: true,
        },
      },
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
        },
      },
      budget: true,
      serviceSelections: {
        include: {
          service: {
            include: {
              category: true,
              packages: true,
            },
          },
        },
      },
      foodSelections: {
        include: {
          foodItem: {
            include: { category: true },
          },
          foodPackage: {
            select: { id: true, name: true, pricePerPerson: true },
          },
        },
      },
      _count: {
        select: {
          photos: true,
          serviceSelections: true,
          foodSelections: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  return result;
};

const getEventById = async (userId: string, eventId: string, isSuperAdmin = false) => {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      eventType: {
        include: {
          fields: { orderBy: { displayOrder: "asc" } },
        },
      },
      eventPackage: true,
      serviceSelections: {
        include: {
          service: {
            include: { category: true },
          },
        },
      },
      foodSelections: {
        include: {
          foodItem: {
            include: { category: true },
          },
          foodPackage: {
            include: {
              items: { include: { foodItem: true } },
            },
          },
        },
      },
      budget: true,
      priceSnapshots: {
        orderBy: { version: "desc" },
        take: 1,
      },
      photos: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!event) {
    throw new AppError(httpStatus.NOT_FOUND, "Event not found!");
  }

  if (!isSuperAdmin && event.userId !== userId) {
    throw new AppError(httpStatus.FORBIDDEN, "Unauthorized Access! You cannot access this event.");
  }

  return event;
};

// ==========================================
// 2. Wizard & Selections
// ==========================================

const updateEventDetails = async (
  userId: string,
  eventId: string,
  payload: IUpdateEventDetailsRequest,
  isAdmin = false
) => {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      serviceSelections: true,
      foodSelections: true,
      priceSnapshots: { orderBy: { version: "desc" }, take: 1 },
    },
  });

  if (!event) {
    throw new AppError(httpStatus.NOT_FOUND, "Event not found!");
  }

  if (!isAdmin && event.userId !== userId) {
    throw new AppError(httpStatus.FORBIDDEN, "Unauthorized Access! You cannot modify this event.");
  }

  const nextEventTypeId = payload.eventTypeId ?? event.eventTypeId;
  if (payload.eventTypeId && payload.eventTypeId !== event.eventTypeId) {
    const eventType = await prisma.eventType.findUnique({
      where: { id: payload.eventTypeId },
    });
    if (!eventType || eventType.deletedAt || !eventType.isActive) {
      throw new AppError(httpStatus.BAD_REQUEST, "Selected event type is invalid or inactive!");
    }
  }

  const nextBookingMode =
    payload.bookingMode ??
    (payload.eventPackageId !== undefined
      ? payload.eventPackageId
        ? "PACKAGE"
        : "CUSTOM"
      : event.bookingMode);

  const nextEventPackageId =
    nextBookingMode === "CUSTOM"
      ? null
      : payload.eventPackageId !== undefined
      ? payload.eventPackageId
      : event.eventPackageId;

  let selectedPackage: any = null;
  if (nextEventPackageId) {
    selectedPackage = await prisma.eventPackage.findUnique({
      where: { id: nextEventPackageId },
    });
    if (!selectedPackage || !selectedPackage.isActive) {
      throw new AppError(httpStatus.BAD_REQUEST, "Selected event package is invalid or inactive!");
    }
  }

  const nextGuestCount = payload.guestCount ?? event.guestCount ?? 100;

  const shouldRecalculate =
    Boolean(nextEventTypeId) &&
    (payload.services !== undefined ||
      payload.foods !== undefined ||
      payload.eventPackageId !== undefined ||
      payload.bookingMode !== undefined ||
      payload.guestCount !== undefined);

  const serviceMap = new Map<string, any>();
  if (nextBookingMode === "PACKAGE" && selectedPackage?.includedServiceIds) {
    for (const sId of selectedPackage.includedServiceIds) {
      serviceMap.set(sId, { serviceId: sId, quantity: 1 });
    }
  }

  const baseServices =
    payload.services !== undefined
      ? payload.services
      : event.serviceSelections.map((s) => ({
          serviceId: s.serviceId,
          packageId: s.packageId || undefined,
          vendorId: s.vendorId || undefined,
          quantity: s.quantity,
          hours: s.hours || undefined,
          days: s.days || undefined,
          includeAiAddon: s.includeAiAddon,
          notes: s.notes || undefined,
        }));

  for (const s of baseServices) {
    serviceMap.set(s.serviceId, s);
  }
  const mergedServices = Array.from(serviceMap.values());

  const foodMap = new Map<string, any>();
  if (nextBookingMode === "PACKAGE" && selectedPackage?.includedFoodItemIds) {
    for (const fId of selectedPackage.includedFoodItemIds) {
      foodMap.set(`item:${fId}`, { foodItemId: fId });
    }
  }

  const baseFoods =
    payload.foods !== undefined
      ? payload.foods
      : event.foodSelections.map((f) => ({
          foodItemId: f.foodItemId || undefined,
          foodPackageId: f.foodPackageId || undefined,
          quantity: f.quantity || undefined,
        }));

  for (const f of baseFoods) {
    if (f.foodItemId) {
      foodMap.set(`item:${f.foodItemId}`, f);
    } else if (f.foodPackageId) {
      foodMap.set(`pkg:${f.foodPackageId}`, f);
    }
  }
  const mergedFoods = Array.from(foodMap.values());

  const breakdown =
    shouldRecalculate && nextEventTypeId
      ? await PricingService.calculatePrice({
          eventTypeId: nextEventTypeId,
          eventPackageId: nextEventPackageId,
          guestCount: nextGuestCount,
          services: mergedServices,
          foods: mergedFoods,
        })
      : null;

  const result = await prisma.$transaction(async (tx) => {
    await tx.event.update({
      where: { id: eventId },
      data: {
        title: payload.title ?? event.title,
        coverImage:
          payload.coverImage !== undefined ? payload.coverImage : event.coverImage,
        eventTypeId: nextEventTypeId,
        bookingMode: nextBookingMode,
        eventPackageId: nextEventPackageId,
        eventDate: payload.eventDate ? new Date(payload.eventDate) : event.eventDate,
        eventTime: payload.eventTime !== undefined ? payload.eventTime : event.eventTime,
        venue: payload.venue !== undefined ? payload.venue : event.venue,
        guestCount: nextGuestCount,
        description:
          payload.description !== undefined ? payload.description : event.description,
        additionalRequirements:
          payload.additionalRequirements !== undefined
            ? payload.additionalRequirements
            : event.additionalRequirements,
        customFieldValues:
          payload.customFieldValues !== undefined
            ? payload.customFieldValues
            : (event.customFieldValues as any),
        repriceOnGuestChange: payload.repriceOnGuestChange ?? event.repriceOnGuestChange,
        status: payload.status ?? event.status,
      },
    });

    if (breakdown) {
      await tx.eventServiceSelection.deleteMany({ where: { eventId } });
      if (breakdown.services.items.length > 0) {
        await tx.eventServiceSelection.createMany({
          data: breakdown.services.items.map((line) => {
            const raw = serviceMap.get(line.serviceId);
            return {
              eventId,
              serviceId: line.serviceId,
              packageId: line.packageId || null,
              vendorId: raw?.vendorId || null,
              quantity: line.quantity ?? 1,
              hours: line.hours ?? null,
              days: line.days ?? null,
              includeAiAddon: line.hasAiAddon,
              notes: raw?.notes || null,
              status: "CONFIRMED",
              pricingModelSnapshot: line.pricingModel,
              unitPriceSnapshot: toDecimal(line.unitPrice),
              lineTotalSnapshot: toDecimal(line.lineTotal),
              nameSnapshot: line.serviceName,
            };
          }),
        });
      }

      await tx.eventFoodSelection.deleteMany({ where: { eventId } });
      if (breakdown.foods.items.length > 0) {
        await tx.eventFoodSelection.createMany({
          data: breakdown.foods.items.map((line) => ({
            eventId,
            foodItemId: line.foodItemId || null,
            foodPackageId: line.foodPackageId || null,
            quantity: line.quantity,
            isQuantityOverridden: line.isQuantityOverridden,
            unitPriceSnapshot: toDecimal(line.pricePerPerson),
            quantitySnapshot: line.quantity,
            lineTotalSnapshot: toDecimal(line.lineTotal),
            nameSnapshot: line.name,
          })),
        });
      }

      const nextVersion = (event.priceSnapshots[0]?.version || 0) + 1;
      const inputHash = crypto
        .createHash("sha256")
        .update(JSON.stringify(breakdown))
        .digest("hex");

      const snapshot = await tx.priceSnapshot.create({
        data: {
          eventId,
          version: nextVersion,
          breakdown: breakdown as any,
          inputHash,
          grandTotal: toDecimal(breakdown.grandTotal),
          reason: "Updated Event Booking & Custom Selections",
          createdById: userId,
        },
      });

      await tx.eventBudget.upsert({
        where: { eventId },
        create: {
          eventId,
          subtotal: toDecimal(breakdown.subtotal),
          charges: toDecimal(breakdown.totalCharges),
          tax: toDecimal(breakdown.totalTax),
          discount: toDecimal(breakdown.discount),
          grandTotal: toDecimal(breakdown.grandTotal),
          currentSnapshotId: snapshot.id,
        },
        update: {
          subtotal: toDecimal(breakdown.subtotal),
          charges: toDecimal(breakdown.totalCharges),
          tax: toDecimal(breakdown.totalTax),
          discount: toDecimal(breakdown.discount),
          grandTotal: toDecimal(breakdown.grandTotal),
          currentSnapshotId: snapshot.id,
        },
      });
    }

    return tx.event.findUnique({
      where: { id: eventId },
      include: {
        eventType: true,
        eventPackage: true,
        budget: true,
        serviceSelections: { include: { service: true } },
        foodSelections: { include: { foodItem: true, foodPackage: true } },
      },
    });
  });

  return result;
};

const selectServices = async (userId: string, eventId: string, payload: ISelectServicesRequest) => {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
  });

  if (!event) {
    throw new AppError(httpStatus.NOT_FOUND, "Event not found!");
  }

  if (event.userId !== userId) {
    throw new AppError(httpStatus.FORBIDDEN, "Unauthorized Access!");
  }

  if (!event.eventTypeId) {
    throw new AppError(httpStatus.BAD_REQUEST, "Event must have an eventTypeId before selecting services.");
  }

  // Pre-validate via pricing service simulation
  await PricingService.calculatePrice({
    eventTypeId: event.eventTypeId,
    guestCount: event.guestCount || 1,
    services: payload.services,
    foods: [],
  });

  const result = await prisma.$transaction(async (tx) => {
    // Delete old selections
    await tx.eventServiceSelection.deleteMany({ where: { eventId } });

    // Insert new selections
    await tx.eventServiceSelection.createMany({
      data: payload.services.map((s) => ({
        eventId,
        serviceId: s.serviceId,
        packageId: s.packageId || null,
        vendorId: s.vendorId || null,
        quantity: s.quantity ?? 1,
        hours: s.hours ?? null,
        days: s.days ?? null,
        includeAiAddon: s.includeAiAddon ?? false,
        notes: s.notes || null,
        status: "SELECTED",
      })),
    });

    await tx.event.update({
      where: { id: eventId },
      data: { wizardStep: Math.max(event.wizardStep, 4) },
    });

    return tx.eventServiceSelection.findMany({
      where: { eventId },
      include: { service: true },
    });
  });

  return result;
};

const selectFood = async (userId: string, eventId: string, payload: ISelectFoodRequest) => {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
  });

  if (!event) {
    throw new AppError(httpStatus.NOT_FOUND, "Event not found!");
  }

  if (event.userId !== userId) {
    throw new AppError(httpStatus.FORBIDDEN, "Unauthorized Access!");
  }

  if (!event.eventTypeId) {
    throw new AppError(httpStatus.BAD_REQUEST, "Event must have an eventTypeId before selecting food menu.");
  }

  // Pre-validate via pricing service simulation
  await PricingService.calculatePrice({
    eventTypeId: event.eventTypeId,
    guestCount: event.guestCount || 1,
    services: [],
    foods: payload.foods,
  });

  const result = await prisma.$transaction(async (tx) => {
    // Delete old selections
    await tx.eventFoodSelection.deleteMany({ where: { eventId } });

    // Insert new selections
    await tx.eventFoodSelection.createMany({
      data: payload.foods.map((f) => ({
        eventId,
        foodItemId: f.foodItemId || null,
        foodPackageId: f.foodPackageId || null,
        quantity: f.quantity ?? null,
        isQuantityOverridden: Boolean(f.quantity && f.quantity !== event.guestCount),
      })),
    });

    await tx.event.update({
      where: { id: eventId },
      data: { wizardStep: Math.max(event.wizardStep, 5) },
    });

    return tx.eventFoodSelection.findMany({
      where: { eventId },
      include: { foodItem: true, foodPackage: true },
    });
  });

  return result;
};

const previewEventBudget = async (userId: string, eventId: string) => {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      serviceSelections: true,
      foodSelections: true,
    },
  });

  if (!event) {
    throw new AppError(httpStatus.NOT_FOUND, "Event not found!");
  }

  if (event.userId !== userId) {
    throw new AppError(httpStatus.FORBIDDEN, "Unauthorized Access!");
  }

  if (!event.eventTypeId) {
    throw new AppError(httpStatus.BAD_REQUEST, "Event must have an eventTypeId to calculate budget.");
  }

  const breakdown = await PricingService.calculatePrice({
    eventTypeId: event.eventTypeId,
    eventPackageId: event.eventPackageId,
    guestCount: event.guestCount || 1,
    services: event.serviceSelections.map((s) => ({
      serviceId: s.serviceId,
      packageId: s.packageId || undefined,
      quantity: s.quantity,
      hours: s.hours || undefined,
      days: s.days || undefined,
      includeAiAddon: s.includeAiAddon,
    })),
    foods: event.foodSelections.map((f) => ({
      foodItemId: f.foodItemId || undefined,
      foodPackageId: f.foodPackageId || undefined,
      quantity: f.quantity || undefined,
    })),
  });

  return breakdown;
};

const confirmEvent = async (userId: string, eventId: string, payload: IConfirmEventRequest) => {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      serviceSelections: { include: { service: true } },
      foodSelections: { include: { foodItem: true, foodPackage: true } },
      priceSnapshots: { orderBy: { version: "desc" }, take: 1 },
    },
  });

  if (!event) {
    throw new AppError(httpStatus.NOT_FOUND, "Event not found!");
  }

  if (event.userId !== userId) {
    throw new AppError(httpStatus.FORBIDDEN, "Unauthorized Access!");
  }

  if (!event.eventTypeId) {
    throw new AppError(httpStatus.BAD_REQUEST, "Event must have an eventTypeId before confirmation.");
  }

  // 1. Calculate live pricing from backend pricing engine
  const breakdown = await PricingService.calculatePrice({
    eventTypeId: event.eventTypeId,
    eventPackageId: event.eventPackageId,
    guestCount: event.guestCount || 1,
    services: event.serviceSelections.map((s) => ({
      serviceId: s.serviceId,
      packageId: s.packageId || undefined,
      quantity: s.quantity,
      hours: s.hours || undefined,
      days: s.days || undefined,
      includeAiAddon: s.includeAiAddon,
    })),
    foods: event.foodSelections.map((f) => ({
      foodItemId: f.foodItemId || undefined,
      foodPackageId: f.foodPackageId || undefined,
      quantity: f.quantity || undefined,
    })),
  });

  // 2. Validate price match if expectedGrandTotal was sent by frontend
  if (payload.expectedGrandTotal !== undefined && payload.expectedGrandTotal !== null) {
    const expected = roundMoney(payload.expectedGrandTotal);
    const calculated = roundMoney(breakdown.grandTotal);
    if (!expected.equals(calculated)) {
      throw new AppError(
        httpStatus.CONFLICT,
        `Price mismatch! Prices have changed. Expected: ৳${expected.toFixed(2)}, Actual: ৳${calculated.toFixed(2)}. Please review updated budget.`
      );
    }
  }

  // 3. Perform confirmation transaction
  const result = await prisma.$transaction(async (tx) => {
    // Generate event number if not set
    let eventNo = event.eventNo;
    if (!eventNo) {
      const year = new Date().getFullYear();
      const count = await tx.event.count();
      const seq = String(count + 1).padStart(6, "0");
      eventNo = `EVT-${year}-${seq}`;
    }

    const nextVersion = (event.priceSnapshots[0]?.version || 0) + 1;
    const inputHash = crypto
      .createHash("sha256")
      .update(JSON.stringify(breakdown))
      .digest("hex");

    // Create immutable PriceSnapshot
    const snapshot = await tx.priceSnapshot.create({
      data: {
        eventId,
        version: nextVersion,
        breakdown: breakdown as any,
        inputHash,
        grandTotal: toDecimal(breakdown.grandTotal),
        reason: "Initial Event Confirmation",
        createdById: userId,
      },
    });

    // Upsert EventBudget
    await tx.eventBudget.upsert({
      where: { eventId },
      create: {
        eventId,
        subtotal: toDecimal(breakdown.subtotal),
        charges: toDecimal(breakdown.totalCharges),
        tax: toDecimal(breakdown.totalTax),
        discount: toDecimal(breakdown.discount),
        grandTotal: toDecimal(breakdown.grandTotal),
        currentSnapshotId: snapshot.id,
      },
      update: {
        subtotal: toDecimal(breakdown.subtotal),
        charges: toDecimal(breakdown.totalCharges),
        tax: toDecimal(breakdown.totalTax),
        discount: toDecimal(breakdown.discount),
        grandTotal: toDecimal(breakdown.grandTotal),
        currentSnapshotId: snapshot.id,
      },
    });

    // Populate snapshots on individual service selections
    for (const serviceLine of breakdown.services.items) {
      await tx.eventServiceSelection.updateMany({
        where: { eventId, serviceId: serviceLine.serviceId },
        data: {
          pricingModelSnapshot: serviceLine.pricingModel,
          unitPriceSnapshot: toDecimal(serviceLine.unitPrice),
          lineTotalSnapshot: toDecimal(serviceLine.lineTotal),
          nameSnapshot: serviceLine.serviceName,
          status: "CONFIRMED",
        },
      });
    }

    // Populate snapshots on individual food selections
    for (const foodLine of breakdown.foods.items) {
      if (foodLine.foodItemId) {
        await tx.eventFoodSelection.updateMany({
          where: { eventId, foodItemId: foodLine.foodItemId },
          data: {
            unitPriceSnapshot: toDecimal(foodLine.pricePerPerson),
            quantitySnapshot: foodLine.quantity,
            lineTotalSnapshot: toDecimal(foodLine.lineTotal),
            nameSnapshot: foodLine.name,
          },
        });
      } else if (foodLine.foodPackageId) {
        await tx.eventFoodSelection.updateMany({
          where: { eventId, foodPackageId: foodLine.foodPackageId },
          data: {
            unitPriceSnapshot: toDecimal(foodLine.pricePerPerson),
            quantitySnapshot: foodLine.quantity,
            lineTotalSnapshot: toDecimal(foodLine.lineTotal),
            nameSnapshot: foodLine.name,
          },
        });
      }
    }

    // Update Event Status
    const updatedEvent = await tx.event.update({
      where: { id: eventId },
      data: {
        eventNo,
        status: "CONFIRMED",
        wizardStep: 6,
        confirmedAt: new Date(),
      },
      include: {
        eventType: true,
        budget: true,
        serviceSelections: true,
        foodSelections: true,
      },
    });

    return {
      event: updatedEvent,
      priceSnapshot: snapshot,
      breakdown,
    };
  });

  return result;
};

const updateGuestCount = async (userId: string, eventId: string, newGuestCount: number) => {
  if (newGuestCount < 1) {
    throw new AppError(httpStatus.BAD_REQUEST, "Guest count must be at least 1");
  }

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      serviceSelections: true,
      foodSelections: true,
      priceSnapshots: { orderBy: { version: "desc" }, take: 1 },
    },
  });

  if (!event) {
    throw new AppError(httpStatus.NOT_FOUND, "Event not found!");
  }

  if (event.userId !== userId) {
    throw new AppError(httpStatus.FORBIDDEN, "Unauthorized Access!");
  }

  // Update guest count and automatically synchronize non-overridden food quantities
  const result = await prisma.$transaction(async (tx) => {
    await tx.event.update({
      where: { id: eventId },
      data: { guestCount: newGuestCount },
    });

    // Auto-update food items where isQuantityOverridden is false
    await tx.eventFoodSelection.updateMany({
      where: {
        eventId,
        isQuantityOverridden: false,
      },
      data: {
        quantity: null, // null follows event guestCount
      },
    });

    // If event was already confirmed, recalculate and update budget
    if (event.status === "CONFIRMED" && event.eventTypeId) {
      const breakdown = await PricingService.calculatePrice({
        eventTypeId: event.eventTypeId,
        guestCount: newGuestCount,
        services: event.serviceSelections.map((s) => ({
          serviceId: s.serviceId,
          packageId: s.packageId || undefined,
          quantity: s.quantity,
          hours: s.hours || undefined,
          days: s.days || undefined,
          includeAiAddon: s.includeAiAddon,
        })),
        foods: event.foodSelections.map((f) => ({
          foodItemId: f.foodItemId || undefined,
          foodPackageId: f.foodPackageId || undefined,
          quantity: f.isQuantityOverridden ? (f.quantity || undefined) : undefined,
        })),
      });

      const nextVersion = (event.priceSnapshots[0]?.version || 0) + 1;
      const snapshot = await tx.priceSnapshot.create({
        data: {
          eventId,
          version: nextVersion,
          breakdown: breakdown as any,
          inputHash: crypto.createHash("sha256").update(JSON.stringify(breakdown)).digest("hex"),
          grandTotal: toDecimal(breakdown.grandTotal),
          reason: `Guest count updated from ${event.guestCount || 0} to ${newGuestCount}`,
          createdById: userId,
        },
      });

      await tx.eventBudget.upsert({
        where: { eventId },
        create: {
          eventId,
          subtotal: toDecimal(breakdown.subtotal),
          charges: toDecimal(breakdown.totalCharges),
          tax: toDecimal(breakdown.totalTax),
          discount: toDecimal(breakdown.discount),
          grandTotal: toDecimal(breakdown.grandTotal),
          currentSnapshotId: snapshot.id,
        },
        update: {
          subtotal: toDecimal(breakdown.subtotal),
          charges: toDecimal(breakdown.totalCharges),
          tax: toDecimal(breakdown.totalTax),
          discount: toDecimal(breakdown.discount),
          grandTotal: toDecimal(breakdown.grandTotal),
          currentSnapshotId: snapshot.id,
        },
      });
    }

    return tx.event.findUnique({
      where: { id: eventId },
      include: {
        budget: true,
        foodSelections: true,
      },
    });
  });

  return result;
};

// ==========================================
// 3. Delete and Admin Toggle
// ==========================================

const deleteEvent = async (userId: string, eventId: string, isAdmin = false) => {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      photos: true,
    },
  });

  if (!event) {
    throw new AppError(httpStatus.NOT_FOUND, "Event not found!");
  }

  if (!isAdmin && event.userId !== userId) {
    throw new AppError(httpStatus.FORBIDDEN, "Unauthorized Access! You cannot delete this event.");
  }

  const photos = event.photos;
  const photoIds = photos.map((p) => p.id);
  const totalSizeDeleted = photos.reduce((acc, p) => acc + p.sizeMB, 0);

  // 1. Delete images from Cloudinary
  for (const photo of photos) {
    try {
      if (photo.publicId) {
        await cloudinary.uploader.destroy(photo.publicId);
      }
    } catch (err) {
      console.error(`Failed to delete photo ${photo.publicId} from Cloudinary:`, err);
    }
  }

  // 2. Perform DB deletions in a transaction
  await prisma.$transaction(async (tx) => {
    // Delete face embeddings for all event photos
    if (photoIds.length > 0) {
      await tx.faceEmbedding.deleteMany({
        where: { photoId: { in: photoIds } },
      });

      await tx.photo.deleteMany({
        where: { eventId },
      });
    }

    // Delete dynamic engine children
    await tx.priceSnapshot.deleteMany({ where: { eventId } });
    await tx.eventBudget.deleteMany({ where: { eventId } });
    await tx.eventServiceSelection.deleteMany({ where: { eventId } });
    await tx.eventFoodSelection.deleteMany({ where: { eventId } });

    // Delete event from DB
    await tx.event.delete({
      where: { id: eventId },
    });

    // Update event owner's used storage
    if (totalSizeDeleted > 0) {
      const owner = await tx.user.findUnique({ where: { id: event.userId } });
      if (owner) {
        const newUsedStorage = Math.max(0, owner.usedStorageMB - totalSizeDeleted);
        await tx.user.update({
          where: { id: event.userId },
          data: { usedStorageMB: newUsedStorage },
        });
      }
    }
  });

  return { message: "Event and all associated records deleted successfully!" };
};

const toggleEventActiveAdmin = async (eventId: string) => {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
  });

  if (!event) {
    throw new AppError(httpStatus.NOT_FOUND, "Event not found!");
  }

  const result = await prisma.event.update({
    where: { id: eventId },
    data: {
      isActive: !event.isActive,
    },
  });
  return result;
};

const getDateAvailabilitySummary = async () => {
  const settings = await SettingsService.getPlatformSettings();
  const events = await prisma.event.findMany({
    where: {
      eventDate: { not: null },
      status: { notIn: ["CANCELLED", "ARCHIVED"] },
      isActive: true,
    },
    select: {
      id: true,
      eventDate: true,
      status: true,
    },
  });

  const dates: Record<
    string,
    { total: number; confirmed: number; pending: number; isFull: boolean }
  > = {};

  for (const ev of events) {
    if (!ev.eventDate) continue;
    const dateStr = ev.eventDate.toISOString().split("T")[0];
    if (!dates[dateStr]) {
      dates[dateStr] = { total: 0, confirmed: 0, pending: 0, isFull: false };
    }
    dates[dateStr].total += 1;
    if (ev.status === "CONFIRMED" || ev.status === "IN_PROGRESS" || ev.status === "COMPLETED") {
      dates[dateStr].confirmed += 1;
    } else {
      dates[dateStr].pending += 1;
    }
    dates[dateStr].isFull = dates[dateStr].total >= settings.maxEventsPerDay;
  }

  return { settings, dates };
};

const updateEventStatusAdmin = async (
  eventId: string,
  status: "CONFIRMED" | "CANCELLED" | "PLANNING" | "DRAFT",
  allowMultipleOverride = false
) => {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) {
    throw new AppError(httpStatus.NOT_FOUND, "Event not found!");
  }

  if (status === "CONFIRMED" && event.eventDate) {
    const settings = await SettingsService.getPlatformSettings();
    const dateStr = event.eventDate.toISOString().split("T")[0];
    const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
    const dayEnd = new Date(`${dateStr}T23:59:59.999Z`);

    const confirmedCount = await prisma.event.count({
      where: {
        id: { not: eventId },
        eventDate: { gte: dayStart, lte: dayEnd },
        status: { in: ["CONFIRMED", "IN_PROGRESS"] },
        isActive: true,
      },
    });

    if (confirmedCount >= settings.maxEventsPerDay && !allowMultipleOverride) {
      throw new AppError(
        httpStatus.CONFLICT,
        `SAME_DATE_CONFLICT: ${confirmedCount} event(s) already confirmed on ${dateStr} (Daily limit: ${settings.maxEventsPerDay}). Review and approve override to grant multiple-event access.`
      );
    }
  }

  const updated = await prisma.event.update({
    where: { id: eventId },
    data: { status },
    include: { eventType: true, user: { select: { name: true, email: true, phone: true } } },
  });

  return updated;
};

export const EventService = {
  createEvent,
  getAllEvents,
  getEventById,
  updateEventDetails,
  selectServices,
  selectFood,
  previewEventBudget,
  confirmEvent,
  updateGuestCount,
  deleteEvent,
  toggleEventActiveAdmin,
  getDateAvailabilitySummary,
  updateEventStatusAdmin,
};
