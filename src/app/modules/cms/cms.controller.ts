import { Request, Response } from "express";
import httpStatus from "http-status";
import catchAsync from "../../utils/catchAsync";
import { CmsService } from "./cms.service";

const getPublishedPageBySlug = catchAsync(async (req: Request, res: Response) => {
  const result = await CmsService.getPublishedPageBySlug(String(req.params.slug));
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Dynamic page fetched successfully",
    data: result,
  });
});

const getPublicFooter = catchAsync(async (_req: Request, res: Response) => {
  const sections = await CmsService.getPublicFooter();
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Footer navigation fetched successfully",
    data: sections,
  });
});

const getAdminPages = catchAsync(async (_req: Request, res: Response) => {
  const pages = await CmsService.getAdminPages();
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Dynamic pages fetched successfully",
    data: pages,
  });
});

const createDynamicPage = catchAsync(async (req: Request, res: Response) => {
  const page = await CmsService.createDynamicPage(req.body);
  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Dynamic page created successfully",
    data: page,
  });
});

const updateDynamicPage = catchAsync(async (req: Request, res: Response) => {
  const page = await CmsService.updateDynamicPage(String(req.params.id), req.body);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Dynamic page updated successfully",
    data: page,
  });
});

const deleteDynamicPage = catchAsync(async (req: Request, res: Response) => {
  await CmsService.deleteDynamicPage(String(req.params.id));
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Dynamic page deleted successfully",
    data: null,
  });
});

const getAdminFooter = catchAsync(async (_req: Request, res: Response) => {
  const sections = await CmsService.getAdminFooter();
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Admin footer sections fetched successfully",
    data: sections,
  });
});

const createFooterSection = catchAsync(async (req: Request, res: Response) => {
  const section = await CmsService.createFooterSection(req.body);
  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Footer column title created",
    data: section,
  });
});

const updateFooterSection = catchAsync(async (req: Request, res: Response) => {
  const section = await CmsService.updateFooterSection(String(req.params.id), req.body);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Footer column updated",
    data: section,
  });
});

const deleteFooterSection = catchAsync(async (req: Request, res: Response) => {
  await CmsService.deleteFooterSection(String(req.params.id));
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Footer column deleted",
    data: null,
  });
});

const createFooterLink = catchAsync(async (req: Request, res: Response) => {
  const link = await CmsService.createFooterLink(req.body);
  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Footer link tagged under column",
    data: link,
  });
});

const updateFooterLink = catchAsync(async (req: Request, res: Response) => {
  const link = await CmsService.updateFooterLink(String(req.params.id), req.body);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Footer link updated",
    data: link,
  });
});

const deleteFooterLink = catchAsync(async (req: Request, res: Response) => {
  await CmsService.deleteFooterLink(String(req.params.id));
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Footer link removed",
    data: null,
  });
});

export const CmsController = {
  getPublishedPageBySlug,
  getPublicFooter,
  getAdminPages,
  createDynamicPage,
  updateDynamicPage,
  deleteDynamicPage,
  getAdminFooter,
  createFooterSection,
  updateFooterSection,
  deleteFooterSection,
  createFooterLink,
  updateFooterLink,
  deleteFooterLink,
};
