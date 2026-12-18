import prisma from "../../utils/prisma";
import { ICreateReviewRequest, IUpdateReviewRequest } from "./review.interface";

const createReview = async (payload: ICreateReviewRequest) => {
  const newReview = await prisma.review.create({
    data: {
      name: payload.name,
      roleLabel: payload.roleLabel || "Verified Client",
      rating: Math.min(5, Math.max(1, Number(payload.rating) || 5)),
      comment: payload.comment,
      imageUrl: payload.imageUrl || null,
      showOnHome: payload.showOnHome ?? false,
      userId: payload.userId || null,
      eventId: payload.eventId || null,
    },
  });
  return newReview;
};

const getPublicReviews = async () => {
  return prisma.review.findMany({
    where: { showOnHome: true },
    orderBy: { createdAt: "desc" },
  });
};

const getAdminReviews = async () => {
  return prisma.review.findMany({
    orderBy: { createdAt: "desc" },
  });
};

const updateReview = async (id: string, payload: IUpdateReviewRequest) => {
  const data: Record<string, unknown> = {};
  if (typeof payload.name === "string" && payload.name.trim()) {
    data.name = payload.name.trim();
  }
  if (typeof payload.roleLabel === "string" && payload.roleLabel.trim()) {
    data.roleLabel = payload.roleLabel.trim();
  }
  if (payload.rating !== undefined) {
    data.rating = Math.min(5, Math.max(1, Number(payload.rating) || 5));
  }
  if (typeof payload.comment === "string" && payload.comment.trim()) {
    data.comment = payload.comment.trim();
  }
  if (typeof payload.showOnHome === "boolean") {
    data.showOnHome = payload.showOnHome;
  }

  return prisma.review.update({
    where: { id },
    data,
  });
};

const deleteReview = async (id: string) => {
  return prisma.review.delete({
    where: { id },
  });
};

export const ReviewService = {
  createReview,
  getPublicReviews,
  getAdminReviews,
  updateReview,
  deleteReview,
};
