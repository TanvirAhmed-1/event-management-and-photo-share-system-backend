import { Router } from "express";
import auth from "../../middlewares/auth";
import { ALL_AUTHENTICATED_ROLES } from "../../constants/roles";
import { NotificationController } from "./notification.controller";

const router = Router();

router.get("/", auth(...ALL_AUTHENTICATED_ROLES), NotificationController.getMyNotifications);
router.patch("/read-all", auth(...ALL_AUTHENTICATED_ROLES), NotificationController.markAllRead);
router.patch("/:id/read", auth(...ALL_AUTHENTICATED_ROLES), NotificationController.markRead);

export const NotificationRoutes = router;
