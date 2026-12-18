import { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync";
import { AuthService } from "./auth.service";
import httpStatus from "http-status";
import { AuthenticatedRequest } from "../../middlewares/auth";

const REFRESH_COOKIE = "eventora_refresh";

function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

const registerUser = catchAsync(async (req: Request, res: Response) => {
  const { refreshToken, ...result } = await AuthService.registerUser(req.body);
  setRefreshCookie(res, refreshToken);

  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: "User registered successfully!",
    data: result,
  });
});

const loginUser = catchAsync(async (req: Request, res: Response) => {
  const { refreshToken, ...result } = await AuthService.loginUser(req.body);
  setRefreshCookie(res, refreshToken);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "User logged in successfully!",
    data: result,
  });
});

const refreshToken = catchAsync(async (req: Request, res: Response) => {
  const token = (req as any).cookies?.[REFRESH_COOKIE] || req.body?.refreshToken;
  if (!token) {
    res.status(httpStatus.UNAUTHORIZED).json({
      success: false,
      message: "Refresh token missing",
    });
    return;
  }

  const { refreshToken: nextRefresh, ...result } = await AuthService.refreshAccessToken(token);
  setRefreshCookie(res, nextRefresh);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Access token refreshed",
    data: result,
  });
});

const logoutUser = catchAsync(async (_req: Request, res: Response) => {
  res.clearCookie(REFRESH_COOKIE, { path: "/" });
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Logged out successfully",
    data: null,
  });
});

const changePassword = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const result = await AuthService.changePassword(userId, req.body);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: result.message,
    data: null,
  });
});

const forgotPassword = catchAsync(async (req: Request, res: Response) => {
  const result = await AuthService.forgotPassword(req.body.email);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: result.message,
    data: result,
  });
});

const resetPassword = catchAsync(async (req: Request, res: Response) => {
  const result = await AuthService.resetPassword(req.body.token, req.body.newPassword);
  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: result.message,
    data: null,
  });
});

export const AuthController = {
  registerUser,
  loginUser,
  refreshToken,
  logoutUser,
  changePassword,
  forgotPassword,
  resetPassword,
};
