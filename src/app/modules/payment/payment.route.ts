import { Router } from "express";
import auth from "../../middlewares/auth";
import validateData from "../../middlewares/validateData";
import { PaymentController } from "./payment.controller";
import { PaymentValidation } from "./payment.validation";

const router = Router();

// Live bKash tokenized checkout callback URL (public gateway redirect)
router.get("/bkash/callback", PaymentController.handleBkashCallback);

// Admin Payment Management
router.get(
  "/admin/all",
  auth("ADMIN", "SUPER_ADMIN"),
  PaymentController.getAllPaymentsAdmin
);

router.get(
  "/admin/events-overview",
  auth("ADMIN", "SUPER_ADMIN"),
  PaymentController.getAdminEventPaymentOverview
);

router.post(
  "/admin/manual",
  auth("ADMIN", "SUPER_ADMIN"),
  validateData(PaymentValidation.recordManualPaymentSchema),
  PaymentController.recordManualPaymentAdmin
);

router.post(
  "/admin/:paymentId/refund",
  auth("ADMIN", "SUPER_ADMIN"),
  validateData(PaymentValidation.refundPaymentSchema),
  PaymentController.refundPaymentAdmin
);

// Customer & Admin Event Milestone Payments
router.get(
  "/event/:eventId/summary",
  auth("USER", "ADMIN", "SUPER_ADMIN"),
  PaymentController.getEventPaymentSummary
);

router.post(
  "/bkash/create",
  auth("USER", "ADMIN", "SUPER_ADMIN"),
  validateData(PaymentValidation.initiateBkashSchema),
  PaymentController.initiateBkashPayment
);

router.post(
  "/bkash/sandbox/execute",
  auth("USER", "ADMIN", "SUPER_ADMIN"),
  validateData(PaymentValidation.executeSandboxSimulatorSchema),
  PaymentController.executeSandboxSimulator
);

router.get(
  "/:paymentId/receipt",
  auth("USER", "ADMIN", "SUPER_ADMIN"),
  PaymentController.getPaymentReceipt
);

export const PaymentRoutes = router;
