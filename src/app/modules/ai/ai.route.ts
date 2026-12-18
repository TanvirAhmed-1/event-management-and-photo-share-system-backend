import { Router } from "express";
import rateLimit from "express-rate-limit";
import { AiController } from "./ai.controller";
import auth from "../../middlewares/auth";
import { ALL_AUTHENTICATED_ROLES } from "../../constants/roles";
import { upload } from "../../utils/cloudinary";

const router = Router();

// Strict biometric search rate limit: max 5 selfie searches per minute per IP
const faceSearchLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many selfie searches. Please wait 1 minute and try again.",
  },
});

// Guest search endpoint - takes eventId, optional gallery pin, and selfie file
router.post("/search-face", faceSearchLimiter, upload.single("selfie"), AiController.searchFace);

// Process single photo manually (authenticated organizers & admins only)
router.post("/process-photo", auth(...ALL_AUTHENTICATED_ROLES), AiController.processPhotoEmbeddings);

// Reprocess all photos in an event manually (authenticated organizers & admins only)
router.post("/reprocess-event", auth(...ALL_AUTHENTICATED_ROLES), AiController.reprocessEventEmbeddings);

export const AiRoutes = router;
