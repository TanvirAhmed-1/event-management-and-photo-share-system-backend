import prisma from "../../utils/prisma";
import bcrypt from "bcrypt";
import httpStatus from "http-status";
import { Role } from "@prisma/client";
import config from "../../config";
import AppError from "../../errors/AppError";
import { logAudit } from "../../utils/audit";

/**
 * Infers storage capacity (in MB) from a service or tier name (e.g. "50 GB", "2 TB", "100 GB").
 */
function parseStorageMBFromName(label: string): number {
  const lower = label.toLowerCase();
  const tbMatch = lower.match(/(\d+(?:\.\d+)?)\s*tb/);
  if (tbMatch) return Math.round(Number(tbMatch[1]) * 1024 * 1024);
  const gbMatch = lower.match(/(\d+(?:\.\d+)?)\s*gb/);
  if (gbMatch) return Math.round(Number(gbMatch[1]) * 1024);
  return 5120; // Default 5 GB when AI Photo Share is included on a photography/storage service
}

/**
 * Computes a user's real photo storage quota strictly from paid plans and purchased event services/packages.
 * Returns 0 MB by default — there is no free storage tier.
 */
const computeUserStorageAccess = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      package: true,
      events: {
        where: {
          status: { not: "CANCELLED" },
          isActive: true,
        },
        include: {
          eventPackage: true,
          entitlement: true,
          budget: true,
          serviceSelections: {
            include: {
              service: {
                include: { category: true, packages: true },
              },
            },
          },
        },
      },
    },
  });

  if (!user) {
    throw new Error("User not found!");
  }

  let totalStorageLimitMB = 0;
  const storageSources: Array<{ label: string; storageMB: number; source: string }> = [];

  // 1. Paid cloud storage plan (strictly price > 0 and non-expired)
  const isPaidPlanValid =
    Boolean(user.package) &&
    Number(user.package?.price || 0) > 0 &&
    (!user.packageExpiredAt || new Date() <= user.packageExpiredAt);

  if (isPaidPlanValid && user.package) {
    const planMB = Number(user.package.storageLimitMB || 0);
    if (planMB > 0) {
      totalStorageLimitMB += planMB;
      storageSources.push({
        label: `${user.package.name} Plan`,
        storageMB: planMB,
        source: "PAID_PLAN",
      });
    }
  }

  // 2. Active Event Entitlements, Curated Event Packages & Purchased Photo/AI Storage Services
  for (const ev of user.events) {
    let eventStorageGranted = false;
    const isPaymentUnlocked =
      Boolean(ev.entitlement?.isActive) ||
      Number(ev.budget?.paid || 0) > 0 ||
      ["CONFIRMED", "IN_PROGRESS", "COMPLETED"].includes(ev.status);

    if (
      ev.entitlement &&
      ev.entitlement.isActive &&
      new Date() <= ev.entitlement.expiresAt
    ) {
      const mb = Number(ev.entitlement.storageLimitMB || 0);
      if (mb > 0) {
        totalStorageLimitMB += mb;
        storageSources.push({
          label: `${ev.title} (AI Photo Cloud)`,
          storageMB: mb,
          source: "ENTITLEMENT",
        });
        eventStorageGranted = true;
      }
    }

    if (!isPaymentUnlocked) {
      continue;
    }

    if (!eventStorageGranted && ev.eventPackage?.includesAiPhotoShare) {
      const mb = Number(ev.eventPackage.aiStorageLimitMB || 5000);
      totalStorageLimitMB += mb;
      storageSources.push({
        label: `${ev.eventPackage.name}`,
        storageMB: mb,
        source: "EVENT_PACKAGE",
      });
      eventStorageGranted = true;
    }

    for (const sel of ev.serviceSelections || []) {
      const isStorageService =
        sel.service?.aiPhotoShareMode === "INCLUDED" ||
        sel.service?.category?.slug === "photo-storage" ||
        sel.includeAiAddon;

      if (isStorageService) {
        const selectedTier = sel.packageId
          ? sel.service?.packages?.find((p) => p.id === sel.packageId)
          : undefined;
        const tierOrServiceName =
          selectedTier?.name || sel.nameSnapshot || sel.service?.name || "";
        const mb = parseStorageMBFromName(tierOrServiceName);
        totalStorageLimitMB += mb;
        storageSources.push({
          label: `${sel.nameSnapshot || sel.service?.name || "AI Photo Service"}`,
          storageMB: mb,
          source: "SERVICE",
        });
      }
    }
  }

  const hasActiveStorage = totalStorageLimitMB > 0;
  const activePlanLabel = isPaidPlanValid && user.package
    ? user.package.name
    : storageSources.length > 0
    ? storageSources[0].label
    : "No Active Storage";

  return {
    user,
    totalStorageLimitMB,
    hasActiveStorage,
    activePlanLabel,
    isPaidPlanValid,
    storageSources,
  };
};

