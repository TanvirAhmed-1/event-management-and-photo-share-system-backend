import { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync";
import { UserService } from "./user.service";
import httpStatus from "http-status";
import { AuthenticatedRequest } from "../../middlewares/auth";

const getUserDashboard = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const result = await UserService.getUserDashboard(userId);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Dashboard metrics fetched successfully!",
    data: result,
  });
});

const selectPackage = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const { packageId } = req.body;
  if (!packageId) {
    throw new Error("Package ID is required");
  }

  const result = await UserService.selectPackage(userId, packageId);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Package selected successfully!",
    data: result,
  });
});

const updateUserProfile = catchAsync(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).user?.id;
  if (!userId) {
    throw new Error("Unauthorized Access");
  }

  const { name, phone } = req.body;
  if (!name?.trim() && !phone?.trim()) {
    throw new Error("Name or phone is required to update profile.");
  }

  const result = await UserService.updateUserProfile(userId, { name, phone });

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "Profile updated successfully!",
    data: result,
  });
});

const getAllUsersAdmin = catchAsync(async (req: Request, res: Response) => {
  const userRole = (req as AuthenticatedRequest).user?.role;
  if (userRole !== "SUPER_ADMIN" && userRole !== "ADMIN") {
    throw new Error("Forbidden Access! Admin privileges required.");
  }

  const result = await UserService.getAllUsersAdmin();

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "All users retrieved successfully for admin!",
    data: result,
  });
});

const toggleUserActiveAdmin = catchAsync(async (req: Request, res: Response) => {
  const userRole = (req as AuthenticatedRequest).user?.role;
  if (userRole !== "SUPER_ADMIN" && userRole !== "ADMIN") {
    throw new Error("Forbidden Access! Admin privileges required.");
  }

  const { id } = req.params;
  const actorId = (req as AuthenticatedRequest).user?.id;
  const result = await UserService.toggleUserActiveAdmin(id, actorId);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: `User activation status updated successfully! Current status: ${result.isActive ? "Active" : "Inactive"}`,
    data: result,
  });
});

const selectPackageAdmin = catchAsync(async (req: Request, res: Response) => {
  const userRole = (req as AuthenticatedRequest).user?.role;
  if (userRole !== "SUPER_ADMIN" && userRole !== "ADMIN") {
    throw new Error("Forbidden Access! Admin privileges required.");
  }

  const { id } = req.params;
  const { packageId } = req.body;
  if (!packageId) {
    throw new Error("Package ID is required");
  }

  const result = await UserService.selectPackageAdmin(id, packageId);

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: "User plan overridden successfully by Super Admin!",
    data: result,
  });
});

const createAdminAccount = catchAsync(async (req: Request, res: Response) => {
  const actor = (req as AuthenticatedRequest).user!;
  const result = await UserService.createAdminAccount(actor.id, actor.role, req.body);

  res.status(httpStatus.CREATED).json({
    success: true,
    statusCode: httpStatus.CREATED,
    message: `Admin account "${result.name}" (${result.role}) created successfully!`,
    data: result,
  });
});

const updateUserRoleAdmin = catchAsync(async (req: Request, res: Response) => {
  const actor = (req as AuthenticatedRequest).user!;
  const { id } = req.params;
  const { role } = req.body;
  const result = await UserService.updateUserRoleAdmin(
    actor.id,
    actor.role,
    id,
    role
  );

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: `Updated ${result.name}'s role to ${result.role}!`,
    data: result,
  });
});

const updateUserPermissionsAdmin = catchAsync(async (req: Request, res: Response) => {
  const actor = (req as AuthenticatedRequest).user!;
  const { id } = req.params;
  const result = await UserService.updateUserPermissionsAdmin(
    actor.id,
    id,
    req.body.permissions
  );

  res.status(httpStatus.OK).json({
    success: true,
    statusCode: httpStatus.OK,
    message: `Updated permissions for ${result.name}`,
    data: result,
  });
});

export const UserController = {
  getUserDashboard,
  selectPackage,
  updateUserProfile,
  getAllUsersAdmin,
  toggleUserActiveAdmin,
  selectPackageAdmin,
  createAdminAccount,
  updateUserRoleAdmin,
  updateUserPermissionsAdmin,
};
