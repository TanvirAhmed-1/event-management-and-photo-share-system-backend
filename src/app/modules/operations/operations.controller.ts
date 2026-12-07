import { Request, Response } from "express";
import httpStatus from "http-status";
import catchAsync from "../../utils/catchAsync";
import { OperationsService } from "./operations.service";

const getScheduleOverview = catchAsync(async (_req: Request, res: Response) => {
  const result = await OperationsService.getScheduleOverview();
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Schedule & crew allocation overview retrieved successfully!",
    data: result,
  });
});

const upsertDateBlock = catchAsync(async (req: Request, res: Response) => {
  const result = await OperationsService.upsertDateBlock(req.body);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Date availability status updated!",
    data: result,
  });
});

const deleteDateBlock = catchAsync(async (req: Request, res: Response) => {
  const result = await OperationsService.deleteDateBlock(req.params.id);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: result.message,
    data: null,
  });
});

const getAllStaff = catchAsync(async (_req: Request, res: Response) => {
  const result = await OperationsService.getAllStaff();
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Staff roster retrieved successfully!",
    data: result,
  });
});

const createStaff = catchAsync(async (req: Request, res: Response) => {
  const result = await OperationsService.createStaff(req.body);
  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Crew member added successfully!",
    data: result,
  });
});

const updateStaff = catchAsync(async (req: Request, res: Response) => {
  const result = await OperationsService.updateStaff(req.params.id, req.body);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Crew member updated successfully!",
    data: result,
  });
});

const deleteStaff = catchAsync(async (req: Request, res: Response) => {
  const result = await OperationsService.deleteStaff(req.params.id);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: result.message,
    data: null,
  });
});

const assignStaffToEvent = catchAsync(async (req: Request, res: Response) => {
  const result = await OperationsService.assignStaffToEvent(req.body);
  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: result.dateConflictWarning
      ? `Crew assigned (Conflict Note: ${result.dateConflictWarning})`
      : "Worker assigned to event successfully!",
    data: result,
  });
});

const syncEventCrewTags = catchAsync(async (req: Request, res: Response) => {
  const result = await OperationsService.syncEventCrewTags(
    req.params.eventId,
    req.body
  );
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Event crew tags updated successfully!",
    data: result,
  });
});

const updateStaffAssignment = catchAsync(async (req: Request, res: Response) => {
  const result = await OperationsService.updateStaffAssignment(req.params.id, req.body);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Worker assignment & payment updated!",
    data: result,
  });
});

const deleteStaffAssignment = catchAsync(async (req: Request, res: Response) => {
  const result = await OperationsService.deleteStaffAssignment(req.params.id);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: result.message,
    data: null,
  });
});

const createEventExpense = catchAsync(async (req: Request, res: Response) => {
  const result = await OperationsService.createEventExpense(req.body);
  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Event expense recorded!",
    data: result,
  });
});

const updateEventExpense = catchAsync(async (req: Request, res: Response) => {
  const result = await OperationsService.updateEventExpense(req.params.id, req.body);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Event expense updated!",
    data: result,
  });
});

const deleteEventExpense = catchAsync(async (req: Request, res: Response) => {
  const result = await OperationsService.deleteEventExpense(req.params.id);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: result.message,
    data: null,
  });
});

const getAccountingReport = catchAsync(async (_req: Request, res: Response) => {
  const result = await OperationsService.getAccountingReport();
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Accounting & Event Profit/Loss ledger retrieved successfully!",
    data: result,
  });
});

export const OperationsController = {
  getScheduleOverview,
  upsertDateBlock,
  deleteDateBlock,
  getAllStaff,
  createStaff,
  updateStaff,
  deleteStaff,
  assignStaffToEvent,
  syncEventCrewTags,
  updateStaffAssignment,
  deleteStaffAssignment,
  createEventExpense,
  updateEventExpense,
  deleteEventExpense,
  getAccountingReport,
};
