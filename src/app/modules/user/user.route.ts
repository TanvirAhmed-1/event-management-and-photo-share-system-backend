import { Router } from "express";
import { UserController } from "./user.controller";
import auth from "../../middlewares/auth";
import { ADMIN_ROLES, ALL_AUTHENTICATED_ROLES, USER_ROLES } from "../../constants/roles";

const router = Router();

router.get("/dashboard", auth(...ALL_AUTHENTICATED_ROLES), UserController.getUserDashboard);
router.patch("/profile", auth(...ALL_AUTHENTICATED_ROLES), UserController.updateUserProfile);
router.post("/select-package", auth(...ALL_AUTHENTICATED_ROLES), UserController.selectPackage);

// Admin User Listing & Account Status
router.get("/admin/users", auth(...ADMIN_ROLES), UserController.getAllUsersAdmin);
router.patch("/admin/users/:id/toggle-active", auth(...ADMIN_ROLES), UserController.toggleUserActiveAdmin);
router.patch("/admin/users/:id/update-package", auth(...ADMIN_ROLES), UserController.selectPackageAdmin);

// SUPER_ADMIN ONLY: Create Admin Accounts, Change User Roles, Update Granular Admin Permissions
router.post("/admin/create", auth(USER_ROLES.SUPER_ADMIN), UserController.createAdminAccount);
router.patch("/admin/users/:id/role", auth(USER_ROLES.SUPER_ADMIN), UserController.updateUserRoleAdmin);
router.patch("/admin/users/:id/permissions", auth(USER_ROLES.SUPER_ADMIN), UserController.updateUserPermissionsAdmin);

export const UserRoutes = router;
