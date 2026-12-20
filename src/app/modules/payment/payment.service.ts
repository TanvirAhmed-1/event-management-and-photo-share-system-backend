import { PaymentMethod, PaymentMilestone, Prisma } from "@prisma/client";
import crypto from "crypto";
import httpStatus from "http-status";
import config from "../../config";
import AppError from "../../errors/AppError";
import { logAudit } from "../../utils/audit";
import prisma from "../../utils/prisma";
import { ServiceStockService } from "../serviceCatalog/serviceStock.service";
import {
  computeEventMilestoneSchedule,
  MilestoneKey,
  resolveMilestonePayableAmount,
} from "./payment.constants";
import {
  createLiveBkashCheckout,
  createSimulatorBkashCheckout,
  executeLiveBkashCheckout,
  isBkashSimulatorAllowed,
  isLiveBkashSandboxConfigured,
} from "./bkash.gateway";

const SANDBOX_TEST_WALLET = "01770618575";
const SANDBOX_TEST_OTP = "123456";
const SANDBOX_TEST_PIN = "12121";

function parseStorageMBFromLabel(label: string): number {
  const lower = String(label || "").toLowerCase();
  const tbMatch = lower.match(/(\d+(?:\.\d+)?)\s*tb/);
  if (tbMatch) return Math.round(Number(tbMatch[1]) * 1024 * 1024);
  const gbMatch = lower.match(/(\d+(?:\.\d+)?)\s*gb/);
  if (gbMatch) return Math.round(Number(gbMatch[1]) * 1024);
  return 5120; // 5 GB default Event AI Cloud storage
}

function computeEventAiStorageLimitMB(event: any): number {
  let maxMB = 0;

  if (event?.eventPackage?.includesAiPhotoShare) {
    maxMB = Math.max(maxMB, Number(event.eventPackage.aiStorageLimitMB || 5000));
  }

  for (const sel of event?.serviceSelections || []) {
    const isAiService =
      sel.service?.aiPhotoShareMode === "INCLUDED" ||
      sel.service?.category?.slug === "photo-storage" ||
      sel.includeAiAddon ||
      String(sel.nameSnapshot || sel.service?.name || "")
        .toLowerCase()
        .includes("photo");

    if (isAiService) {
      const selectedTier = sel.packageId
        ? sel.service?.packages?.find((p: any) => p.id === sel.packageId)
        : undefined;
      const label = selectedTier?.name || sel.nameSnapshot || sel.service?.name || "";
      maxMB += parseStorageMBFromLabel(label);
    }
  }

  // Every paid Eventora booking gets at least a 5 GB (5000 MB) AI Photo Finder Cloud Vault
  return Math.max(5000, maxMB);
}

const generatePaymentAndInvoiceNumbers = async (tx: Prisma.TransactionClient) => {
  const year = new Date().getFullYear();
  const count = await tx.payment.count();
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  const seq = String(count + 1).padStart(6, "0");
  return {
    paymentNo: `PAY-${year}-${seq}-${suffix}`,
    invoiceNo: `INV-${year}-${seq}-${suffix}`,
  };
};

/**
 * Atomic, idempotent transaction to mark a payment as SUCCESSFUL, update EventBudget.paid,
 * confirm booking & lock service stock if 30% Advance is satisfied, and auto-activate
 * AiPhotoShareEntitlement.
 */
