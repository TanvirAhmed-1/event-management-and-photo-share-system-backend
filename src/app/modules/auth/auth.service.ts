import crypto from "crypto";
import prisma from "../../utils/prisma";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import config from "../../config";
import httpStatus from "http-status";
import AppError from "../../errors/AppError";
import { sendEmail } from "../../utils/mailer";
import { ILoginUserRequest, IRegisterUserRequest } from "./auth.interface";

function signTokens(user: {
  id: string;
  email: string;
  name: string;
  phone: string;
  packageId: string | null;
  role: string;
}) {
  const payload = {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    packageId: user.packageId,
    role: user.role,
  };

  const accessToken = jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.expires_in as any,
  });

  const refreshSecret = process.env.JWT_REFRESH_SECRET || `${config.jwt.secret}_refresh`;
  const refreshToken = jwt.sign({ id: user.id, type: "refresh" }, refreshSecret, {
    expiresIn: "30d",
  });

  return { accessToken, refreshToken };
}

const registerUser = async (payload: IRegisterUserRequest) => {
  const existingUserByEmail = await prisma.user.findUnique({
    where: { email: payload.email },
  });
  if (existingUserByEmail) {
    throw new AppError(httpStatus.CONFLICT, "User with this email already exists!");
  }

  const existingUserByPhone = await prisma.user.findUnique({
    where: { phone: payload.phone },
  });
  if (existingUserByPhone) {
    throw new AppError(httpStatus.CONFLICT, "User with this phone number already exists!");
  }

  if (payload.packageId) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Storage plans cannot be activated directly during registration. Purchase a service or plan after login."
    );
  }

  const hashedPassword = await bcrypt.hash(payload.password!, config.bcrypt_salt_rounds);

  const newUser = await prisma.user.create({
    data: {
      name: payload.name,
      email: payload.email,
      phone: payload.phone,
      password: hashedPassword,
      packageId: null,
      usedStorageMB: 0,
      packageActivatedAt: null,
      packageExpiredAt: null,
      isActive: true,
    },
    include: { package: true },
  });

  const { accessToken, refreshToken } = signTokens(newUser);
  const { password, ...userData } = newUser;

  return { user: userData, accessToken, refreshToken };
};

const loginUser = async (payload: ILoginUserRequest) => {
  const user = await prisma.user.findUnique({
    where: { email: payload.email },
    include: { package: true },
  });

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found!");
  }

  if (!user.isActive) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Your account has been deactivated. Please contact Eventora support."
    );
  }

  const isPasswordMatched = await bcrypt.compare(payload.password!, user.password);
  if (!isPasswordMatched) {
    throw new AppError(httpStatus.UNAUTHORIZED, "Incorrect password!");
  }

  const { accessToken, refreshToken } = signTokens(user);
  const { password, ...userData } = user;

  return { user: userData, accessToken, refreshToken };
};

const refreshAccessToken = async (refreshToken: string) => {
  const refreshSecret = process.env.JWT_REFRESH_SECRET || `${config.jwt.secret}_refresh`;
  let decoded: { id: string; type?: string };
  try {
    decoded = jwt.verify(refreshToken, refreshSecret) as { id: string; type?: string };
  } catch {
    throw new AppError(httpStatus.UNAUTHORIZED, "Invalid or expired refresh token.");
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.id },
    include: { package: true },
  });

  if (!user || !user.isActive) {
    throw new AppError(httpStatus.UNAUTHORIZED, "Account is inactive or no longer exists.");
  }

  const tokens = signTokens(user);
  const { password, ...userData } = user;
  return { user: userData, ...tokens };
};

const changePassword = async (
  userId: string,
  payload: { currentPassword: string; newPassword: string }
) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(httpStatus.NOT_FOUND, "User not found!");

  const isPasswordMatched = await bcrypt.compare(payload.currentPassword, user.password);
  if (!isPasswordMatched) {
    throw new AppError(httpStatus.BAD_REQUEST, "Current password is incorrect!");
  }

  const hashedPassword = await bcrypt.hash(payload.newPassword, config.bcrypt_salt_rounds);
  await prisma.user.update({
    where: { id: userId },
    data: { password: hashedPassword },
  });

  return { message: "Password updated successfully!" };
};

const forgotPassword = async (email: string) => {
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user || !user.isActive) {
    return {
      message: "If an account exists for this email, a password reset link has been sent.",
    };
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
    },
  });

  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
  const resetUrl = `${frontendUrl}/reset-password?token=${rawToken}`;

  await sendEmail({
    to: user.email,
    subject: "Reset your Eventora password",
    text: `Hi ${user.name}, reset your password using this link (valid for 30 minutes): ${resetUrl}`,
    html: `<p>Hi <strong>${user.name}</strong>,</p><p>Click the link below to reset your Eventora password (valid for 30 minutes):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
  });

  return {
    message: "If an account exists for this email, a password reset link has been sent.",
    ...(process.env.NODE_ENV !== "production" ? { devResetUrl: resetUrl } : {}),
  };
};

const resetPassword = async (token: string, newPassword: string) => {
  const tokenHash = crypto.createHash("sha256").update(token.trim()).digest("hex");

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
  });

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new AppError(httpStatus.BAD_REQUEST, "Reset link is invalid or has expired.");
  }

  const hashedPassword = await bcrypt.hash(newPassword, config.bcrypt_salt_rounds);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { password: hashedPassword },
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
  ]);

  return { message: "Password has been reset successfully! You can now sign in." };
};

export const AuthService = {
  registerUser,
  loginUser,
  refreshAccessToken,
  changePassword,
  forgotPassword,
  resetPassword,
};
