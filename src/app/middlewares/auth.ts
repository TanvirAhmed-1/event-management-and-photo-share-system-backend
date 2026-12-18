import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import config from "../config";
import httpStatus from "http-status";
import prisma from "../utils/prisma";

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    name: string;
    phone: string;
    packageId?: string;
    role: string;
    permissions?: string[];
  };
}

const auth = (...allowedRoles: string[]) => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        res.status(httpStatus.UNAUTHORIZED).json({
          success: false,
          message: "You are not authorized! Token is missing.",
        });
        return;
      }

      const token = authHeader.split(" ")[1];
      const decoded = jwt.verify(token, config.jwt.secret) as {
        id: string;
        email: string;
        name: string;
        phone: string;
        packageId?: string;
        role: string;
      };

      const liveUser = await prisma.user.findUnique({
        where: { id: decoded.id },
        select: {
          id: true,
          role: true,
          isActive: true,
          email: true,
          name: true,
          phone: true,
          permissions: true,
        },
      });

      if (!liveUser || !liveUser.isActive) {
        res.status(httpStatus.UNAUTHORIZED).json({
          success: false,
          message: "Your account is inactive or no longer exists.",
        });
        return;
      }

      const effectiveRole = liveUser.role;

      if (allowedRoles.length && !allowedRoles.includes(effectiveRole)) {
        res.status(httpStatus.FORBIDDEN).json({
          success: false,
          message: "You do not have permission to perform this action!",
        });
        return;
      }

      (req as AuthenticatedRequest).user = {
        ...decoded,
        email: liveUser.email,
        name: liveUser.name,
        phone: liveUser.phone,
        role: effectiveRole,
        permissions: liveUser.permissions || [],
      };
      next();
    } catch {
      res.status(httpStatus.UNAUTHORIZED).json({
        success: false,
        message: "Invalid or expired token!",
      });
    }
  };
};

/**
 * Granular permission check for ADMIN accounts.
 * SUPER_ADMIN always passes; ADMIN passes if permissions array is empty (legacy full admin)
 * or explicitly includes the required permission.
 */
export const requirePermission = (permission: string) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      res.status(httpStatus.UNAUTHORIZED).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    if (user.role === "SUPER_ADMIN") {
      next();
      return;
    }

    const perms = user.permissions || [];
    if (user.role === "ADMIN" && (perms.length === 0 || perms.includes(permission))) {
      next();
      return;
    }

    res.status(httpStatus.FORBIDDEN).json({
      success: false,
      message: `Missing required admin permission: ${permission}`,
    });
  };
};

export default auth;
