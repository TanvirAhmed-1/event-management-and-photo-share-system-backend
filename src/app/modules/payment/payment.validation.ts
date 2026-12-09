import { z } from "zod";

const milestoneEnum = z.enum([
  "ADVANCE",
  "PRE_EVENT",
  "FINAL_SETTLEMENT",
  "FULL_PAYMENT",
  "CUSTOM",
]);

const methodEnum = z.enum([
  "BKASH",
  "SSLCOMMERZ",
  "NAGAD",
  "CARD",
  "BANK_TRANSFER",
  "CASH",
]);

const initiateBkashSchema = z.object({
  eventId: z.string().min(1, "Event ID is required."),
  milestone: milestoneEnum.default("ADVANCE"),
  idempotencyKey: z.string().min(4).max(120).optional(),
});

const executeSandboxSimulatorSchema = z.object({
  paymentId: z.string().min(1, "Payment ID is required."),
  bkashPaymentId: z.string().optional(),
  walletNumber: z.string().optional(),
  otp: z.string().optional(),
  pin: z.string().optional(),
  action: z.enum(["CONFIRM", "CANCEL", "FAIL"]).default("CONFIRM"),
});

const recordManualPaymentSchema = z.object({
  eventId: z.string().min(1, "Event ID is required."),
  milestone: milestoneEnum.default("ADVANCE"),
  method: methodEnum.default("CASH"),
  amount: z.coerce.number().positive().optional(),
  referenceNo: z.string().max(120).optional(),
  payerAccount: z.string().max(80).optional(),
  notes: z.string().max(500).optional(),
});

const refundPaymentSchema = z.object({
  reason: z.string().min(3, "Refund reason is required.").max(500),
  amount: z.coerce.number().positive().optional(),
});

export const PaymentValidation = {
  initiateBkashSchema,
  executeSandboxSimulatorSchema,
  recordManualPaymentSchema,
  refundPaymentSchema,
};
