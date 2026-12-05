import prisma from "./prisma";
import { toDecimal } from "./money";

/**
 * Seeds realistic Crew Roster, Event Worker Assignments (positions, wages, bonuses & allowances),
 * Operational Expenses, and sample Date Blocks so Admin Schedule & Event P&L Accounting work immediately.
 */
export async function seedOperationsDemo() {
  console.log("🌱 [Seed] Checking and seeding Operations Crew, Payroll, Expenses & Date Blocks...");

  const staffSeed = [
    {
      name: "Rakibul Hasan",
      phone: "01711223344",
      email: "rakibul.media@eventora.com.bd",
      roleTitle: "Lead Bridal Photographer",
      department: "Media",
      employmentType: "FULL_TIME",
      defaultDailyRate: 6500,
      payoutAccount: "bKash: 01711223344",
    },
    {
      name: "Sadia Afrin Mim",
      phone: "01819334455",
      email: "sadia.glam@eventora.com.bd",
      roleTitle: "Senior Bridal Makeup Artist",
      department: "Hospitality",
      employmentType: "FREELANCE",
      defaultDailyRate: 8000,
      payoutAccount: "Nagad: 01819334455",
    },
    {
      name: "Kamrul Islam",
      phone: "01912445566",
      email: "kamrul.decor@eventora.com.bd",
      roleTitle: "Stage & Floral Decor Supervisor",
      department: "Decoration",
      employmentType: "FULL_TIME",
      defaultDailyRate: 4500,
      payoutAccount: "DBBL: 105-120-88412",
    },
    {
      name: "Chef Abdul Mannan",
      phone: "01715667788",
      email: "mannan.kitchen@eventora.com.bd",
      roleTitle: "Master Kacchi & Catering Chef",
      department: "Catering",
      employmentType: "CONTRACT",
      defaultDailyRate: 7500,
      payoutAccount: "bKash: 01715667788",
    },
    {
      name: "Tariqul Aziz",
      phone: "01678889900",
      email: "tariq.av@eventora.com.bd",
      roleTitle: "DMX Lighting & Sound Engineer",
      department: "Lighting & AV",
      employmentType: "FULL_TIME",
      defaultDailyRate: 5000,
      payoutAccount: "bKash: 01678889900",
    },
    {
      name: "Farhan Chowdhury",
      phone: "01733445566",
      email: "farhan.drone@eventora.com.bd",
      roleTitle: "4K Gimbal & Drone Cinematographer",
      department: "Media",
      employmentType: "FREELANCE",
      defaultDailyRate: 7000,
      payoutAccount: "Bank: City Bank 2201948",
    },
    {
      name: "Nusrat Jahan",
      phone: "01855667788",
      email: "nusrat.ops@eventora.com.bd",
      roleTitle: "Event Floor & VIP Host Captain",
      department: "Operations",
      employmentType: "FULL_TIME",
      defaultDailyRate: 4000,
      payoutAccount: "bKash: 01855667788",
    },
    {
      name: "Mehedi Hasan Shuvo",
      phone: "01944556677",
      email: "shuvo.dj@eventora.com.bd",
      roleTitle: "Pro Event DJ & Cold Pyro Tech",
      department: "Lighting & AV",
      employmentType: "FREELANCE",
      defaultDailyRate: 5500,
      payoutAccount: "Nagad: 01944556677",
    },
    {
      name: "Sohel Rana",
      phone: "01788990011",
      email: "sohel.decor@eventora.com.bd",
      roleTitle: "Floral Trusses & Chandelier Rigger",
      department: "Decoration",
      employmentType: "CONTRACT",
      defaultDailyRate: 3000,
      payoutAccount: "Cash / bKash: 01788990011",
    },
    {
      name: "Habibullah Sarkar",
      phone: "01552334455",
      email: "habib.hospitality@eventora.com.bd",
      roleTitle: "Head Waitstaff & Banquet Lead",
      department: "Hospitality",
      employmentType: "CONTRACT",
      defaultDailyRate: 3200,
      payoutAccount: "bKash: 01552334455",
    },
  ];

  const staffMap = new Map<string, string>();
  for (const s of staffSeed) {
    const upserted = await prisma.staffMember.upsert({
      where: { phone: s.phone },
      update: {
        name: s.name,
        email: s.email,
        roleTitle: s.roleTitle,
        department: s.department,
        employmentType: s.employmentType,
        defaultDailyRate: toDecimal(s.defaultDailyRate),
        payoutAccount: s.payoutAccount,
      },
      create: {
        name: s.name,
        phone: s.phone,
        email: s.email,
        roleTitle: s.roleTitle,
        department: s.department,
        employmentType: s.employmentType,
        defaultDailyRate: toDecimal(s.defaultDailyRate),
        payoutAccount: s.payoutAccount,
        isActive: true,
      },
    });
    staffMap.set(s.phone, upserted.id);
  }

  // Seed realistic Date Blocks (VIP Hold + Maintenance Hold)
  const sampleBlocks = [
    {
      date: new Date("2026-12-25"),
      status: "VIP_RESERVED",
      maxEventsOverride: 2,
      reason: "Christmas & Winter Wedding Peak VIP Slot Hold",
    },
    {
      date: new Date("2027-01-01"),
      status: "HOLIDAY",
      maxEventsOverride: 0,
      reason: "New Year Equipment Calibration & Staff Holiday",
    },
  ];
  for (const blk of sampleBlocks) {
    await prisma.eventDateBlock.upsert({
      where: { date: blk.date },
      update: { status: blk.status, maxEventsOverride: blk.maxEventsOverride, reason: blk.reason },
      create: blk,
    });
  }

  // Seed realistic Crew Assignments & Operational Expenses across existing events if none exist yet
  const events = await prisma.event.findMany({
    include: {
      eventPackage: true,
      budget: true,
      _count: { select: { staffAssignments: true, expenses: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const crewTemplates = [
    { phone: "01711223344", position: "Lead Bridal Photographer", shiftStart: "04:00 PM", shiftEnd: "11:30 PM", base: 6500, bonus: 1500, allowance: 800, status: "PAID", method: "BKASH" },
    { phone: "01912445566", position: "Stage & Floral Decor Supervisor", shiftStart: "10:00 AM", shiftEnd: "11:00 PM", base: 4500, bonus: 1000, allowance: 700, status: "PAID", method: "CASH" },
    { phone: "01715667788", position: "Master Kacchi & Catering Chef", shiftStart: "12:00 PM", shiftEnd: "11:00 PM", base: 7500, bonus: 2000, allowance: 1000, status: "PARTIAL", method: "BKASH" },
    { phone: "01678889900", position: "DMX Lighting & Sound Engineer", shiftStart: "03:00 PM", shiftEnd: "11:30 PM", base: 5000, bonus: 1000, allowance: 600, status: "UNPAID", method: "BKASH" },
    { phone: "01855667788", position: "Event Floor & VIP Host Captain", shiftStart: "04:30 PM", shiftEnd: "11:30 PM", base: 4000, bonus: 800, allowance: 500, status: "PAID", method: "NAGAD" },
  ];

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const estRev =
      Number(ev.budget?.grandTotal || 0) ||
      Number(ev.eventPackage?.basePrice || 0) ||
      85000;

    if (ev._count.staffAssignments === 0) {
      const slice = crewTemplates.slice(0, i % 2 === 0 ? 5 : 3);
      const rows = slice
        .map((tpl) => {
          const staffMemberId = staffMap.get(tpl.phone);
          if (!staffMemberId) return null;
          const total = tpl.base + tpl.bonus + tpl.allowance;
          const paid =
            tpl.status === "PAID"
              ? total
              : tpl.status === "PARTIAL"
              ? Math.round(total * 0.5)
              : 0;
          return {
            eventId: ev.id,
            staffMemberId,
            position: tpl.position,
            shiftStart: tpl.shiftStart,
            shiftEnd: tpl.shiftEnd,
            baseWage: toDecimal(tpl.base),
            bonusAmount: toDecimal(tpl.bonus),
            allowanceAmount: toDecimal(tpl.allowance),
            totalPayable: toDecimal(total),
            paidAmount: toDecimal(paid),
            paymentStatus: tpl.status,
            paymentMethod: tpl.method,
            paidAt: tpl.status === "PAID" ? new Date() : null,
            notes: "Assigned via Eventora Operations Schedule",
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);

      if (rows.length > 0) {
        await prisma.eventStaffAssignment.createMany({
          data: rows,
          skipDuplicates: true,
        });
      }
    }

    if (ev._count.expenses === 0) {
      // Calibrate realistic operational expenses (~38%-44% of revenue) so Net Profit is clearly positive (~35%-48%)
      const cateringRaw = Math.round(estRev * 0.24);
      const decorFlowers = Math.round(estRev * 0.11);
      const transportAndPower = Math.round(estRev * 0.05);

      await prisma.eventExpense.createMany({
        data: [
          {
            eventId: ev.id,
            category: "CATERING_RAW",
            title: "Basmati Rice, Fresh Mutton, Spices & Catering Kitchen Supply",
            vendorName: "Karwan Bazar Wholesale & Meat Mart",
            amount: toDecimal(cateringRaw),
            paidAmount: toDecimal(cateringRaw),
            paymentStatus: "PAID",
          },
          {
            eventId: ev.id,
            category: "DECORATION_PROPS",
            title: "Fresh Roses, Orchids, Stage Canopy & Floral Props",
            vendorName: "Shahbagh Royal Florists",
            amount: toDecimal(decorFlowers),
            paidAmount: toDecimal(decorFlowers),
            paymentStatus: "PAID",
          },
          {
            eventId: ev.id,
            category: "TRANSPORT",
            title: "Equipment Pickup Van, Staff Transport & Generator Fuel",
            vendorName: "Dhaka Event Logistics",
            amount: toDecimal(transportAndPower),
            paidAmount: toDecimal(transportAndPower),
            paymentStatus: "PAID",
          },
        ],
      });
    }
  }

  console.log("✅ [Seed] Operations Crew Roster, Payroll/Benefits & Event P&L seeded!");
}
