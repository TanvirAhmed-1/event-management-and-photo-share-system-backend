import { Router } from "express";
import { ReviewController } from "./review.controller";
import auth from "../../middlewares/auth";
import { upload } from "../../utils/cloudinary";

const router = Router();

// Admin: view all reviews (published + pending/hidden), edit/toggle visibility, delete
router.get("/admin", auth("SUPER_ADMIN", "ADMIN"), ReviewController.getAdminReviews);
router.patch("/:id", auth("SUPER_ADMIN", "ADMIN"), ReviewController.updateReview);
router.delete("/:id", auth("SUPER_ADMIN", "ADMIN"), ReviewController.deleteReview);

// Submit a user review with optional reviewer avatar image (authenticated users or admins)
router.post("/", auth(), upload.single("avatar"), ReviewController.createReview);

// Publicly retrieve only admin-approved reviews for the home page
router.get("/", ReviewController.getPublicReviews);

export const ReviewRoutes = router;