const getUserDashboard = async (userId: string) => {
  const access = await computeUserStorageAccess(userId);
  const { user, totalStorageLimitMB, hasActiveStorage, activePlanLabel, isPaidPlanValid, storageSources } =
    access;

  // Count events
  const totalEvents = await prisma.event.count({
    where: { userId },
  });

  // Count photos for all user events
  const totalPhotos = await prisma.photo.count({
    where: {
      event: {
        userId,
      },
    },
  });

  const storageLimit = totalStorageLimitMB;
  const storageUsed = user.usedStorageMB;
  const remainingStorage = Math.max(0, storageLimit - storageUsed);

  return {
    profile: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      isActive: user.isActive,
      createdAt: user.createdAt,
    },
    packageInfo:
      isPaidPlanValid && user.package
        ? {
            id: user.package.id,
            name: user.package.name,
            storageLimitMB: storageLimit,
            price: user.package.price,
            durationDays: user.package.durationDays,
            packageActivatedAt: user.packageActivatedAt,
            packageExpiredAt: user.packageExpiredAt,
            isExpired: user.packageExpiredAt ? new Date() > user.packageExpiredAt : false,
          }
        : hasActiveStorage
        ? {
            id: null,
            name: activePlanLabel,
            storageLimitMB: storageLimit,
            price: 0,
            durationDays: 365,
            packageActivatedAt: null,
            packageExpiredAt: null,
            isExpired: false,
          }
        : null,
    stats: {
      totalEvents,
      totalPhotos,
      storageLimitMB: storageLimit,
      storageUsedMB: parseFloat(storageUsed.toFixed(2)),
      remainingStorageMB: parseFloat(remainingStorage.toFixed(2)),
      hasActiveStorage,
    },
    storageSources,
  };
};

const selectPackage = async (userId: string, packageId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new Error("User not found!");
  }

  if (!user.isActive) {
    throw new Error("Your account has been deactivated. Please contact Eventora support.");
  }

  const targetPackage = await prisma.package.findUnique({
    where: { id: packageId },
  });

  if (!targetPackage) {
    throw new Error("Package not found!");
  }

  if (targetPackage.status !== "ACTIVE" || Number(targetPackage.price) <= 0) {
    throw new Error("Selected package is not a valid paid storage plan.");
  }

  const durationDays = targetPackage.durationDays;
  const packageActivatedAt = new Date();
  const packageExpiredAt = new Date();
  packageExpiredAt.setDate(packageExpiredAt.getDate() + durationDays);

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: {
      packageId: targetPackage.id,
      packageActivatedAt,
      packageExpiredAt,
    },
    include: {
      package: true,
    },
  });

  const { password, ...userData } = updatedUser;
  return userData;
};

const getAllUsersAdmin = async () => {
  const result = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      permissions: true,
      packageId: true,
      package: true,
      usedStorageMB: true,
      packageActivatedAt: true,
      packageExpiredAt: true,
      isActive: true,
      createdAt: true,
      _count: {
        select: { events: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  return result;
};

const toggleUserActiveAdmin = async (targetUserId: string, actorId?: string) => {
  if (actorId && actorId === targetUserId) {
    throw new AppError(httpStatus.BAD_REQUEST, "You cannot deactivate your own account.");
  }

  const user = await prisma.user.findUnique({
    where: { id: targetUserId },
  });

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found!");
  }

  if (user.role === Role.SUPER_ADMIN && user.isActive) {
    const superAdminCount = await prisma.user.count({
      where: { role: Role.SUPER_ADMIN, isActive: true },
    });
    if (superAdminCount <= 1) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        "Cannot deactivate the last active SUPER_ADMIN account."
      );
    }
  }

  const result = await prisma.user.update({
    where: { id: targetUserId },
    data: {
      isActive: !user.isActive,
    },
  });
  const { password, ...safeUser } = result;
  return safeUser;
};

const updateUserProfile = async (
  userId: string,
  payload: { name?: string; phone?: string }
) => {
  const existingUser = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!existingUser) {
    throw new Error("User not found!");
  }

  const nextName = payload.name?.trim();
  const nextPhone = payload.phone?.trim();

  if (nextPhone && nextPhone !== existingUser.phone) {
    const phoneOwner = await prisma.user.findUnique({
      where: { phone: nextPhone },
    });
    if (phoneOwner && phoneOwner.id !== userId) {
      throw new Error("User with this phone number already exists!");
    }
  }

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(nextName ? { name: nextName } : {}),
      ...(nextPhone ? { phone: nextPhone } : {}),
    },
    include: {
      package: true,
    },
  });

  const { password, ...userData } = updatedUser;
  return userData;
};

