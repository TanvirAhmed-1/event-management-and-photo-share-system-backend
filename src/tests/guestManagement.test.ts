import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../app";
import {
  generateInviteToken,
  generatePassCode,
  parsePassCodeInput,
  computeGuestSummary,
} from "../app/modules/guest/guest.service";

describe("Event Guest Management, RSVP & Gate Check-In", () => {
  it("generates unique invite tokens and unambiguous pass codes", () => {
    const tokenA = generateInviteToken();
    const tokenB = generateInviteToken();
    expect(tokenA).not.toBe(tokenB);
    expect(tokenA.length).toBeGreaterThanOrEqual(20);

    const code = generatePassCode();
    expect(code).toMatch(/^EV-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  });

  it("extracts passCode from raw code or QR payload", () => {
    expect(parsePassCodeInput("ev-ab12cd")).toBe("EV-AB12CD");
    expect(parsePassCodeInput("EVENTORA-PASS:evt-uuid-123:ev-k9m4p2")).toBe(
      "EV-K9M4P2"
    );
  });

  it("computes headcount, VIPs, check-ins, delta, meal & group breakdowns accurately", () => {
    const summary = computeGuestSummary(
      [
        {
          group: "BRIDE_SIDE",
          isVip: true,
          partySize: 4,
          rsvpStatus: "CONFIRMED",
          mealPreference: "Kacchi Mutton",
          checkedInAt: new Date(),
          checkedInCount: 3,
        },
        {
          group: "GROOM_SIDE",
          isVip: false,
          partySize: 2,
          rsvpStatus: "CONFIRMED",
          mealPreference: "Chicken Roast",
        },
        {
          group: "FRIENDS",
          isVip: false,
          partySize: 3,
          rsvpStatus: "MAYBE",
          mealPreference: "Kacchi Mutton",
        },
        {
          group: "CORPORATE",
          isVip: false,
          partySize: 2,
          rsvpStatus: "INVITED",
        },
        {
          group: "OTHER",
          isVip: false,
          partySize: 1,
          rsvpStatus: "DECLINED",
        },
      ],
      10
    );

    expect(summary.totalRecords).toBe(5);
    expect(summary.totalInvitedHeadcount).toBe(12);
    expect(summary.confirmedRecords).toBe(2);
    expect(summary.confirmedHeadcount).toBe(6);
    expect(summary.maybeHeadcount).toBe(3);
    expect(summary.pendingHeadcount).toBe(2);
    expect(summary.declinedHeadcount).toBe(1);
    expect(summary.vipRecords).toBe(1);
    expect(summary.vipHeadcount).toBe(4);
    expect(summary.checkedInRecords).toBe(1);
    expect(summary.checkedInHeadcount).toBe(3);
    expect(summary.bookedGuestCount).toBe(10);
    expect(summary.headcountDelta).toBe(-4);
    expect(summary.mealBreakdown["Kacchi Mutton"]).toBe(7);
    expect(summary.mealBreakdown["Chicken Roast"]).toBe(2);
    expect(summary.groupBreakdown["BRIDE_SIDE"].confirmedHeadcount).toBe(4);
  });

  it("blocks unauthenticated access to host/admin guest endpoints", async () => {
    const listRes = await request(app).get("/api/guests/event/fake-id");
    expect(listRes.status).toBe(401);

    const checkInRes = await request(app)
      .post("/api/guests/event/fake-id/check-in")
      .send({ passCode: "EV-ABCDEF" });
    expect(checkInRes.status).toBe(401);

    const importRes = await request(app)
      .post("/api/guests/event/fake-id/bulk-import")
      .send({ guests: [{ name: "Test Guest" }] });
    expect(importRes.status).toBe(401);

    const syncRes = await request(app)
      .post("/api/guests/event/fake-id/sync-guest-count")
      .send({ mode: "CONFIRMED" });
    expect(syncRes.status).toBe(401);
  });

  it("validates public RSVP payload and rejects unknown events", async () => {
    const badRes = await request(app)
      .post("/api/guests/public/event/non-existent-id/rsvp")
      .send({ name: "", phone: "1", rsvpStatus: "INVALID" });
    expect(badRes.status).toBe(400);

    const notFoundRes = await request(app)
      .post("/api/guests/public/event/non-existent-event-xyz/rsvp")
      .send({
        name: "Rahim Uddin",
        phone: "01711223344",
        rsvpStatus: "CONFIRMED",
        partySize: 2,
      });
    expect(notFoundRes.status).toBe(404);
  });
});
