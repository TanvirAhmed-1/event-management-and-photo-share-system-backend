import prisma from "../../utils/prisma";
import { toDecimal } from "../../utils/money";

function formatDateKey(dateValue: Date | string | null | undefined): string | null {
  if (!dateValue) return null;
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * Computes normalized payroll totals & payment status from numeric inputs.
 */
function computeAssignmentFinancials(input: {
  baseWage: number;
  bonusAmount?: number;
  allowanceAmount?: number;
  paidAmount?: number;
}) {
  const baseWage = Math.max(0, Number(input.baseWage || 0));
  const bonusAmount = Math.max(0, Number(input.bonusAmount || 0));
  const allowanceAmount = Math.max(0, Number(input.allowanceAmount || 0));
  const totalPayable = baseWage + bonusAmount + allowanceAmount;
  const paidAmount = Math.min(totalPayable, Math.max(0, Number(input.paidAmount || 0)));

  let paymentStatus: "PAID" | "PARTIAL" | "UNPAID" = "UNPAID";
  if (totalPayable > 0 && paidAmount >= totalPayable) {
    paymentStatus = "PAID";
  } else if (paidAmount > 0) {
    paymentStatus = "PARTIAL";
  }

  return {
    baseWage,
    bonusAmount,
    allowanceAmount,
    totalPayable,
    paidAmount,
    paymentStatus,
  };
}

const getScheduleOverview = async () => {
  const [settings, dateBlocks, events] = await Promise.all([
    prisma.platformSetting.findUnique({ where: { id: "default" } }),
    prisma.eventDateBlock.findMany({ orderBy: { date: "asc" } }),
    prisma.event.findMany({
      include: {
        eventType: { select: { id: true, name: true, slug: true } },
        eventPackage: { select: { id: true, name: true, basePrice: true } },
        budget: true,
        user: { select: { id: true, name: true, phone: true, email: true } },
        staffAssignments: {
          include: {
            staffMember: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: [{ eventDate: "asc" }, { createdAt: "desc" }],
    }),
  ]);

  // Detect any worker double-booked on the same calendar date
  const dateWorkerMap = new Map<
    string,
    Map<string, { staffName: string; eventTitles: string[] }>
  >();

  for (const ev of events) {
    const dateKey = formatDateKey(ev.eventDate);
    if (!dateKey || ev.status === "CANCELLED") continue;
    if (!dateWorkerMap.has(dateKey)) {
      dateWorkerMap.set(dateKey, new Map());
    }
    const perDateMap = dateWorkerMap.get(dateKey)!;
    for (const assign of ev.staffAssignments) {
      const existing = perDateMap.get(assign.staffMemberId) || {
        staffName: assign.staffMember.name,
        eventTitles: [],
      };
      existing.eventTitles.push(ev.title);
      perDateMap.set(assign.staffMemberId, existing);
    }
  }

  const workerConflicts: Array<{
    date: string;
    staffMemberId: string;
    staffName: string;
    eventTitles: string[];
  }> = [];

  for (const [date, workers] of dateWorkerMap.entries()) {
    for (const [staffMemberId, info] of workers.entries()) {
      if (info.eventTitles.length > 1) {
        workerConflicts.push({
          date,
          staffMemberId,
          staffName: info.staffName,
          eventTitles: info.eventTitles,
        });
      }
    }
  }

  return {
    settings: settings || {
      id: "default",
      maxEventsPerDay: 1,
      allowSameDateRequests: true,
      warnAdminOnSameDate: true,
      serviceCities: ["Dhaka", "Chittagong", "Sylhet", "Rajshahi", "Cox's Bazar", "Khulna"],
    },
    dateBlocks,
    events,
    workerConflicts,
  };
};

const upsertDateBlock = async (payload: {
  date: string;
  status: string;
  maxEventsOverride?: number | null;
  reason?: string;
}) => {
  const parsedDate = new Date(payload.date);
  if (Number.isNaN(parsedDate.getTime())) {
    throw new Error("Invalid date provided.");
  }

  return prisma.eventDateBlock.upsert({
    where: { date: parsedDate },
    update: {
      status: payload.status,
      maxEventsOverride:
        payload.maxEventsOverride !== undefined && payload.maxEventsOverride !== null
          ? Number(payload.maxEventsOverride)
          : null,
      reason: payload.reason?.trim() || null,
    },
    create: {
      date: parsedDate,
      status: payload.status,
      maxEventsOverride:
        payload.maxEventsOverride !== undefined && payload.maxEventsOverride !== null
          ? Number(payload.maxEventsOverride)
          : null,
      reason: payload.reason?.trim() || null,
    },
  });
};

const deleteDateBlock = async (id: string) => {
  const existing = await prisma.eventDateBlock.findUnique({ where: { id } });
  if (!existing) {
    throw new Error("Date block not found!");
  }
  await prisma.eventDateBlock.delete({ where: { id } });
  return { message: "Date status override removed." };
};

const getAllStaff = async () => {
  const staff = await prisma.staffMember.findMany({
    include: {
      assignments: {
        include: {
          event: { select: { id: true, title: true, eventDate: true, status: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: [{ department: "asc" }, { name: "asc" }],
  });

  return staff.map((member) => {
    const totalEarned = member.assignments.reduce(
      (sum, a) => sum + Number(a.totalPayable || 0),
      0
    );
    const totalBenefits = member.assignments.reduce(
      (sum, a) => sum + Number(a.bonusAmount || 0) + Number(a.allowanceAmount || 0),
      0
    );
    const totalPaid = member.assignments.reduce(
      (sum, a) => sum + Number(a.paidAmount || 0),
      0
    );
    return {
      ...member,
      stats: {
        assignmentsCount: member.assignments.length,
        totalEarned,
        totalBenefits,
        totalPaid,
        totalDue: Math.max(0, totalEarned - totalPaid),
      },
    };
  });
};

const createStaff = async (payload: {
  name: string;
  phone: string;
  email?: string;
  roleTitle: string;
  department: string;
  employmentType?: string;
  defaultDailyRate: number;
  payoutAccount?: string;
}) => {
  const existing = await prisma.staffMember.findUnique({
    where: { phone: payload.phone.trim() },
  });
  if (existing) {
    throw new Error("A staff member with this phone number already exists!");
  }

  return prisma.staffMember.create({
    data: {
      name: payload.name.trim(),
      phone: payload.phone.trim(),
      email: payload.email?.trim() || null,
      roleTitle: payload.roleTitle.trim(),
      department: payload.department || "Operations",
      employmentType: payload.employmentType || "FREELANCE",
      defaultDailyRate: toDecimal(Number(payload.defaultDailyRate || 0)),
      payoutAccount: payload.payoutAccount?.trim() || null,
      isActive: true,
    },
  });
};

const updateStaff = async (
  id: string,
  payload: Partial<{
    name: string;
    phone: string;
    email: string;
    roleTitle: string;
    department: string;
    employmentType: string;
    defaultDailyRate: number;
    payoutAccount: string;
    isActive: boolean;
  }>
) => {
  const existing = await prisma.staffMember.findUnique({ where: { id } });
  if (!existing) {
    throw new Error("Staff member not found!");
  }

  if (payload.phone && payload.phone.trim() !== existing.phone) {
    const duplicate = await prisma.staffMember.findUnique({
      where: { phone: payload.phone.trim() },
    });
    if (duplicate && duplicate.id !== id) {
      throw new Error("A staff member with this phone number already exists!");
    }
  }

  return prisma.staffMember.update({
    where: { id },
    data: {
      ...(payload.name ? { name: payload.name.trim() } : {}),
      ...(payload.phone ? { phone: payload.phone.trim() } : {}),
      ...(payload.email !== undefined ? { email: payload.email?.trim() || null } : {}),
      ...(payload.roleTitle ? { roleTitle: payload.roleTitle.trim() } : {}),
      ...(payload.department ? { department: payload.department } : {}),
      ...(payload.employmentType ? { employmentType: payload.employmentType } : {}),
      ...(payload.defaultDailyRate !== undefined
        ? { defaultDailyRate: toDecimal(Number(payload.defaultDailyRate)) }
        : {}),
      ...(payload.payoutAccount !== undefined
        ? { payoutAccount: payload.payoutAccount?.trim() || null }
        : {}),
      ...(payload.isActive !== undefined ? { isActive: Boolean(payload.isActive) } : {}),
    },
  });
};

const deleteStaff = async (id: string) => {
  const existing = await prisma.staffMember.findUnique({ where: { id } });
  if (!existing) {
    throw new Error("Staff member not found!");
  }
  await prisma.staffMember.delete({ where: { id } });
  return { message: "Staff member removed from roster." };
};

/**
 * Throws 409 Conflict if any of the given workers are already assigned
 * to another non-cancelled event on the same calendar date.
 */
async function assertWorkersAvailableForDate(
  eventId: string,
  eventDate: Date | null | undefined,
  eventStatus: string | undefined,
  staffMemberIds: string[]
) {
  if (!eventDate || eventStatus === "CANCELLED" || staffMemberIds.length === 0) {
    return;
  }

  const dateKey = formatDateKey(eventDate);
  if (!dateKey) return;

  const dayStart = new Date(`${dateKey}T00:00:00.000Z`);
  const dayEnd = new Date(`${dateKey}T23:59:59.999Z`);

  const conflicts = await prisma.eventStaffAssignment.findMany({
    where: {
      staffMemberId: { in: staffMemberIds },
      eventId: { not: eventId },
      event: {
        status: { not: "CANCELLED" },
        eventDate: {
          gte: dayStart,
          lte: dayEnd,
        },
      },
    },
    include: {
      staffMember: { select: { name: true } },
      event: { select: { title: true } },
    },
  });

  if (conflicts.length > 0) {
    const details = conflicts
      .map((c) => `${c.staffMember.name} (already booked on "${c.event.title}")`)
      .join(", ");
    const err = new Error(
      `Same-date worker conflict on ${dateKey}: ${details}. A worker cannot be booked on two events on the same date.`
    ) as Error & { statusCode?: number };
    err.statusCode = 409;
    throw err;
  }
}

const assignStaffToEvent = async (payload: {
  eventId: string;
  staffMemberId: string;
  position: string;
  shiftStart?: string;
  shiftEnd?: string;
  baseWage: number;
  bonusAmount?: number;
  allowanceAmount?: number;
  paidAmount?: number;
  paymentMethod?: string;
  notes?: string;
}) => {
  const [event, staff] = await Promise.all([
    prisma.event.findUnique({ where: { id: payload.eventId } }),
    prisma.staffMember.findUnique({ where: { id: payload.staffMemberId } }),
  ]);

  if (!event) throw new Error("Event not found!");
  if (!staff) throw new Error("Staff member not found!");

  await assertWorkersAvailableForDate(event.id, event.eventDate, event.status, [
    payload.staffMemberId,
  ]);

  const calc = computeAssignmentFinancials(payload);

  const assignment = await prisma.eventStaffAssignment.upsert({
    where: {
      eventId_staffMemberId: {
        eventId: payload.eventId,
        staffMemberId: payload.staffMemberId,
      },
    },
    update: {
      position: payload.position.trim(),
      shiftStart: payload.shiftStart?.trim() || null,
      shiftEnd: payload.shiftEnd?.trim() || null,
      baseWage: toDecimal(calc.baseWage),
      bonusAmount: toDecimal(calc.bonusAmount),
      allowanceAmount: toDecimal(calc.allowanceAmount),
      totalPayable: toDecimal(calc.totalPayable),
      paidAmount: toDecimal(calc.paidAmount),
      paymentStatus: calc.paymentStatus,
      paymentMethod: payload.paymentMethod || null,
      paidAt: calc.paymentStatus === "PAID" ? new Date() : null,
      notes: payload.notes?.trim() || null,
    },
    create: {
      eventId: payload.eventId,
      staffMemberId: payload.staffMemberId,
      position: payload.position.trim(),
      shiftStart: payload.shiftStart?.trim() || null,
      shiftEnd: payload.shiftEnd?.trim() || null,
      baseWage: toDecimal(calc.baseWage),
      bonusAmount: toDecimal(calc.bonusAmount),
      allowanceAmount: toDecimal(calc.allowanceAmount),
      totalPayable: toDecimal(calc.totalPayable),
      paidAmount: toDecimal(calc.paidAmount),
      paymentStatus: calc.paymentStatus,
      paymentMethod: payload.paymentMethod || null,
      paidAt: calc.paymentStatus === "PAID" ? new Date() : null,
      notes: payload.notes?.trim() || null,
    },
    include: {
      staffMember: true,
      event: { select: { id: true, title: true, eventDate: true } },
    },
  });

  return { assignment, dateConflictWarning: null };
};

const syncEventCrewTags = async (
  eventId: string,
  payload: { staffMemberIds: string[] }
) => {
  const uniqueIds = Array.from(
    new Set((payload.staffMemberIds || []).filter(Boolean))
  );

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: { staffAssignments: true },
  });
  if (!event) throw new Error("Event not found!");

  await assertWorkersAvailableForDate(
    event.id,
    event.eventDate,
    event.status,
    uniqueIds
  );

  const staffMembers = uniqueIds.length
    ? await prisma.staffMember.findMany({
        where: { id: { in: uniqueIds } },
      })
    : [];

  if (staffMembers.length !== uniqueIds.length) {
    throw new Error("One or more selected workers were not found.");
  }

  const existingIds = new Set(
    event.staffAssignments.map((a) => a.staffMemberId)
  );
  const staffMap = new Map(staffMembers.map((m) => [m.id, m]));

  await prisma.$transaction(async (tx) => {
    await tx.eventStaffAssignment.deleteMany({
      where: {
        eventId,
        ...(uniqueIds.length > 0
          ? { staffMemberId: { notIn: uniqueIds } }
          : {}),
      },
    });

    for (const staffId of uniqueIds) {
      if (existingIds.has(staffId)) continue;
      const member = staffMap.get(staffId)!;
      const wage = Number(member.defaultDailyRate || 0);
      await tx.eventStaffAssignment.create({
        data: {
          eventId,
          staffMemberId: staffId,
          position: member.roleTitle || member.department || "Crew Member",
          baseWage: toDecimal(wage),
          bonusAmount: toDecimal(0),
          allowanceAmount: toDecimal(0),
          totalPayable: toDecimal(wage),
          paidAmount: toDecimal(0),
          paymentStatus: "UNPAID",
        },
      });
    }
  });

  return prisma.eventStaffAssignment.findMany({
    where: { eventId },
    include: { staffMember: true },
    orderBy: { createdAt: "asc" },
  });
};

const updateStaffAssignment = async (
  id: string,
  payload: Partial<{
    position: string;
    shiftStart: string;
    shiftEnd: string;
    baseWage: number;
    bonusAmount: number;
    allowanceAmount: number;
    paidAmount: number;
    paymentMethod: string;
    notes: string;
    markFullPaid: boolean;
  }>
) => {
  const existing = await prisma.eventStaffAssignment.findUnique({ where: { id } });
  if (!existing) {
    throw new Error("Worker assignment not found!");
  }

  const baseWage =
    payload.baseWage !== undefined ? Number(payload.baseWage) : Number(existing.baseWage);
  const bonusAmount =
    payload.bonusAmount !== undefined
      ? Number(payload.bonusAmount)
      : Number(existing.bonusAmount);
  const allowanceAmount =
    payload.allowanceAmount !== undefined
      ? Number(payload.allowanceAmount)
      : Number(existing.allowanceAmount);

  const rawTotal = Math.max(0, baseWage) + Math.max(0, bonusAmount) + Math.max(0, allowanceAmount);
  const paidAmount = payload.markFullPaid
    ? rawTotal
    : payload.paidAmount !== undefined
    ? Number(payload.paidAmount)
    : Number(existing.paidAmount);

  const calc = computeAssignmentFinancials({
    baseWage,
    bonusAmount,
    allowanceAmount,
    paidAmount,
  });

  return prisma.eventStaffAssignment.update({
    where: { id },
    data: {
      ...(payload.position ? { position: payload.position.trim() } : {}),
      ...(payload.shiftStart !== undefined
        ? { shiftStart: payload.shiftStart?.trim() || null }
        : {}),
      ...(payload.shiftEnd !== undefined
        ? { shiftEnd: payload.shiftEnd?.trim() || null }
        : {}),
      baseWage: toDecimal(calc.baseWage),
      bonusAmount: toDecimal(calc.bonusAmount),
      allowanceAmount: toDecimal(calc.allowanceAmount),
      totalPayable: toDecimal(calc.totalPayable),
      paidAmount: toDecimal(calc.paidAmount),
      paymentStatus: calc.paymentStatus,
      ...(payload.paymentMethod !== undefined
        ? { paymentMethod: payload.paymentMethod || null }
        : {}),
      paidAt:
        calc.paymentStatus === "PAID"
          ? existing.paidAt || new Date()
          : null,
      ...(payload.notes !== undefined ? { notes: payload.notes?.trim() || null } : {}),
    },
    include: {
      staffMember: true,
      event: { select: { id: true, title: true, eventDate: true } },
    },
  });
};

const deleteStaffAssignment = async (id: string) => {
  const existing = await prisma.eventStaffAssignment.findUnique({ where: { id } });
  if (!existing) {
    throw new Error("Worker assignment not found!");
  }
  await prisma.eventStaffAssignment.delete({ where: { id } });
  return { message: "Worker assignment removed from event." };
};

const createEventExpense = async (payload: {
  eventId: string;
  category: string;
  title: string;
  vendorName?: string;
  amount: number;
  paidAmount?: number;
  paymentStatus?: string;
  notes?: string;
}) => {
  const event = await prisma.event.findUnique({ where: { id: payload.eventId } });
  if (!event) {
    throw new Error("Event not found!");
  }

  const amount = Math.max(0, Number(payload.amount || 0));
  const paidAmount =
    payload.paidAmount !== undefined ? Math.max(0, Number(payload.paidAmount)) : amount;
  const paymentStatus =
    payload.paymentStatus || (paidAmount >= amount ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID");

  return prisma.eventExpense.create({
    data: {
      eventId: payload.eventId,
      category: payload.category || "OTHER",
      title: payload.title.trim(),
      vendorName: payload.vendorName?.trim() || null,
      amount: toDecimal(amount),
      paidAmount: toDecimal(paidAmount),
      paymentStatus,
      notes: payload.notes?.trim() || null,
    },
  });
};

const updateEventExpense = async (
  id: string,
  payload: Partial<{
    category: string;
    title: string;
    vendorName: string;
    amount: number;
    paidAmount: number;
    paymentStatus: string;
    notes: string;
  }>
) => {
  const existing = await prisma.eventExpense.findUnique({ where: { id } });
  if (!existing) {
    throw new Error("Expense record not found!");
  }

  const amount =
    payload.amount !== undefined ? Math.max(0, Number(payload.amount)) : Number(existing.amount);
  const paidAmount =
    payload.paidAmount !== undefined
      ? Math.max(0, Number(payload.paidAmount))
      : Number(existing.paidAmount);
  const paymentStatus =
    payload.paymentStatus || (paidAmount >= amount ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID");

  return prisma.eventExpense.update({
    where: { id },
    data: {
      ...(payload.category ? { category: payload.category } : {}),
      ...(payload.title ? { title: payload.title.trim() } : {}),
      ...(payload.vendorName !== undefined
        ? { vendorName: payload.vendorName?.trim() || null }
        : {}),
      amount: toDecimal(amount),
      paidAmount: toDecimal(paidAmount),
      paymentStatus,
      ...(payload.notes !== undefined ? { notes: payload.notes?.trim() || null } : {}),
    },
  });
};

const deleteEventExpense = async (id: string) => {
  const existing = await prisma.eventExpense.findUnique({ where: { id } });
  if (!existing) {
    throw new Error("Expense record not found!");
  }
  await prisma.eventExpense.delete({ where: { id } });
  return { message: "Expense deleted successfully." };
};

const getAccountingReport = async () => {
  const events = await prisma.event.findMany({
    include: {
      eventType: { select: { id: true, name: true, slug: true } },
      eventPackage: {
        select: { id: true, name: true, basePrice: true, pricePerPerson: true, includedGuests: true },
      },
      budget: true,
      user: { select: { id: true, name: true, email: true, phone: true } },
      staffAssignments: {
        include: { staffMember: true },
        orderBy: { createdAt: "asc" },
      },
      expenses: {
        orderBy: { expenseDate: "desc" },
      },
    },
    orderBy: [{ eventDate: "desc" }, { createdAt: "desc" }],
  });

  let grossRevenue = 0;
  let totalStaffWages = 0;
  let totalStaffBenefits = 0;
  let totalStaffPaid = 0;
  let totalStaffDue = 0;
  let totalOperationalExpenses = 0;

  const allAssignments: any[] = [];
  const allExpenses: any[] = [];

  const eventLedgers = events.map((ev) => {
    // Determine client revenue from locked EventBudget or Package formula
    let clientRevenue = Number(ev.budget?.grandTotal || 0);
    if (clientRevenue === 0 && ev.eventPackage) {
      const base = Number(ev.eventPackage.basePrice || 0);
      const included = Number(ev.eventPackage.includedGuests || 100);
      const extraPrice = Number(ev.eventPackage.pricePerPerson || 0);
      const guests = Number(ev.guestCount || included);
      clientRevenue = base + Math.max(0, guests - included) * extraPrice;
    }

    const staffBaseWages = ev.staffAssignments.reduce(
      (sum, a) => sum + Number(a.baseWage || 0),
      0
    );
    const staffBenefits = ev.staffAssignments.reduce(
      (sum, a) => sum + Number(a.bonusAmount || 0) + Number(a.allowanceAmount || 0),
      0
    );
    const staffCost = staffBaseWages + staffBenefits;
    const staffPaid = ev.staffAssignments.reduce(
      (sum, a) => sum + Number(a.paidAmount || 0),
      0
    );
    const staffDue = Math.max(0, staffCost - staffPaid);

    const operationalExpense = ev.expenses.reduce(
      (sum, ex) => sum + Number(ex.amount || 0),
      0
    );

    const totalCost = staffCost + operationalExpense;
    const netProfit = clientRevenue - totalCost;
    const profitMarginPct =
      clientRevenue > 0 ? Math.round((netProfit / clientRevenue) * 1000) / 10 : 0;

    grossRevenue += clientRevenue;
    totalStaffWages += staffBaseWages;
    totalStaffBenefits += staffBenefits;
    totalStaffPaid += staffPaid;
    totalStaffDue += staffDue;
    totalOperationalExpenses += operationalExpense;

    for (const a of ev.staffAssignments) {
      allAssignments.push({
        ...a,
        baseWage: Number(a.baseWage),
        bonusAmount: Number(a.bonusAmount),
        allowanceAmount: Number(a.allowanceAmount),
        totalPayable: Number(a.totalPayable),
        paidAmount: Number(a.paidAmount),
        dueAmount: Math.max(0, Number(a.totalPayable) - Number(a.paidAmount)),
        event: {
          id: ev.id,
          eventNo: ev.eventNo,
          title: ev.title,
          eventDate: ev.eventDate,
          venue: ev.venue,
          status: ev.status,
        },
      });
    }

    for (const ex of ev.expenses) {
      allExpenses.push({
        ...ex,
        amount: Number(ex.amount),
        paidAmount: Number(ex.paidAmount),
        event: {
          id: ev.id,
          eventNo: ev.eventNo,
          title: ev.title,
          eventDate: ev.eventDate,
        },
      });
    }

    return {
      id: ev.id,
      eventNo: ev.eventNo,
      title: ev.title,
      status: ev.status,
      bookingMode: ev.bookingMode,
      eventDate: ev.eventDate,
      eventTime: ev.eventTime,
      venue: ev.venue,
      guestCount: ev.guestCount,
      eventType: ev.eventType,
      eventPackage: ev.eventPackage,
      user: ev.user,
      staffAssignments: ev.staffAssignments,
      expenses: ev.expenses,
      financials: {
        clientRevenue,
        staffBaseWages,
        staffBenefits,
        staffCost,
        staffPaid,
        staffDue,
        operationalExpense,
        totalCost,
        netProfit,
        profitMarginPct,
      },
    };
  });

  const totalStaffCost = totalStaffWages + totalStaffBenefits;
  const totalCost = totalStaffCost + totalOperationalExpenses;
  const netProfit = grossRevenue - totalCost;
  const overallMarginPct =
    grossRevenue > 0 ? Math.round((netProfit / grossRevenue) * 1000) / 10 : 0;

  return {
    summary: {
      totalEvents: events.length,
      grossRevenue,
      totalStaffWages,
      totalStaffBenefits,
      totalStaffCost,
      totalStaffPaid,
      totalStaffDue,
      totalOperationalExpenses,
      totalCost,
      netProfit,
      overallMarginPct,
    },
    events: eventLedgers,
    allAssignments,
    allExpenses,
  };
};

export const OperationsService = {
  getScheduleOverview,
  upsertDateBlock,
  deleteDateBlock,
  getAllStaff,
  createStaff,
  updateStaff,
  deleteStaff,
  assignStaffToEvent,
  syncEventCrewTags,
  updateStaffAssignment,
  deleteStaffAssignment,
  createEventExpense,
  updateEventExpense,
  deleteEventExpense,
  getAccountingReport,
};