const finalizeSuccessfulPaymentTx = async (
  tx: Prisma.TransactionClient,
  params: {
    paymentId: string;
    gatewayTxnId: string;
    payerAccount?: string | null;
    rawPayload?: any;
    actorId?: string;
  }
) => {
  const existing = await tx.payment.findUnique({
    where: { id: params.paymentId },
  });

  if (!existing) {
    throw new AppError(httpStatus.NOT_FOUND, "Payment record not found!");
  }

  // Strict Idempotency Guard: never credit an already-completed payment twice
  if (existing.status === "SUCCESSFUL") {
    return {
      payment: existing,
      alreadyProcessed: true,
      aiCloudActivated: false,
      eventConfirmed: false,
    };
  }

  const paidAt = new Date();
  const updatedPayment = await tx.payment.update({
    where: { id: existing.id },
    data: {
      status: "SUCCESSFUL",
      gatewayTxnId: params.gatewayTxnId,
      payerAccount: params.payerAccount || existing.payerAccount || null,
      rawPayload: params.rawPayload ?? existing.rawPayload ?? undefined,
      paidAt,
    },
  });

  let aiCloudActivated = false;
  let eventConfirmed = false;

  if (existing.eventId) {
    const event = await tx.event.findUnique({
      where: { id: existing.eventId },
      include: {
        budget: true,
        eventPackage: true,
        entitlement: true,
        serviceSelections: {
          include: {
            service: {
              include: { category: true, packages: true },
            },
          },
        },
      },
    });

    if (event) {
      // Re-sum all SUCCESSFUL & REFUNDED payments concurrently inside the transaction
      const [paidAgg, refundAgg] = await Promise.all([
        tx.payment.aggregate({
          where: {
            eventId: event.id,
            status: "SUCCESSFUL",
          },
          _sum: {
            amount: true,
          },
        }),
        tx.payment.aggregate({
          where: {
            eventId: event.id,
            status: { in: ["REFUNDED", "PARTIALLY_REFUNDED"] },
          },
          _sum: {
            amount: true,
          },
        }),
      ]);

      const netPaid = Math.max(
        0,
        Number(paidAgg._sum.amount || 0) - Number(refundAgg._sum.amount || 0)
      );

      let grandTotal = Number(event.budget?.grandTotal || 0);
      if (grandTotal <= 0 && event.serviceSelections.length > 0) {
        grandTotal = event.serviceSelections.reduce(
          (acc, s) => acc + Number(s.lineTotalSnapshot || 0),
          0
        );
      }

      if (event.budget) {
        await tx.eventBudget.update({
          where: { eventId: event.id },
          data: {
            paid: new Prisma.Decimal(netPaid.toFixed(2)),
          },
        });
      } else if (grandTotal > 0) {
        await tx.eventBudget.create({
          data: {
            eventId: event.id,
            subtotal: new Prisma.Decimal(grandTotal.toFixed(2)),
            grandTotal: new Prisma.Decimal(grandTotal.toFixed(2)),
            paid: new Prisma.Decimal(netPaid.toFixed(2)),
          },
        });
      }

      const schedule = computeEventMilestoneSchedule(grandTotal, netPaid, event.eventDate);

      // Unlock Event Confirmation & lock date-based service stock once 30% Advance is paid
      if (schedule.isAdvancePaid || schedule.isFullyPaid || netPaid > 0) {
        if (
          ["DRAFT", "PLANNING", "BOOKING_IN_PROGRESS", "PARTIALLY_CONFIRMED"].includes(
            event.status
          )
        ) {
          if (event.eventDate && event.serviceSelections.length > 0) {
            await ServiceStockService.assertAndReserveServiceStockTx(tx, {
              eventDate: event.eventDate,
              requestedServices: event.serviceSelections,
              excludeEventId: event.id,
            });
          }

          await tx.event.update({
            where: { id: event.id },
            data: {
              status: "CONFIRMED",
              confirmedAt: event.confirmedAt || new Date(),
            },
          });
          eventConfirmed = true;
        }

        // Auto-activate AI Photo Finder Cloud Entitlement
        const storageLimitMB = computeEventAiStorageLimitMB(event);
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 90);
        const entitlementSource = schedule.isFullyPaid
          ? "FULL_PAYMENT_UNLOCKED"
          : "ADVANCE_PAYMENT_UNLOCKED";

        await tx.aiPhotoShareEntitlement.upsert({
          where: { eventId: event.id },
          create: {
            eventId: event.id,
            ownerId: event.userId,
            storageLimitMB,
            usedStorageMB: 0,
            isActive: true,
            activatedAt: new Date(),
            expiresAt,
            source: entitlementSource,
          },
          update: {
            isActive: true,
            storageLimitMB: Math.max(
              storageLimitMB,
              Number(event.entitlement?.storageLimitMB || 0)
            ),
            expiresAt,
            source: entitlementSource,
          },
        });
        aiCloudActivated = true;
      }
    }
  }

  return {
    payment: updatedPayment,
    alreadyProcessed: false,
    aiCloudActivated,
    eventConfirmed,
    auditPayload: {
      actorId: params.actorId || existing.customerId,
      action: "PAYMENT_SUCCEEDED",
      entity: "Payment",
      entityId: existing.id,
      before: { status: existing.status },
      after: {
        status: updatedPayment.status,
        amount: Number(updatedPayment.amount),
        milestone: updatedPayment.milestone,
        gatewayTxnId: updatedPayment.gatewayTxnId,
        aiCloudActivated,
        eventConfirmed,
      },
    },
  };
};

