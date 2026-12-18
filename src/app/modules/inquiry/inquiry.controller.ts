import { Request, Response } from "express";
import httpStatus from "http-status";
import catchAsync from "../../utils/catchAsync";
import { InquiryService } from "./inquiry.service";

const createInquiry = catchAsync(async (req: Request, res: Response) => {
  const data = await InquiryService.createInquiry(req.body);
  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Quote request sent! Our event planner will call you shortly.",
    data,
  });
});

const getAllInquiriesAdmin = catchAsync(async (_req: Request, res: Response) => {
  const data = await InquiryService.getAllInquiriesAdmin();
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Inquiries retrieved successfully",
    data,
  });
});

const updateInquiryAdmin = catchAsync(async (req: Request, res: Response) => {
  const data = await InquiryService.updateInquiryAdmin(String(req.params.id), req.body);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Inquiry updated successfully",
    data,
  });
});

const deleteInquiryAdmin = catchAsync(async (req: Request, res: Response) => {
  await InquiryService.deleteInquiryAdmin(String(req.params.id));
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Inquiry deleted",
    data: null,
  });
});

export const InquiryController = {
  createInquiry,
  getAllInquiriesAdmin,
  updateInquiryAdmin,
  deleteInquiryAdmin,
};
