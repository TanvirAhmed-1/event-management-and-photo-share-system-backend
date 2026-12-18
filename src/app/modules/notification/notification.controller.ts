import { Request, Response } from "express";
import httpStatus from "http-status";
import catchAsync from "../../utils/catchAsync";
import { AuthenticatedRequest } from "../../middlewares/auth";
import { NotificationService } from "./notification.service";

const getMyNotifications = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user!.id;
  const limit = Number(req.query.limit) || 30;
  const data = await NotificationService.getMyNotifications(userId, limit);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Notifications retrieved successfully",
    data,
  });
});

const markRead = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user!.id;
  const data = await NotificationService.markRead(userId, String(req.params.id));

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Notification marked as read",
    data,
  });
});

const markAllRead = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user!.id;
  await NotificationService.markAllRead(userId);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "All notifications marked as read",
    data: null,
  });
});

export const NotificationController = {
  getMyNotifications,
  markRead,
  markAllRead,
};
