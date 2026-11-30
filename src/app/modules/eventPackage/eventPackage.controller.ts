import { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync";
import httpStatus from "http-status";
import { EventPackageService } from "./eventPackage.service";

const getAllEventPackages = catchAsync(async (req: Request, res: Response) => {
  const { eventTypeId, eventTypeSlug, includeInactive, isFeatured } = req.query;
  const result = await EventPackageService.getAllEventPackages({
    eventTypeId: eventTypeId as string | undefined,
    eventTypeSlug: eventTypeSlug as string | undefined,
    includeInactive: includeInactive === "true",
    isFeatured:
      isFeatured === "true" ? true : isFeatured === "false" ? false : undefined,
  });

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Event packages retrieved successfully!",
    data: result,
  });
});

const getEventPackageById = catchAsync(async (req: Request, res: Response) => {
  const result = await EventPackageService.getEventPackageById(req.params.id);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Event package retrieved successfully!",
    data: result,
  });
});

const createEventPackage = catchAsync(async (req: Request, res: Response) => {
  const result = await EventPackageService.createEventPackage(req.body);

  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Event package created successfully!",
    data: result,
  });
});

const updateEventPackage = catchAsync(async (req: Request, res: Response) => {
  const result = await EventPackageService.updateEventPackage(req.params.id, req.body);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Event package updated successfully!",
    data: result,
  });
});

const toggleActiveEventPackage = catchAsync(async (req: Request, res: Response) => {
  const result = await EventPackageService.toggleActiveEventPackage(req.params.id);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Event package status updated!",
    data: result,
  });
});

const deleteEventPackage = catchAsync(async (req: Request, res: Response) => {
  const result = await EventPackageService.deleteEventPackage(req.params.id);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: result.message,
    data: null,
  });
});

export const EventPackageController = {
  getAllEventPackages,
  getEventPackageById,
  createEventPackage,
  updateEventPackage,
  toggleActiveEventPackage,
  deleteEventPackage,
};
