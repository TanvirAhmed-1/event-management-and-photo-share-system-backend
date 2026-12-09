export type MilestoneKey =
  | "ADVANCE"
  | "PRE_EVENT"
  | "FINAL_SETTLEMENT"
  | "FULL_PAYMENT"
  | "CUSTOM";

export const MILESTONE_RATES = {
  ADVANCE: 0.3, // 30% Booking Advance / Token — locks date & unlocks AI Photo Cloud
  PRE_EVENT: 0.5, // 50% Pre-Event Installment (5 days prior)
  FINAL_SETTLEMENT: 0.2, // 20% Final Settlement (remainder)
} as const;

export interface MilestoneItem {
  key: "ADVANCE" | "PRE_EVENT" | "FINAL_SETTLEMENT";
  label: string;
  percentage: number;
  amount: number;
  paidPortion: number;
  remaining: number;
  dueDate: string | null;
  status: "PAID" | "PARTIAL" | "DUE" | "UPCOMING";
  description: string;
  unlocksAiCloud?: boolean;
}

export interface EventMilestoneSchedule {
  grandTotal: number;
  paid: number;
  dueAmount: number;
  paidPercent: number;
  advanceRequired: number;
  isAdvancePaid: boolean;
  isFullyPaid: boolean;
  milestones: MilestoneItem[];
  nextDueMilestone: "ADVANCE" | "PRE_EVENT" | "FINAL_SETTLEMENT" | null;
}

const round2 = (n: number) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

export function computeEventMilestoneSchedule(
  rawGrandTotal: number,
  rawPaid: number,
  eventDate?: Date | string | null
): EventMilestoneSchedule {
  const grandTotal = Math.max(0, round2(rawGrandTotal));
  const paid = Math.min(grandTotal, Math.max(0, round2(rawPaid)));
  const dueAmount = Math.max(0, round2(grandTotal - paid));
  const paidPercent = grandTotal > 0 ? Math.min(100, Math.round((paid / grandTotal) * 100)) : 0;

  const advanceAmount = round2(grandTotal * MILESTONE_RATES.ADVANCE);
  const preEventAmount = round2(grandTotal * MILESTONE_RATES.PRE_EVENT);
  // Final settlement absorbs rounding differences so sum strictly equals grandTotal
  const finalAmount = Math.max(0, round2(grandTotal - advanceAmount - preEventAmount));

  const parsedEventDate = eventDate ? new Date(eventDate) : null;
  const hasValidDate = parsedEventDate && !isNaN(parsedEventDate.getTime());

  const preEventDate = hasValidDate
    ? new Date(parsedEventDate!.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString()
    : null;
  const finalDate = hasValidDate ? parsedEventDate!.toISOString() : null;

  let remainingPaidPool = paid;

  const allocate = (target: number) => {
    const paidPortion = Math.min(target, Math.max(0, round2(remainingPaidPool)));
    remainingPaidPool = Math.max(0, round2(remainingPaidPool - paidPortion));
    const remaining = Math.max(0, round2(target - paidPortion));
    return { paidPortion, remaining };
  };

  const advAlloc = allocate(advanceAmount);
  const preAlloc = allocate(preEventAmount);
  const finAlloc = allocate(finalAmount);

  const isAdvancePaid = grandTotal > 0 ? advAlloc.remaining <= 0.01 : false;
  const isPrePaid = grandTotal > 0 ? preAlloc.remaining <= 0.01 : false;
  const isFinalPaid = grandTotal > 0 ? finAlloc.remaining <= 0.01 : false;

  const advStatus: MilestoneItem["status"] =
    grandTotal <= 0 ? "UPCOMING" : isAdvancePaid ? "PAID" : advAlloc.paidPortion > 0 ? "PARTIAL" : "DUE";

  const preStatus: MilestoneItem["status"] =
    grandTotal <= 0
      ? "UPCOMING"
      : isPrePaid
      ? "PAID"
      : preAlloc.paidPortion > 0
      ? "PARTIAL"
      : isAdvancePaid
      ? "DUE"
      : "UPCOMING";

  const finStatus: MilestoneItem["status"] =
    grandTotal <= 0
      ? "UPCOMING"
      : isFinalPaid
      ? "PAID"
      : finAlloc.paidPortion > 0
      ? "PARTIAL"
      : isPrePaid
      ? "DUE"
      : "UPCOMING";

  const milestones: MilestoneItem[] = [
    {
      key: "ADVANCE",
      label: "Booking Advance / Token",
      percentage: 30,
      amount: advanceAmount,
      paidPortion: advAlloc.paidPortion,
      remaining: advAlloc.remaining,
      dueDate: new Date().toISOString(),
      status: advStatus,
      description:
        "Confirms event booking, locks date-based service stock, and auto-activates AI Photo Finder Cloud.",
      unlocksAiCloud: true,
    },
    {
      key: "PRE_EVENT",
      label: "Pre-Event Installment",
      percentage: 50,
      amount: preEventAmount,
      paidPortion: preAlloc.paidPortion,
      remaining: preAlloc.remaining,
      dueDate: preEventDate,
      status: preStatus,
      description:
        "Due 5 days before event date for catering ingredients, stage decor, lighting & vendor prep.",
    },
    {
      key: "FINAL_SETTLEMENT",
      label: "Final Settlement",
      percentage: 20,
      amount: finalAmount,
      paidPortion: finAlloc.paidPortion,
      remaining: finAlloc.remaining,
      dueDate: finalDate,
      status: finStatus,
      description:
        "Clears remaining event balance on or before event day for full invoice settlement.",
    },
  ];

  const nextDue = milestones.find((m) => m.remaining > 0.01)?.key || null;

  return {
    grandTotal,
    paid,
    dueAmount,
    paidPercent,
    advanceRequired: advanceAmount,
    isAdvancePaid,
    isFullyPaid: grandTotal > 0 && dueAmount <= 0.01,
    milestones,
    nextDueMilestone: nextDue,
  };
}

export function resolveMilestonePayableAmount(
  grandTotal: number,
  paid: number,
  milestone: MilestoneKey
): { amount: number; normalizedMilestone: MilestoneKey } {
  const schedule = computeEventMilestoneSchedule(grandTotal, paid);

  if (schedule.dueAmount <= 0.01) {
    return { amount: 0, normalizedMilestone: milestone };
  }

  if (milestone === "FULL_PAYMENT") {
    return { amount: schedule.dueAmount, normalizedMilestone: "FULL_PAYMENT" };
  }

  if (milestone === "ADVANCE") {
    const m = schedule.milestones[0];
    const amount = m.remaining > 0.01 ? m.remaining : schedule.dueAmount;
    return { amount: Math.min(schedule.dueAmount, amount), normalizedMilestone: "ADVANCE" };
  }

  if (milestone === "PRE_EVENT") {
    const m = schedule.milestones[1];
    // If advance is still due and user chooses pre-event, cover remaining advance + pre-event or remaining due
    const amount = m.remaining > 0.01 ? m.remaining : schedule.dueAmount;
    return { amount: Math.min(schedule.dueAmount, amount), normalizedMilestone: "PRE_EVENT" };
  }

  if (milestone === "FINAL_SETTLEMENT") {
    const m = schedule.milestones[2];
    const amount = m.remaining > 0.01 ? m.remaining : schedule.dueAmount;
    return { amount: Math.min(schedule.dueAmount, amount), normalizedMilestone: "FINAL_SETTLEMENT" };
  }

  return { amount: schedule.dueAmount, normalizedMilestone: "CUSTOM" };
}
