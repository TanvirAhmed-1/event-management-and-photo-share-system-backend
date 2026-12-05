import { Router } from "express";
import { AiController } from "./ai.controller";
import auth from "../../middlewares/auth";
import { upload } from "../../utils/cloudinary";

const router = Router();

// Guest search endpoint - takes eventId (in body) and selfie (as file)
router.post("/search-face", upload.single("selfie"), AiController.searchFace);

// Process single photo manually (authenticated organizers & admins only)
router.post("/process-photo", auth(), AiController.processPhotoEmbeddings);

// Reprocess all photos in an event manually (authenticated organizers & admins only)
router.post("/reprocess-event", auth(), AiController.reprocessEventEmbeddings);

export const AiRoutes = router;
