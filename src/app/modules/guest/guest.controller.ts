import { Request, Response } from "express";
import httpStatus from "http-status";
import catchAsync from "../../utils/catchAsync";
import { AuthenticatedRequest } from "../../middlewares/auth";
import { GuestService } from "./guest.service";

function isAdminUser(req: Request): boolean {
  const role = (req as AuthenticatedRequest).user?.role;
  return role === "ADMIN" || role === "SUPER_ADMIN";
}

const getEventGuests = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user!.id;
  const data = await GuestService.getEventGuests(
    userId,
    req.params.eventId,
    {
      search: req.query.search as string | undefined,
      rsvpStatus: req.query.rsvpStatus as string | undefined,
      group: req.query.group as string | undefined,
      checkedIn: req.query.checkedIn as string | undefined,
    },
    isAdminUser(req)
  );

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Event guest list retrieved successfully!",
    data,
  });
});

const createGuest = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user!.id;
  const data = await GuestService.createGuest(
    userId,
    req.params.eventId,
    req.body,
    isAdminUser(req)
  );

  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Guest added to event successfully!",
    data,
  });
});

const bulkImportGuests = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user!.id;
  const data = await GuestService.bulkImportGuests(
    userId,
    req.params.eventId,
    req.body.guests,
    isAdminUser(req)
  );

  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: `Imported ${data.createdCount} guest(s)${
      data.skippedCount ? ` (${data.skippedCount} duplicate(s) skipped)` : ""
    }!`,
    data,
  });
});

const updateGuest = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user!.id;
  const data = await GuestService.updateGuest(
    userId,
    req.params.guestId,
    req.body,
    isAdminUser(req)
  );

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Guest updated successfully!",
    data,
  });
});

const deleteGuest = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user!.id;
  const data = await GuestService.deleteGuest(
    userId,
    req.params.guestId,
    isAdminUser(req)
  );

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Guest removed from event.",
    data,
  });
});

const checkInGuest = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user!.id;
  const data = await GuestService.checkInGuest(
    userId,
    req.params.eventId,
    req.body,
    isAdminUser(req)
  );

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: req.body.undo
      ? `${data.name} check-in reversed.`
      : `${data.name} checked in (${data.checkedInCount} guest${
          data.checkedInCount > 1 ? "s" : ""
        })!`,
    data,
  });
});

const syncGuestCount = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user!.id;
  const data = await GuestService.syncGuestCountFromRsvps(
    userId,
    req.params.eventId,
    req.body.mode,
    isAdminUser(req)
  );

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: `Event catering & budget guest count synced to ${data.syncedGuestCount}!`,
    data,
  });
});

const updateEventGuestSettings = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user!.id;
  const data = await GuestService.updateEventGuestSettings(
    userId,
    req.params.eventId,
    req.body,
    isAdminUser(req)
  );

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Event guest & gallery privacy settings updated!",
    data,
  });
});

const getPublicEventInfo = catchAsync(async (req: Request, res: Response) => {
  const data = await GuestService.getPublicEventInfo(req.params.eventId, {
    token: req.query.token as string | undefined,
    passCode: req.query.passCode as string | undefined,
  });

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Public event details retrieved successfully!",
    data,
  });
});

const submitPublicRsvp = catchAsync(async (req: Request, res: Response) => {
  const data = await GuestService.submitPublicRsvp(req.params.eventId, req.body);

  res.status(data.isNew ? httpStatus.CREATED : httpStatus.OK).json({
    success: true,
    statusCode: data.isNew ? httpStatus.CREATED : httpStatus.OK,
    message:
      req.body.rsvpStatus === "CONFIRMED"
        ? "RSVP confirmed! Your digital entry pass is ready."
        : req.body.rsvpStatus === "MAYBE"
        ? "RSVP saved as Maybe. You can update it anytime."
        : "Thanks for letting the host know!",
    data,
  });
});

export const GuestController = {
  getEventGuests,
  createGuest,
  bulkImportGuests,
  updateGuest,
  deleteGuest,
  checkInGuest,
  syncGuestCount,
  updateEventGuestSettings,
  getPublicEventInfo,
  submitPublicRsvp,
};
