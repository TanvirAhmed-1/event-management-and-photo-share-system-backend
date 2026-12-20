import cron from "node-cron";
import prisma from "../utils/prisma";
import { logAudit } from "../utils/audit";
import {
  NotificationService,
  type NotifyUserPayload,
} from "../modules/notification/notification.service";

async function notifyUserOnce(payload: NotifyUserPayload) {
  const existing = await prisma.notification.findFirst({
    where: {
      userId: payload.userId,
      type: payload.type || "INFO",
      link: payload.link || null,
    },
    select: { id: true },
  });
  if (existing) return null;
  return NotificationService.notifyUser(payload);
}

/**
 * Releases expired unpaid drafts (BOOKING_IN_PROGRESS past holdExpiresAt or >48h old with 0 paid)
 * so reserved date service stock returns automatically to inventory.
 */
export async function runDraftHoldExpiryJob() {
  const settings = await prisma.platformSetting.findUnique({ where: { id: "default" } });
  const holdHours = settings?.draftHoldHours || 48;
  const cutoff = new Date(Date.now() - holdHours * 60 * 60 * 1000);

  const expiredDrafts = await prisma.event.findMany({
    where: {
      status: "BOOKING_IN_PROGRESS",
      OR: [
        { holdExpiresAt: { lt: new Date() } },
        { holdExpiresAt: null, createdAt: { lt: cutoff } },
      ],
    },
    include: { budget: true },
  });

  let releasedCount = 0;
  for (const ev of expiredDrafts) {
    const paid = Number(ev.budget?.paid || 0);
    if (paid > 0) continue;

    const cancelled = await prisma.$transaction(async (tx) => {
      const updated = await tx.event.updateMany({
        where: { id: ev.id, status: "BOOKING_IN_PROGRESS" },
        data: { status: "CANCELLED", isActive: false },
      });
      if (updated.count === 0) return false;

      await tx.eventServiceSelection.updateMany({
        where: { eventId: ev.id },
        data: { status: "CANCELLED" },
      });
      await tx.aiPhotoShareEntitlement.updateMany({
        where: { eventId: ev.id },
        data: { isActive: false },
      });
      return true;
    });

    if (!cancelled) continue;

    await logAudit({
      action: "HOLD_EXPIRED_AUTO_CANCELLED",
      entity: "Event",
      entityId: ev.id,
      after: { holdHours, releasedStock: true },
    });

    await notifyUserOnce({
      userId: ev.userId,
      type: "HOLD_EXPIRED",
      title: `Booking Hold Expired: ${ev.title}`,
      body: `Your ${holdHours}h unpaid booking hold expired and reserved service stock was released. You can rebook anytime.`,
      link: `/dashboard/events/${ev.id}`,
      sendEmailCopy: true,
    });
    releasedCount++;
  }

  return releasedCount;
}

/**
 * Daily reminders:
 * - T-7 days: 50% Pre-Event installment due
 * - T-1 day: Event Tomorrow reminder
 * - T+2 days: Post-event review request
 */
export async function runDailyEventRemindersJob() {
  const now = new Date();
  const startOfDay = (offsetDays: number) => {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + offsetDays);
    return d;
  };

  const t7Start = startOfDay(7);
  const t7End = startOfDay(8);
  const t1Start = startOfDay(1);
  const t1End = startOfDay(2);
  const past2Start = startOfDay(-2);
  const past2End = startOfDay(-1);

  const [duePreEvents, tomorrowEvents, completedEvents] = await Promise.all([
    prisma.event.findMany({
      where: {
        status: "CONFIRMED",
        eventDate: { gte: t7Start, lt: t7End },
      },
      include: { budget: true },
    }),
    prisma.event.findMany({
      where: {
        status: "CONFIRMED",
        eventDate: { gte: t1Start, lt: t1End },
      },
    }),
    prisma.event.findMany({
      where: {
        status: { in: ["CONFIRMED", "COMPLETED"] },
        eventDate: { gte: past2Start, lt: past2End },
      },
    }),
  ]);

  for (const ev of duePreEvents) {
    const total = Number(ev.budget?.grandTotal || 0);
    const paid = Number(ev.budget?.paid || 0);
    if (total > 0 && paid < total * 0.79) {
      await notifyUserOnce({
        userId: ev.userId,
        type: "PAYMENT_DUE",
        title: `50% Pre-Event Installment Due: ${ev.title}`,
        body: `Your event is in 7 days. Please complete your 50% pre-event installment to finalize catering and crew dispatch.`,
        link: `/dashboard/events/${ev.id}`,
        sendEmailCopy: true,
      });
    }
  }

  for (const ev of tomorrowEvents) {
    await notifyUserOnce({
      userId: ev.userId,
      type: "EVENT_REMINDER",
      title: `Your Event Is Tomorrow: ${ev.title}`,
      body: `Everything is scheduled for tomorrow at ${ev.venue || "your venue"}. Remember to share your Guest QR Standee!`,
      link: `/dashboard/events/${ev.id}`,
      sendEmailCopy: true,
    });
  }

  for (const ev of completedEvents) {
    await notifyUserOnce({
      userId: ev.userId,
      type: "REVIEW_REQUEST",
      title: `How was "${ev.title}"?`,
      body: `We hope your celebration was unforgettable! Share a quick review from your event dashboard.`,
      link: `/dashboard/events/${ev.id}`,
      sendEmailCopy: true,
    });
  }
}

export function startScheduledJobs() {
  // Run draft hold expiry every hour at minute 15
  cron.schedule("15 * * * *", async () => {
    try {
      const count = await runDraftHoldExpiryJob();
      if (count > 0) {
        console.log(`[Scheduler] Released ${count} expired draft booking holds.`);
      }
    } catch (err) {
      console.error("[Scheduler] Draft hold expiry job failed:", err);
    }
  });

  // Run daily event reminders at 9:00 AM server time
  cron.schedule("0 9 * * *", async () => {
    try {
      await runDailyEventRemindersJob();
    } catch (err) {
      console.error("[Scheduler] Daily reminder job failed:", err);
    }
  });

  console.log("[Scheduler] Eventora automated jobs registered (hourly hold expiry + daily reminders).");
}
