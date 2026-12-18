import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../app";
import { computeEventMilestoneSchedule } from "../app/modules/payment/payment.constants";
import { USER_ROLES, ADMIN_ROLES, ALL_AUTHENTICATED_ROLES } from "../app/constants/roles";

describe("Eventora Core RBAC, Milestones & Public API Health", () => {
  it("GET /health returns 200 OK", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe("ok");
  });

  it("blocks unauthenticated access to protected Admin & User APIs", async () => {
    const adminRes = await request(app).get("/api/users/admin/users");
    expect(adminRes.status).toBe(401);

    const createAdminRes = await request(app).post("/api/users/admin/create").send({});
    expect(createAdminRes.status).toBe(401);

    const notifRes = await request(app).get("/api/notifications");
    expect(notifRes.status).toBe(401);

    const toggleEventRes = await request(app).patch("/api/events/admin/events/fake-id/toggle-active");
    expect(toggleEventRes.status).toBe(401);
  });

  it("defines strict role groups for RBAC enforcement", () => {
    expect(ADMIN_ROLES).toEqual([USER_ROLES.SUPER_ADMIN, USER_ROLES.ADMIN]);
    expect(ALL_AUTHENTICATED_ROLES).toContain(USER_ROLES.USER);
    expect(ADMIN_ROLES).not.toContain(USER_ROLES.USER);
  });

  it("computes 30% / 50% / 20% milestone payment schedule accurately", () => {
    const schedule = computeEventMilestoneSchedule(100000, 0, new Date("2026-12-25"));
    expect(schedule.grandTotal).toBe(100000);
    expect(schedule.paid).toBe(0);
    expect(schedule.dueAmount).toBe(100000);

    const advance = schedule.milestones.find((m) => m.key === "ADVANCE");
    const preEvent = schedule.milestones.find((m) => m.key === "PRE_EVENT");
    const finalStage = schedule.milestones.find((m) => m.key === "FINAL_SETTLEMENT");

    expect(advance?.amount).toBe(30000);
    expect(preEvent?.amount).toBe(50000);
    expect(finalStage?.amount).toBe(20000);
    expect(schedule.isAdvancePaid).toBe(false);
  });

  it("unlocks advance status once 30% Booking Advance is paid", () => {
    const schedule = computeEventMilestoneSchedule(100000, 30000, new Date("2026-12-25"));
    expect(schedule.isAdvancePaid).toBe(true);
    expect(schedule.paidPercent).toBe(30);
    expect(schedule.dueAmount).toBe(70000);
    expect(schedule.nextDueMilestone).toBe("PRE_EVENT");
  });
});
