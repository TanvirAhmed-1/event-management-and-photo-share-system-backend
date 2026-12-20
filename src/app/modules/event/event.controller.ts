import { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync";
import { EventService } from "./event.service";
import httpStatus from "http-status";
import { AuthenticatedRequest } from "../../middlewares/auth";

const createEvent = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const result = await EventService.createEvent(userId, req.body);

  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Event created successfully!",
    data: result,
  });
});

const getAllEvents = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  const userRole = (req as AuthenticatedRequest).user?.role;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const isAdmin = userRole === "SUPER_ADMIN" || userRole === "ADMIN";
  const result = await EventService.getAllEvents(userId, isAdmin);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Events retrieved successfully!",
    data: result,
  });
});

const getEventById = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  const userRole = (req as AuthenticatedRequest).user?.role;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const isAdmin = userRole === "SUPER_ADMIN" || userRole === "ADMIN";
  const result = await EventService.getEventById(userId, req.params.id, isAdmin);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Event details retrieved successfully!",
    data: result,
  });
});

const updateEventDetails = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  const userRole = (req as AuthenticatedRequest).user?.role;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const isAdmin = userRole === "SUPER_ADMIN" || userRole === "ADMIN";
  const result = await EventService.updateEventDetails(userId, req.params.id, req.body, isAdmin);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Event details updated successfully!",
    data: result,
  });
});

const selectServices = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const result = await EventService.selectServices(userId, req.params.id, req.body);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Services selected for event successfully!",
    data: result,
  });
});

const selectFood = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const result = await EventService.selectFood(userId, req.params.id, req.body);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Food menu selected for event successfully!",
    data: result,
  });
});

const previewEventBudget = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const result = await EventService.previewEventBudget(userId, req.params.id);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Event budget preview calculated successfully!",
    data: result,
  });
});

const confirmEvent = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const result = await EventService.confirmEvent(userId, req.params.id, req.body);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Event confirmed successfully! Budget and selections are locked.",
    data: result,
  });
});

const updateGuestCount = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  const userRole = (req as AuthenticatedRequest).user?.role;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const isAdmin = userRole === "SUPER_ADMIN" || userRole === "ADMIN";
  const result = await EventService.updateGuestCount(
    userId,
    req.params.id,
    req.body.guestCount,
    isAdmin
  );

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Guest count and per-person food quantities updated successfully!",
    data: result,
  });
});

const deleteEvent = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  const userRole = (req as AuthenticatedRequest).user?.role;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const isAdmin = userRole === "SUPER_ADMIN" || userRole === "ADMIN";
  const result = await EventService.deleteEvent(userId, req.params.id, isAdmin);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Event deleted successfully!",
    data: result,
  });
});

const toggleEventActiveAdmin = catchAsync(async (req: Request, res: Response) => {
  const userRole = (req as AuthenticatedRequest).user?.role;
  if (userRole !== "SUPER_ADMIN" && userRole !== "ADMIN") {
    throw new Error("Forbidden Access! Admin privileges required.");
  }

  const { id } = req.params;
  const result = await EventService.toggleEventActiveAdmin(id);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: `Event activation status updated successfully! Current status: ${result.isActive ? "Active" : "Inactive"}`,
    data: result,
  });
});

const getDateAvailabilitySummary = catchAsync(async (_req: Request, res: Response) => {
  const data = await EventService.getDateAvailabilitySummary();
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Date availability summary retrieved successfully!",
    data,
  });
});

const updateEventStatusAdmin = catchAsync(async (req: Request, res: Response) => {
  const userRole = (req as AuthenticatedRequest).user?.role;
  if (userRole !== "SUPER_ADMIN" && userRole !== "ADMIN") {
    throw new Error("Forbidden Access! Admin privileges required.");
  }

  const { id } = req.params;
  const { status, allowMultipleOverride } = req.body;
  const result = await EventService.updateEventStatusAdmin(
    id,
    status,
    Boolean(allowMultipleOverride)
  );

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: `Event status updated to ${status}!`,
    data: result,
  });
});

const customCreateEvent = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const result = await EventService.customCreateEvent(userId, req.body);

  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Custom event booked and confirmed successfully!",
    data: result,
  });
});

const cancelEvent = catchAsync(async (req: Request, res: Response) => {
  const user = (req as AuthenticatedRequest).user;
  if (!user?.id) {
    throw new Error("Unauthorized Access");
  }

  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  const result = await EventService.cancelEvent(
    user.id,
    req.params.id,
    req.body.reason,
    isAdmin
  );

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: result.refundEligible
      ? "Event cancelled and date stock released. Admin has been notified for refund processing."
      : "Event cancelled and reserved service stock released immediately!",
    data: result,
  });
});

const getPublicGalleries = catchAsync(async (_req: Request, res: Response) => {
  const data = await EventService.getPublicGalleries();
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Public event galleries retrieved successfully!",
    data,
  });
});

const updateGalleryPin = catchAsync(async (req: Request, res: Response) => {
  const user = (req as AuthenticatedRequest).user!;
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  const data = await EventService.updateGalleryPin(
    user.id,
    req.params.id,
    req.body.pin ?? null,
    isAdmin
  );
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: data.galleryPin ? "Gallery PIN enabled!" : "Gallery PIN removed!",
    data,
  });
});

export const EventController = {
  createEvent,
  getAllEvents,
  getEventById,
  updateEventDetails,
  selectServices,
  selectFood,
  previewEventBudget,
  confirmEvent,
  updateGuestCount,
  deleteEvent,
  cancelEvent,
  toggleEventActiveAdmin,
  getDateAvailabilitySummary,
  updateEventStatusAdmin,
  customCreateEvent,
  getPublicGalleries,
  updateGalleryPin,
};