const selectPackageAdmin = async (targetUserId: string, packageId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: targetUserId },
  });

  if (!user) {
    throw new Error("User not found!");
  }

  const targetPackage = await prisma.package.findUnique({
    where: { id: packageId },
  });

  if (!targetPackage) {
    throw new Error("Package not found!");
  }

  const durationDays = targetPackage.durationDays;
  const packageActivatedAt = new Date();
  const packageExpiredAt = new Date();
  packageExpiredAt.setDate(packageExpiredAt.getDate() + durationDays);

  const updatedUser = await prisma.user.update({
    where: { id: targetUserId },
    data: {
      packageId: targetPackage.id,
      packageActivatedAt,
      packageExpiredAt,
    },
    include: {
      package: true,
    },
  });

  const { password, ...userData } = updatedUser;
  return userData;
};

const createAdminAccount = async (
  actorId: string,
  actorRole: string,
  payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role?: "ADMIN" | "SUPER_ADMIN";
  }
) => {
  const name = String(payload.name || "").trim();
  const email = String(payload.email || "").trim().toLowerCase();
  const phone = String(payload.phone || "").trim();
  const rawPassword = String(payload.password || "");
  const targetRole: Role =
    payload.role === "SUPER_ADMIN" ? Role.SUPER_ADMIN : Role.ADMIN;

  if (!name || name.length < 2) {
    throw new AppError(httpStatus.BAD_REQUEST, "Admin name must be at least 2 characters.");
  }
  if (!email || !email.includes("@")) {
    throw new AppError(httpStatus.BAD_REQUEST, "A valid email address is required.");
  }
  if (!phone || phone.length < 6) {
    throw new AppError(httpStatus.BAD_REQUEST, "A valid phone number is required.");
  }
  if (!rawPassword || rawPassword.length < 6) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Password must be at least 6 characters."
    );
  }
  if (targetRole === Role.SUPER_ADMIN && actorRole !== "SUPER_ADMIN") {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Only an existing SUPER_ADMIN can create another SUPER_ADMIN account."
    );
  }

  const [emailOwner, phoneOwner] = await Promise.all([
    prisma.user.findUnique({ where: { email } }),
    prisma.user.findUnique({ where: { phone } }),
  ]);

  if (emailOwner) {
    throw new AppError(httpStatus.CONFLICT, "An account with this email already exists!");
  }
  if (phoneOwner) {
    throw new AppError(
      httpStatus.CONFLICT,
      "An account with this phone number already exists!"
    );
  }

  const hashedPassword = await bcrypt.hash(rawPassword, config.bcrypt_salt_rounds);

  const created = await prisma.user.create({
    data: {
      name,
      email,
      phone,
      password: hashedPassword,
      role: targetRole,
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  await logAudit({
    actorId,
    action: "ADMIN_CREATED",
    entity: "User",
    entityId: created.id,
    after: {
      id: created.id,
      name: created.name,
      email: created.email,
      role: created.role,
    },
  });

  return created;
};

const updateUserRoleAdmin = async (
  actorId: string,
  actorRole: string,
  targetUserId: string,
  nextRoleInput: string
) => {
  const allowedRoles: Role[] = [Role.USER, Role.VENDOR, Role.ADMIN, Role.SUPER_ADMIN];
  if (!allowedRoles.includes(nextRoleInput as Role)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid user role specified.");
  }
  const nextRole = nextRoleInput as Role;

  if (actorId === targetUserId) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "You cannot change your own role while signed in."
    );
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
  });

  if (!targetUser) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found!");
  }

  if (
    (targetRoleIsSuper(targetUser.role) || targetRoleIsSuper(nextRole)) &&
    actorRole !== "SUPER_ADMIN"
  ) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Only SUPER_ADMIN can assign or modify SUPER_ADMIN privileges."
    );
  }

  if (targetUser.role === Role.SUPER_ADMIN && nextRole !== Role.SUPER_ADMIN) {
    const superAdminCount = await prisma.user.count({
      where: { role: Role.SUPER_ADMIN, isActive: true },
    });
    if (superAdminCount <= 1) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        "Cannot demote the last active SUPER_ADMIN account."
      );
    }
  }

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: { role: nextRole },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  await logAudit({
    actorId,
    action: "USER_ROLE_UPDATED",
    entity: "User",
    entityId: targetUserId,
    before: { role: targetUser.role },
    after: { role: updated.role },
  });

  return updated;
};

function targetRoleIsSuper(role: Role) {
  return role === Role.SUPER_ADMIN;
}

const updateUserPermissionsAdmin = async (
  actorId: string,
  targetUserId: string,
  permissions: string[]
) => {
  const allowed = new Set(["FINANCE", "OPERATIONS", "CONTENT", "USERS"]);
  const clean = Array.from(
    new Set(
      (Array.isArray(permissions) ? permissions : [])
        .map((p) => String(p).toUpperCase().trim())
        .filter((p) => allowed.has(p))
    )
  );

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: { permissions: clean },
    select: { id: true, name: true, email: true, role: true, permissions: true },
  });

  await logAudit({
    actorId,
    action: "USER_PERMISSIONS_UPDATED",
    entity: "User",
    entityId: targetUserId,
    after: { permissions: clean },
  });

  return updated;
};

export const UserService = {
  computeUserStorageAccess,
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
