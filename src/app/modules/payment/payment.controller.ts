import { Request, Response } from "express";
import httpStatus from "http-status";
import { AuthenticatedRequest } from "../../middlewares/auth";
import catchAsync from "../../utils/catchAsync";
import { PaymentService } from "./payment.service";

const isAdminRole = (role?: string) =>
  role === "ADMIN" || role === "SUPER_ADMIN";

const getEventPaymentSummary = catchAsync(async (req: Request, res: Response) => {
  const user = (req as AuthenticatedRequest).user!;
  const result = await PaymentService.getEventPaymentSummary(
    req.params.eventId,
    user.id,
    isAdminRole(user.role)
  );

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Event payment summary retrieved successfully!",
    data: result,
  });
});

const initiateBkashPayment = catchAsync(async (req: Request, res: Response) => {
  const user = (req as AuthenticatedRequest).user!;
  const result = await PaymentService.initiateBkashPayment(user.id, req.body);

  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: "bKash sandbox checkout initiated!",
    data: result,
  });
});

const executeSandboxSimulator = catchAsync(async (req: Request, res: Response) => {
  const user = (req as AuthenticatedRequest).user!;
  const result = await PaymentService.executeSandboxSimulator(user.id, req.body);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message:
      result.status === "SUCCESSFUL"
        ? "bKash payment completed & invoice generated!"
        : `Payment marked as ${result.status.toLowerCase()}.`,
    data: result,
  });
});

const handleBkashCallback = catchAsync(async (req: Request, res: Response) => {
  const redirectUrl = await PaymentService.handleLiveBkashCallback({
    paymentID: req.query.paymentID as string | undefined,
    status: req.query.status as string | undefined,
  });

  res.redirect(redirectUrl);
});

const getPaymentReceipt = catchAsync(async (req: Request, res: Response) => {
  const user = (req as AuthenticatedRequest).user!;
  const result = await PaymentService.getPaymentReceipt(
    req.params.paymentId,
    user.id,
    isAdminRole(user.role)
  );

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Payment invoice retrieved successfully!",
    data: result,
  });
});

const getAllPaymentsAdmin = catchAsync(async (_req: Request, res: Response) => {
  const result = await PaymentService.getAllPaymentsAdmin();

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "All platform payments retrieved successfully!",
    data: result,
  });
});

const getAdminEventPaymentOverview = catchAsync(async (_req: Request, res: Response) => {
  const result = await PaymentService.getAdminEventPaymentOverview();

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Admin event bookings & payment schedule retrieved successfully!",
    data: result,
  });
});

const recordManualPaymentAdmin = catchAsync(async (req: Request, res: Response) => {
  const admin = (req as AuthenticatedRequest).user!;
  const result = await PaymentService.recordManualPaymentAdmin(admin.id, req.body);

  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Manual payment recorded & event accounting updated!",
    data: result,
  });
});

const refundPaymentAdmin = catchAsync(async (req: Request, res: Response) => {
  const admin = (req as AuthenticatedRequest).user!;
  const result = await PaymentService.refundPaymentAdmin(
    admin.id,
    req.params.paymentId,
    req.body
  );

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Payment refunded successfully!",
    data: result,
  });
});

export const PaymentController = {
  getEventPaymentSummary,
  initiateBkashPayment,
  executeSandboxSimulator,
  handleBkashCallback,
  getPaymentReceipt,
  getAllPaymentsAdmin,
  getAdminEventPaymentOverview,
  recordManualPaymentAdmin,
  refundPaymentAdmin,
};
