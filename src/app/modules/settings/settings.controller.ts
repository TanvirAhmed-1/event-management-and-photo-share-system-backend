import { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync";
import httpStatus from "http-status";
import { AuthenticatedRequest } from "../../middlewares/auth";
import { SettingsService } from "./settings.service";

const getSettings = catchAsync(async (_req: Request, res: Response) => {
  const data = await SettingsService.getPlatformSettings();
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Platform settings retrieved successfully!",
    data,
  });
});

const updateSettings = catchAsync(async (req: Request, res: Response) => {
  const data = await SettingsService.updatePlatformSettings(req.body);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Platform settings updated successfully!",
    data,
  });
});

const getCompanyInfo = catchAsync(async (_req: Request, res: Response) => {
  const data = await SettingsService.getCompanyInfo();
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Company & SEO information retrieved successfully!",
    data,
  });
});

const updateCompanyInfo = catchAsync(async (req: Request, res: Response) => {
  const actorId = (req as AuthenticatedRequest).user?.id;
  const data = await SettingsService.updateCompanyInfo(actorId, req.body);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Company profile & SEO metadata updated successfully!",
    data,
  });
});

const getAuditLogsAdmin = catchAsync(async (req: Request, res: Response) => {
  const limit = Number(req.query.limit) || 30;
  const entity = req.query.entity ? String(req.query.entity) : undefined;
  const entityId = req.query.entityId ? String(req.query.entityId) : undefined;
  const data = await SettingsService.getAuditLogsAdmin(limit, { entity, entityId });
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Admin audit logs retrieved successfully!",
    data,
  });
});

const getPublicStats = catchAsync(async (_req: Request, res: Response) => {
  const data = await SettingsService.getPublicStats();
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Public platform statistics retrieved successfully!",
    data,
  });
});

export const SettingsController = {
  getSettings,
  updateSettings,
  getCompanyInfo,
  updateCompanyInfo,
  getAuditLogsAdmin,
  getPublicStats,
};
