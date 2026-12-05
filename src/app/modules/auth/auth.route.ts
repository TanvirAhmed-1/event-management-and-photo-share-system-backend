import { Router } from "express";
import { AuthController } from "./auth.controller";
import validateData from "../../middlewares/validateData";
import auth from "../../middlewares/auth";
import { AuthValidation } from "./auth.validation";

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

router.patch(
  "/change-password",
  auth(),
  validateData(AuthValidation.changePasswordSchema),
  AuthController.changePassword
);

export const AuthRoutes = router;
