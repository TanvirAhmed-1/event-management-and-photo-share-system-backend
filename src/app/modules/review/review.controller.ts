import { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync";
import { ReviewService } from "./review.service";
import httpStatus from "http-status";

const createReview = catchAsync(async (req: Request, res: Response) => {
  const { name, roleLabel, rating, comment, eventId, showOnHome } = req.body;
  const file = req.file;

  if (!name || !rating || !comment) {
    throw new Error("Name, rating, and comment are required fields.");
  }

  const user = (req as any).user;
  const isAdmin = user?.role === "SUPER_ADMIN" || user?.role === "ADMIN";
  const parsedShowOnHome =
    isAdmin && showOnHome !== undefined
      ? showOnHome === true || showOnHome === "true"
      : isAdmin;

  const reviewData = {
    name: String(name).trim(),
    roleLabel: roleLabel ? String(roleLabel).trim() : "Verified Client",
    rating: Number(rating),
    comment: String(comment).trim(),
    imageUrl: file ? file.path : undefined,
    showOnHome: parsedShowOnHome,
    userId: user?.id,
    eventId: eventId ? String(eventId) : undefined,
  };

  const newReview = await ReviewService.createReview(reviewData);

  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: isAdmin
      ? "Testimonial created successfully!"
      : "Review submitted! It will appear on the website once approved by Admin.",
    data: newReview,
  });
});

const getPublicReviews = catchAsync(async (_req: Request, res: Response) => {
  const reviews = await ReviewService.getPublicReviews();

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Reviews retrieved successfully!",
    data: reviews,
  });
});

const getAdminReviews = catchAsync(async (_req: Request, res: Response) => {
  const reviews = await ReviewService.getAdminReviews();

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "All reviews retrieved for admin!",
    data: reviews,
  });
});

const updateReview = catchAsync(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const { name, roleLabel, rating, comment, showOnHome } = req.body;

  const updated = await ReviewService.updateReview(id, {
    name,
    roleLabel,
    rating: rating !== undefined ? Number(rating) : undefined,
    comment,
    showOnHome: typeof showOnHome === "boolean" ? showOnHome : undefined,
  });

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Review updated successfully!",
    data: updated,
  });
});

const deleteReview = catchAsync(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  await ReviewService.deleteReview(id);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Review deleted successfully!",
    data: null,
  });
});

export const ReviewController = {
  createReview,
  getPublicReviews,
  getAdminReviews,
  updateReview,
  deleteReview,
};
