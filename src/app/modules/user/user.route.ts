import { Router } from "express";
import { UserController } from "./user.controller";
import auth from "../../middlewares/auth";

const router = Router();

router.get("/dashboard", auth(), UserController.getUserDashboard);
router.patch("/profile", auth(), UserController.updateUserProfile);
router.post("/select-package", auth(), UserController.selectPackage);
router.get("/admin/users", auth("SUPER_ADMIN", "ADMIN"), UserController.getAllUsersAdmin);
router.post("/admin/create", auth("SUPER_ADMIN", "ADMIN"), UserController.createAdminAccount);
router.patch("/admin/users/:id/role", auth("SUPER_ADMIN", "ADMIN"), UserController.updateUserRoleAdmin);
router.patch("/admin/users/:id/toggle-active", auth("SUPER_ADMIN", "ADMIN"), UserController.toggleUserActiveAdmin);
router.patch("/admin/users/:id/update-package", auth("SUPER_ADMIN", "ADMIN"), UserController.selectPackageAdmin);

export const UserRoutes = router;