const getEventPaymentSummary = async (
  eventId: string,
  userId: string,
  isAdmin = false
) => {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      eventType: { select: { id: true, name: true, slug: true } },
      eventPackage: { select: { id: true, name: true, aiStorageLimitMB: true, includesAiPhotoShare: true } },
      budget: true,
      entitlement: true,
      payments: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!event) {
    throw new AppError(httpStatus.NOT_FOUND, "Event not found!");
  }

  if (!isAdmin && event.userId !== userId) {
    throw new AppError(httpStatus.FORBIDDEN, "Unauthorized access to event payments.");
  }

  const grandTotal = Number(event.budget?.grandTotal || 0);
  const paid = Number(event.budget?.paid || 0);
  const schedule = computeEventMilestoneSchedule(grandTotal, paid, event.eventDate);

  return {
    eventId: event.id,
    eventNo: event.eventNo,
    title: event.title,
    status: event.status,
    eventDate: event.eventDate,
    aiCloud: {
      isActive: Boolean(event.entitlement?.isActive),
      storageLimitMB: Number(event.entitlement?.storageLimitMB || 0),
      source: event.entitlement?.source || null,
      expiresAt: event.entitlement?.expiresAt || null,
      unlocksOn: "30% Booking Advance",
    },
    bkashMode: isLiveBkashSandboxConfigured() ? "sandbox_live" : "sandbox_simulator",
    schedule,
    payments: event.payments.map((p) => ({
      id: p.id,
      paymentNo: p.paymentNo,
      invoiceNo: p.invoiceNo,
      amount: Number(p.amount),
      currency: p.currency,
      method: p.method,
      milestone: p.milestone,
      gateway: p.gateway,
      gatewayTxnId: p.gatewayTxnId,
      bkashPaymentId: p.bkashPaymentId,
      payerAccount: p.payerAccount,
      status: p.status,
      paidAt: p.paidAt,
      createdAt: p.createdAt,
      notes: p.notes,
    })),
  };
};

