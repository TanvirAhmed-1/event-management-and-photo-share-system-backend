import { Router } from "express";
import auth from "../../middlewares/auth";
import { SettingsController } from "./settings.controller";

const router = Router();

router.get("/", SettingsController.getSettings);
router.patch("/", auth("SUPER_ADMIN", "ADMIN"), SettingsController.updateSettings);

router.get("/public-stats", SettingsController.getPublicStats);
router.get("/company-info", SettingsController.getCompanyInfo);
router.patch("/company-info", auth("SUPER_ADMIN", "ADMIN"), SettingsController.updateCompanyInfo);
router.get("/audit-logs", auth("SUPER_ADMIN", "ADMIN"), SettingsController.getAuditLogsAdmin);

export const SettingsRoutes = router;
