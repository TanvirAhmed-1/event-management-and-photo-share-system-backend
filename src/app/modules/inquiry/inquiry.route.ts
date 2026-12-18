import { Router } from "express";
import auth from "../../middlewares/auth";
import validateData from "../../middlewares/validateData";
import { ADMIN_ROLES } from "../../constants/roles";
import { InquiryController } from "./inquiry.controller";
import { createInquirySchema, updateInquirySchema } from "./inquiry.validation";

const router = Router();

// Public: submit a quote / planner inquiry
router.post("/", validateData(createInquirySchema), InquiryController.createInquiry);

// Admin: manage inquiries pipeline
router.get("/admin", auth(...ADMIN_ROLES), InquiryController.getAllInquiriesAdmin);
router.patch(
  "/admin/:id",
  auth(...ADMIN_ROLES),
  validateData(updateInquirySchema),
  InquiryController.updateInquiryAdmin
);
router.delete("/admin/:id", auth(...ADMIN_ROLES), InquiryController.deleteInquiryAdmin);

export const InquiryRoutes = router;