const initiateBkashPayment = async (
  userId: string,
  payload: { eventId: string; milestone: MilestoneKey; idempotencyKey?: string }
) => {
  if (payload.idempotencyKey) {
    const existingByIdempotency = await prisma.payment.findUnique({
      where: { idempotencyKey: payload.idempotencyKey },
    });
    if (existingByIdempotency) {
      if (existingByIdempotency.customerId !== userId) {
        throw new AppError(httpStatus.FORBIDDEN, "Unauthorized payment request.");
      }
      if (existingByIdempotency.status === "SUCCESSFUL") {
        return {
          paymentId: existingByIdempotency.id,
          paymentNo: existingByIdempotency.paymentNo,
          invoiceNo: existingByIdempotency.invoiceNo,
          amount: Number(existingByIdempotency.amount),
          milestone: existingByIdempotency.milestone,
          bkashPaymentId: existingByIdempotency.bkashPaymentId,
          bkashURL: `/payment/success?paymentId=${existingByIdempotency.id}`,
          mode: existingByIdempotency.gateway || "BKASH_SANDBOX",
        };
      }
      if (
        existingByIdempotency.status === "PENDING" &&
        existingByIdempotency.bkashPaymentId
      ) {
        return {
          paymentId: existingByIdempotency.id,
          paymentNo: existingByIdempotency.paymentNo,
          invoiceNo: existingByIdempotency.invoiceNo,
          amount: Number(existingByIdempotency.amount),
          milestone: existingByIdempotency.milestone,
          bkashPaymentId: existingByIdempotency.bkashPaymentId,
          bkashURL:
            (existingByIdempotency.rawPayload as any)?.bkashURL ||
            `/payment/bkash-sandbox?paymentId=${existingByIdempotency.id}&bkashPaymentId=${existingByIdempotency.bkashPaymentId}&invoiceNo=${existingByIdempotency.invoiceNo}`,
          mode: existingByIdempotency.gateway || "BKASH_SANDBOX",
        };
      }
    }
  }

  const event = await prisma.event.findUnique({
    where: { id: payload.eventId },
    include: {
      budget: true,
      user: { select: { id: true, name: true, phone: true, email: true } },
    },
  });

  if (!event) {
    throw new AppError(httpStatus.NOT_FOUND, "Event not found!");
  }

  if (event.userId !== userId) {
    throw new AppError(httpStatus.FORBIDDEN, "Unauthorized! You can only pay for your own event.");
  }

  if (event.status === "CANCELLED") {
    throw new AppError(httpStatus.BAD_REQUEST, "Cannot pay for a cancelled event.");
  }

  const grandTotal = Number(event.budget?.grandTotal || 0);
  const alreadyPaid = Number(event.budget?.paid || 0);

  if (grandTotal <= 0) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Event budget is ৳0. Please select services or food items before paying."
    );
  }

  const { amount, normalizedMilestone } = resolveMilestonePayableAmount(
    grandTotal,
    alreadyPaid,
    payload.milestone
  );

  if (amount <= 0) {
    throw new AppError(httpStatus.BAD_REQUEST, "This event is already 100% paid!");
  }

  const created = await prisma.$transaction(async (tx) => {
    const { paymentNo, invoiceNo } = await generatePaymentAndInvoiceNumbers(tx);

    return tx.payment.create({
      data: {
        paymentNo,
        invoiceNo,
        eventId: event.id,
        customerId: userId,
        amount: new Prisma.Decimal(amount.toFixed(2)),
        currency: "BDT",
        method: "BKASH",
        milestone: normalizedMilestone as PaymentMilestone,
        gateway: isLiveBkashSandboxConfigured()
          ? "BKASH_SANDBOX_LIVE"
          : "BKASH_SANDBOX_SIMULATOR",
        status: "PENDING",
        idempotencyKey: payload.idempotencyKey || null,
      },
    });
  });

  const liveConfigured = isLiveBkashSandboxConfigured();
  if (!liveConfigured && !isBkashSimulatorAllowed()) {
    throw new AppError(
      httpStatus.SERVICE_UNAVAILABLE,
      "Live bKash payment gateway is not configured in production."
    );
  }
  let gatewayData: { paymentID: string; bkashURL: string; raw: any };

  if (liveConfigured) {
    gatewayData = await createLiveBkashCheckout({
      amount,
      invoiceNo: created.invoiceNo || created.paymentNo,
      payerReference: event.user.phone || event.user.email || userId,
    });
  } else {
    gatewayData = createSimulatorBkashCheckout({
      paymentId: created.id,
      invoiceNo: created.invoiceNo || created.paymentNo,
    });
  }

  await prisma.payment.update({
    where: { id: created.id },
    data: {
      bkashPaymentId: gatewayData.paymentID,
      rawPayload: {
        ...gatewayData.raw,
        bkashURL: gatewayData.bkashURL,
      },
    },
  });

  return {
    paymentId: created.id,
    paymentNo: created.paymentNo,
    invoiceNo: created.invoiceNo,
    amount,
    milestone: created.milestone,
    bkashPaymentId: gatewayData.paymentID,
    bkashURL: gatewayData.bkashURL,
    mode: liveConfigured ? "sandbox_live" : "sandbox_simulator",
  };
};

