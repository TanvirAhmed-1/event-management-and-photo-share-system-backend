import { Router } from "express";
import { AuthController } from "./auth.controller";
import validateData from "../../middlewares/validateData";
import auth from "../../middlewares/auth";
import { AuthValidation } from "./auth.validation";
import { ALL_AUTHENTICATED_ROLES } from "../../constants/roles";

const router = Router();

router.post(
  "/register",
  validateData(AuthValidation.registerUserSchema),
  AuthController.registerUser
);

router.post(
  "/login",
  validateData(AuthValidation.loginUserSchema),
  AuthController.loginUser
);

router.post("/refresh", AuthController.refreshToken);
router.post("/logout", AuthController.logoutUser);

router.post(
  "/forgot-password",
  validateData(AuthValidation.forgotPasswordSchema),
  AuthController.forgotPassword
);

router.post(
  "/reset-password",
  validateData(AuthValidation.resetPasswordSchema),
  AuthController.resetPassword
);

router.patch(
  "/change-password",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(AuthValidation.changePasswordSchema),
  AuthController.changePassword
);

export const AuthRoutes = router;
