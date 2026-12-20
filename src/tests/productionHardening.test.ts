import { describe, it, expect, afterEach, vi } from "vitest";
import { Prisma } from "@prisma/client";
import type { Request, Response, NextFunction } from "express";
import globalErrorHandler from "../app/middlewares/globalErrorHandler";
import { isBkashSimulatorAllowed } from "../app/modules/payment/bkash.gateway";
import config from "../app/config";

function createMockRes() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe("P0 Production Security & Reliability Hardening", () => {
  const originalEnv = process.env.NODE_ENV;
  const originalAllowSim = process.env.ALLOW_BKASH_SIMULATOR;

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    if (originalAllowSim === undefined) {
      delete process.env.ALLOW_BKASH_SIMULATOR;
    } else {
      process.env.ALLOW_BKASH_SIMULATOR = originalAllowSim;
    }
    vi.restoreAllMocks();
  });

  it("maps Prisma P2002, P2025, and P2003 errors cleanly without leaking 500s", () => {
    const req = {} as Request;
    const next = vi.fn() as unknown as NextFunction;

    const p2002 = new Prisma.PrismaClientKnownRequestError("Unique failed", {
      code: "P2002",
      clientVersion: "5.20.0",
      meta: { target: ["email"] },
    });
    const res1 = createMockRes();
    globalErrorHandler(p2002, req, res1 as unknown as Response, next);
    expect(res1.statusCode).toBe(409);
    expect((res1.body as { message: string }).message).toContain("email");

    const p2025 = new Prisma.PrismaClientKnownRequestError("Not found", {
      code: "P2025",
      clientVersion: "5.20.0",
    });
    const res2 = createMockRes();
    globalErrorHandler(p2025, req, res2 as unknown as Response, next);
    expect(res2.statusCode).toBe(404);

    const p2003 = new Prisma.PrismaClientKnownRequestError("FK failed", {
      code: "P2003",
      clientVersion: "5.20.0",
    });
    const res3 = createMockRes();
    globalErrorHandler(p2003, req, res3 as unknown as Response, next);
    expect(res3.statusCode).toBe(400);
  });

  it("masks unhandled 500 errors and hides stack traces in production", () => {
    process.env.NODE_ENV = "production";
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = createMockRes();
    globalErrorHandler(
      new Error("SELECT * FROM users leaked SQL"),
      {} as Request,
      res as unknown as Response,
      vi.fn() as unknown as NextFunction
    );

    expect(res.statusCode).toBe(500);
    const body = res.body as { message: string; stack?: string; errorDetails?: unknown };
    expect(body.message).toBe("Internal server error. Please try again later.");
    expect(body.stack).toBeUndefined();
    expect(body.errorDetails).toBeUndefined();
  });

  it("guards bKash sandbox simulator in production unless explicitly allowed", () => {
    process.env.NODE_ENV = "development";
    delete process.env.ALLOW_BKASH_SIMULATOR;
    expect(isBkashSimulatorAllowed()).toBe(true);

    process.env.NODE_ENV = "production";
    delete process.env.ALLOW_BKASH_SIMULATOR;
    expect(isBkashSimulatorAllowed()).toBe(false);

    process.env.ALLOW_BKASH_SIMULATOR = "true";
    expect(isBkashSimulatorAllowed()).toBe(true);
  });

  it("disables unsafe AI demo random-photo fallback by default", () => {
    expect(config.allow_ai_demo_fallback).toBe(false);
  });
});