const executeSandboxSimulator = async (
  userId: string,
  payload: {
    paymentId: string;
    bkashPaymentId?: string;
    walletNumber?: string;
    otp?: string;
    pin?: string;
    action: "CONFIRM" | "CANCEL" | "FAIL";
  }
) => {
  if (!isBkashSimulatorAllowed()) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "bKash sandbox simulator is disabled in production."
    );
  }

  const payment = await prisma.payment.findUnique({
    where: { id: payload.paymentId },
  });

  if (!payment) {
    throw new AppError(httpStatus.NOT_FOUND, "Payment intent not found!");
  }

  if (payment.customerId !== userId) {
    throw new AppError(httpStatus.FORBIDDEN, "Unauthorized payment execution!");
  }

  if (payment.status === "SUCCESSFUL") {
    return {
      status: "SUCCESSFUL",
      paymentId: payment.id,
      paymentNo: payment.paymentNo,
      invoiceNo: payment.invoiceNo,
      trxID: payment.gatewayTxnId,
      redirectUrl: `/payment/success?paymentId=${payment.id}`,
    };
  }

  if (payload.action === "CANCEL" || payload.action === "FAIL") {
    const nextStatus = payload.action === "CANCEL" ? "CANCELLED" : "FAILED";
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: nextStatus,
        rawPayload: {
          ...((payment.rawPayload as any) || {}),
          sandboxAction: payload.action,
          updatedAt: new Date().toISOString(),
        },
      },
    });

    return {
      status: nextStatus,
      paymentId: payment.id,
      redirectUrl: `/payment/failed?paymentId=${payment.id}&status=${nextStatus.toLowerCase()}`,
    };
  }

  const wallet = String(payload.walletNumber || "").trim();
  const otp = String(payload.otp || "").trim();
  const pin = String(payload.pin || "").trim();

  if (!/^01\d{9}$/.test(wallet)) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `Enter a valid 11-digit bKash wallet number (Sandbox test wallet: ${SANDBOX_TEST_WALLET}).`
    );
  }
  if (otp !== SANDBOX_TEST_OTP) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `Invalid bKash Sandbox OTP! Use test OTP: ${SANDBOX_TEST_OTP}.`
    );
  }
  if (pin !== SANDBOX_TEST_PIN) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `Invalid bKash Sandbox PIN! Use test PIN: ${SANDBOX_TEST_PIN}.`
    );
  }

  const trxID = `BKS${Date.now().toString(36).toUpperCase()}${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  const result = await prisma.$transaction(async (tx) =>
    finalizeSuccessfulPaymentTx(tx, {
      paymentId: payment.id,
      gatewayTxnId: trxID,
      payerAccount: wallet,
      actorId: userId,
      rawPayload: {
        ...((payment.rawPayload as any) || {}),
        mode: "sandbox_simulator",
        bkashPaymentId: payload.bkashPaymentId || payment.bkashPaymentId,
        trxID,
        customerMsisdn: wallet,
        transactionStatus: "Completed",
        executedAt: new Date().toISOString(),
      },
    })
  );

  if ("auditPayload" in result && result.auditPayload) {
    await logAudit(result.auditPayload);
  }

  return {
    status: "SUCCESSFUL",
    paymentId: result.payment.id,
    paymentNo: result.payment.paymentNo,
    invoiceNo: result.payment.invoiceNo,
    trxID: result.payment.gatewayTxnId,
    aiCloudActivated: result.aiCloudActivated,
    eventConfirmed: result.eventConfirmed,
    redirectUrl: `/payment/success?paymentId=${result.payment.id}`,
  };
};

const handleLiveBkashCallback = async (query: { paymentID?: string; status?: string }) => {
  const paymentID = String(query.paymentID || "");
  const callbackStatus = String(query.status || "").toLowerCase();

  if (!paymentID) {
    return `${config.client_url}/payment/failed?status=missing_payment_id`;
  }

  const payment = await prisma.payment.findUnique({
    where: { bkashPaymentId: paymentID },
  });

  if (!payment) {
    return `${config.client_url}/payment/failed?status=not_found`;
  }

  if (callbackStatus !== "success") {
    const nextStatus = callbackStatus === "cancel" ? "CANCELLED" : "FAILED";
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: nextStatus,
        rawPayload: {
          ...((payment.rawPayload as any) || {}),
          callbackStatus,
        },
      },
    });
    return `${config.client_url}/payment/failed?paymentId=${payment.id}&status=${nextStatus.toLowerCase()}`;
  }

  try {
    const executed = await executeLiveBkashCheckout(paymentID);
    const isValid =
      executed.transactionStatus.toLowerCase() === "completed" &&
      Boolean(executed.trxID) &&
      Math.abs(executed.amount - Number(payment.amount)) < 0.05;

    if (!isValid) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { status: "FAILED", rawPayload: executed.raw },
      });
      return `${config.client_url}/payment/failed?paymentId=${payment.id}&status=verification_failed`;
    }

    const result = await prisma.$transaction(async (tx) =>
      finalizeSuccessfulPaymentTx(tx, {
        paymentId: payment.id,
        gatewayTxnId: executed.trxID,
        payerAccount: executed.customerMsisdn,
        rawPayload: executed.raw,
        actorId: payment.customerId,
      })
    );

    if ("auditPayload" in result && result.auditPayload) {
      await logAudit(result.auditPayload);
    }

    return `${config.client_url}/payment/success?paymentId=${payment.id}`;
  } catch (err: any) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: "FAILED",
        rawPayload: { error: err?.message || "Execute failed" },
      },
    });
    return `${config.client_url}/payment/failed?paymentId=${payment.id}&status=execute_error`;
  }
};

const getPaymentReceipt = async (paymentId: string, userId: string, isAdmin = false) => {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      customer: {
        select: { id: true, name: true, email: true, phone: true },
      },
      event: {
        include: {
          eventType: { select: { id: true, name: true, slug: true } },
          eventPackage: { select: { id: true, name: true } },
          budget: true,
          entitlement: true,
          serviceSelections: {
            include: {
              service: { select: { name: true, pricingModel: true } },
            },
          },
          foodSelections: {
            include: {
              foodItem: { select: { name: true } },
              foodPackage: { select: { name: true } },
            },
          },
          payments: {
            orderBy: { createdAt: "desc" },
          },
        },
      },
    },
  });

  if (!payment) {
    throw new AppError(httpStatus.NOT_FOUND, "Payment receipt not found!");
  }

  if (!isAdmin && payment.customerId !== userId) {
    throw new AppError(httpStatus.FORBIDDEN, "Unauthorized access to this invoice.");
  }

  const grandTotal = Number(payment.event?.budget?.grandTotal || 0);
  const paidTotal = Number(payment.event?.budget?.paid || 0);
  const schedule = payment.event
    ? computeEventMilestoneSchedule(grandTotal, paidTotal, payment.event.eventDate)
    : null;

  return {
    payment: {
      id: payment.id,
      paymentNo: payment.paymentNo,
      invoiceNo: payment.invoiceNo || payment.paymentNo,
      amount: Number(payment.amount),
      currency: payment.currency,
      method: payment.method,
      milestone: payment.milestone,
      gateway: payment.gateway,
      gatewayTxnId: payment.gatewayTxnId,
      bkashPaymentId: payment.bkashPaymentId,
      payerAccount: payment.payerAccount,
      status: payment.status,
      paidAt: payment.paidAt,
      createdAt: payment.createdAt,
      notes: payment.notes,
    },
    customer: payment.customer,
    event: payment.event
      ? {
          id: payment.event.id,
          eventNo: payment.event.eventNo,
          title: payment.event.title,
          status: payment.event.status,
          eventDate: payment.event.eventDate,
          eventTime: payment.event.eventTime,
          venue: payment.event.venue,
          guestCount: payment.event.guestCount,
          eventTypeName: payment.event.eventType?.name || "Custom Event",
          packageName: payment.event.eventPackage?.name || null,
          subtotal: Number(payment.event.budget?.subtotal || 0),
          charges: Number(payment.event.budget?.charges || 0),
          discount: Number(payment.event.budget?.discount || 0),
          tax: Number(payment.event.budget?.tax || 0),
          grandTotal,
          paidTotal,
          dueAmount: Math.max(0, grandTotal - paidTotal),
          aiCloud: {
            isActive: Boolean(payment.event.entitlement?.isActive),
            storageLimitMB: Number(payment.event.entitlement?.storageLimitMB || 0),
            source: payment.event.entitlement?.source || null,
            expiresAt: payment.event.entitlement?.expiresAt || null,
          },
          services: payment.event.serviceSelections.map((s) => ({
            id: s.id,
            name: s.nameSnapshot || s.service?.name || "Service",
            quantity: s.quantity,
            hours: s.hours,
            days: s.days,
            unitPrice: Number(s.unitPriceSnapshot || 0),
            lineTotal: Number(s.lineTotalSnapshot || 0),
          })),
          foods: payment.event.foodSelections.map((f) => ({
            id: f.id,
            name: f.nameSnapshot || f.foodItem?.name || f.foodPackage?.name || "Catering Item",
            quantity: f.quantitySnapshot || f.quantity || payment.event?.guestCount || 0,
            unitPrice: Number(f.unitPriceSnapshot || 0),
            lineTotal: Number(f.lineTotalSnapshot || 0),
          })),
          paymentHistory: payment.event.payments.map((p) => ({
            id: p.id,
            paymentNo: p.paymentNo,
            invoiceNo: p.invoiceNo,
            amount: Number(p.amount),
            method: p.method,
            milestone: p.milestone,
            gatewayTxnId: p.gatewayTxnId,
            status: p.status,
            paidAt: p.paidAt,
            createdAt: p.createdAt,
          })),
        }
      : null,
    schedule,
  };
};

const getAllPaymentsAdmin = async () => {
  const payments = await prisma.payment.findMany({
    include: {
      customer: { select: { id: true, name: true, email: true, phone: true } },
      event: {
        select: {
          id: true,
          eventNo: true,
          title: true,
          eventDate: true,
          status: true,
          budget: { select: { grandTotal: true, paid: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  let totalCollected = 0;
  let bkashCollected = 0;
  let manualCollected = 0;
  let pendingCount = 0;
  let refundedAmount = 0;

  const formatted = payments.map((p) => {
    const amt = Number(p.amount);
    if (p.status === "SUCCESSFUL") {
      totalCollected += amt;
      if (p.method === "BKASH") bkashCollected += amt;
      else manualCollected += amt;
    } else if (p.status === "PENDING" || p.status === "PROCESSING") {
      pendingCount += 1;
    } else if (p.status === "REFUNDED" || p.status === "PARTIALLY_REFUNDED") {
      refundedAmount += amt;
    }

    return {
      id: p.id,
      paymentNo: p.paymentNo,
      invoiceNo: p.invoiceNo || p.paymentNo,
      amount: amt,
      currency: p.currency,
      method: p.method,
      milestone: p.milestone,
      gateway: p.gateway,
      gatewayTxnId: p.gatewayTxnId,
      bkashPaymentId: p.bkashPaymentId,
      payerAccount: p.payerAccount,
      status: p.status,
      paidAt: p.paidAt,
      createdAt: p.createdAt,
      notes: p.notes,
      customer: p.customer,
      event: p.event
        ? {
            id: p.event.id,
            eventNo: p.event.eventNo,
            title: p.event.title,
            eventDate: p.event.eventDate,
            status: p.event.status,
            grandTotal: Number(p.event.budget?.grandTotal || 0),
            paid: Number(p.event.budget?.paid || 0),
          }
        : null,
    };
  });

  return {
    kpis: {
      totalCollected,
      bkashCollected,
      manualCollected,
      pendingCount,
      refundedAmount,
      totalTransactions: formatted.length,
    },
    payments: formatted,
  };
};

const recordManualPaymentAdmin = async (
  adminId: string,
  payload: {
    eventId: string;
    milestone: MilestoneKey;
    method: PaymentMethod;
    amount?: number;
    referenceNo?: string;
    payerAccount?: string;
    notes?: string;
  }
) => {
  const event = await prisma.event.findUnique({
    where: { id: payload.eventId },
    include: { budget: true },
  });

  if (!event) {
    throw new AppError(httpStatus.NOT_FOUND, "Event not found!");
  }

  const grandTotal = Number(event.budget?.grandTotal || 0);
  const alreadyPaid = Number(event.budget?.paid || 0);
  const due = Math.max(0, grandTotal - alreadyPaid);

  const amount =
    payload.amount !== undefined
      ? Math.min(due > 0 ? due : payload.amount, payload.amount)
      : resolveMilestonePayableAmount(grandTotal, alreadyPaid, payload.milestone).amount;

  if (amount <= 0) {
    throw new AppError(httpStatus.BAD_REQUEST, "Payable amount must be greater than 0.");
  }

  const txnRef =
    payload.referenceNo?.trim() ||
    `MAN-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

  const result = await prisma.$transaction(async (tx) => {
    const { paymentNo, invoiceNo } = await generatePaymentAndInvoiceNumbers(tx);

    const created = await tx.payment.create({
      data: {
        paymentNo,
        invoiceNo,
        eventId: event.id,
        customerId: event.userId,
        amount: new Prisma.Decimal(amount.toFixed(2)),
        currency: "BDT",
        method: payload.method,
        milestone: payload.milestone as PaymentMilestone,
        gateway: "ADMIN_MANUAL_ENTRY",
        payerAccount: payload.payerAccount || null,
        notes: payload.notes || `Recorded by Admin (${payload.method})`,
        status: "PENDING",
      },
    });

    return finalizeSuccessfulPaymentTx(tx, {
      paymentId: created.id,
      gatewayTxnId: txnRef,
      payerAccount: payload.payerAccount || null,
      actorId: adminId,
      rawPayload: {
        recordedByAdminId: adminId,
        method: payload.method,
        notes: payload.notes,
      },
    });
  });

  if ("auditPayload" in result && result.auditPayload) {
    await logAudit(result.auditPayload);
  }

  return result;
};

