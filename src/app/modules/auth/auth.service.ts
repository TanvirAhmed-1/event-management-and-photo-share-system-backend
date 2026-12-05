import prisma from "../../utils/prisma";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import config from "../../config";
import { ILoginUserRequest, IRegisterUserRequest } from "./auth.interface";

const registerUser = async (payload: IRegisterUserRequest) => {
  const existingUserByEmail = await prisma.user.findUnique({
    where: { email: payload.email },
  });
  if (existingUserByEmail) {
    throw new Error("User with this email already exists!");
  }

  const existingUserByPhone = await prisma.user.findUnique({
    where: { phone: payload.phone },
  });
  if (existingUserByPhone) {
    throw new Error("User with this phone number already exists!");
  }

  // Users start with 0 MB free storage — storage unlocks only when purchasing a service or paid plan
  if (payload.packageId) {
    throw new Error("Storage plans cannot be activated directly during registration. Purchase a service or plan after login.");
  }

  const assignedPackageId: string | null = null;
  const packageActivatedAt: Date | null = null;
  const packageExpiredAt: Date | null = null;

  const isActive = true;

  const hashedPassword = await bcrypt.hash(payload.password!, config.bcrypt_salt_rounds);

  const newUser = await prisma.user.create({
    data: {
      name: payload.name,
      email: payload.email,
      phone: payload.phone,
      password: hashedPassword,
      packageId: assignedPackageId,
      usedStorageMB: 0,
      packageActivatedAt,
      packageExpiredAt,
      isActive,
    },
    include: {
      package: true,
    },
  });

  // Generate JWT token
  const token = jwt.sign(
    {
      id: newUser.id,
      email: newUser.email,
      name: newUser.name,
      phone: newUser.phone,
      packageId: newUser.packageId,
      role: newUser.role,
    },
    config.jwt.secret,
    { expiresIn: config.jwt.expires_in as any }
  );

  const { password, ...userData } = newUser;

  return {
    user: userData,
    accessToken: token,
  };
};

const loginUser = async (payload: ILoginUserRequest) => {
  const user = await prisma.user.findUnique({
    where: { email: payload.email },
    include: {
      package: true,
    },
  });

  if (!user) {
    throw new Error("User not found!");
  }

  if (!user.isActive) {
    throw new Error("Your account has been deactivated. Please contact Eventora support.");
  }

  const isPasswordMatched = await bcrypt.compare(payload.password!, user.password);
  if (!isPasswordMatched) {
    throw new Error("Incorrect password!");
  }

  // Generate JWT token
  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      packageId: user.packageId,
      role: user.role,
    },
    config.jwt.secret,
    { expiresIn: config.jwt.expires_in as any }
  );

  const { password, ...userData } = user;

  return {
    user: userData,
    accessToken: token,
  };
};

const changePassword = async (
  userId: string,
  payload: { currentPassword: string; newPassword: string }
) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new Error("User not found!");
  }

  const isPasswordMatched = await bcrypt.compare(payload.currentPassword, user.password);
  if (!isPasswordMatched) {
    throw new Error("Current password is incorrect!");
  }

  const hashedPassword = await bcrypt.hash(payload.newPassword, config.bcrypt_salt_rounds);
  await prisma.user.update({
    where: { id: userId },
    data: { password: hashedPassword },
  });

  return { message: "Password updated successfully!" };
};

export const AuthService = {
  registerUser,
  loginUser,
  changePassword,
};