const refundPaymentAdmin = async (
  adminId: string,
  paymentId: string,
  payload: { reason: string; amount?: number }
) => {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { event: { include: { budget: true } } },
  });

  if (!payment) {
    throw new AppError(httpStatus.NOT_FOUND, "Payment record not found!");
  }

  if (payment.status !== "SUCCESSFUL") {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Only successful payments can be refunded."
    );
  }

  const refundAmt = payload.amount
    ? Math.min(Number(payment.amount), Number(payload.amount))
    : Number(payment.amount);
  const nextStatus =
    refundAmt < Number(payment.amount) ? "PARTIALLY_REFUNDED" : "REFUNDED";

  const updated = await prisma.$transaction(async (tx) => {
    const p = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: nextStatus,
        notes: `${payment.notes ? `${payment.notes} | ` : ""}Refunded (${refundAmt} BDT): ${payload.reason}`,
      },
    });

    if (payment.eventId && payment.event?.budget) {
      const nextPaid = Math.max(0, Number(payment.event.budget.paid) - refundAmt);
      await tx.eventBudget.update({
        where: { eventId: payment.eventId },
        data: {
          paid: new Prisma.Decimal(nextPaid.toFixed(2)),
        },
      });
    }

    return p;
  });

  await logAudit({
    actorId: adminId,
    action: "PAYMENT_REFUNDED",
    entity: "Payment",
    entityId: payment.id,
    before: { status: payment.status, amount: Number(payment.amount) },
    after: { status: nextStatus, refundAmount: refundAmt, reason: payload.reason },
  });

  return updated;
};

const getAdminEventPaymentOverview = async () => {
  const events = await prisma.event.findMany({
    where: { isActive: true },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      eventType: { select: { id: true, name: true, slug: true } },
      eventPackage: { select: { id: true, name: true } },
      budget: true,
      entitlement: {
        select: { isActive: true, storageLimitMB: true, source: true },
      },
      payments: {
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: [{ eventDate: "asc" }, { createdAt: "desc" }],
  });

  let totalContractValue = 0;
  let totalCollected = 0;
  let bkashCollected = 0;
  let officeManualCollected = 0;
  let unpaidEventsCount = 0;
  let advancePaidCount = 0;
  let fullyPaidCount = 0;

  const formattedEvents = events.map((ev) => {
    const grandTotal = Number(ev.budget?.grandTotal || 0);
    const paid = Number(ev.budget?.paid || 0);
    const schedule = computeEventMilestoneSchedule(grandTotal, paid, ev.eventDate);

    if (ev.status !== "CANCELLED") {
      totalContractValue += schedule.grandTotal;
      totalCollected += schedule.paid;

      if (schedule.isFullyPaid) {
        fullyPaidCount += 1;
      } else if (schedule.isAdvancePaid) {
        advancePaidCount += 1;
      } else if (schedule.grandTotal > 0) {
        unpaidEventsCount += 1;
      }
    }

    for (const p of ev.payments) {
      if (p.status === "SUCCESSFUL") {
        const amt = Number(p.amount);
        if (p.method === "BKASH") bkashCollected += amt;
        else officeManualCollected += amt;
      }
    }

    return {
      id: ev.id,
      eventNo: ev.eventNo,
      title: ev.title,
      status: ev.status,
      eventDate: ev.eventDate,
      eventTime: ev.eventTime,
      venue: ev.venue,
      guestCount: ev.guestCount,
      bookingMode: ev.bookingMode,
      eventTypeName: ev.eventType?.name || "Custom Event",
      packageName: ev.eventPackage?.name || null,
      customer: ev.user,
      aiCloud: {
        isActive: Boolean(ev.entitlement?.isActive),
        storageLimitMB: Number(ev.entitlement?.storageLimitMB || 0),
        source: ev.entitlement?.source || null,
      },
      schedule,
      paymentsCount: ev.payments.length,
      lastPaymentAt: ev.payments[0]?.paidAt || ev.payments[0]?.createdAt || null,
      payments: ev.payments.map((p) => ({
        id: p.id,
        paymentNo: p.paymentNo,
        invoiceNo: p.invoiceNo || p.paymentNo,
        amount: Number(p.amount),
        method: p.method,
        milestone: p.milestone,
        gatewayTxnId: p.gatewayTxnId,
        status: p.status,
        paidAt: p.paidAt,
        createdAt: p.createdAt,
        notes: p.notes,
      })),
    };
  });

  return {
    kpis: {
      totalEvents: formattedEvents.filter((e) => e.status !== "CANCELLED").length,
      totalContractValue,
      totalCollected,
      totalDue: Math.max(0, totalContractValue - totalCollected),
      bkashCollected,
      officeManualCollected,
      unpaidEventsCount,
      advancePaidCount,
      fullyPaidCount,
    },
    events: formattedEvents,
  };
};

export const PaymentService = {
  getEventPaymentSummary,
  initiateBkashPayment,
  executeSandboxSimulator,
  handleLiveBkashCallback,
  getPaymentReceipt,
  getAllPaymentsAdmin,
  getAdminEventPaymentOverview,
  recordManualPaymentAdmin,
  refundPaymentAdmin,
};
