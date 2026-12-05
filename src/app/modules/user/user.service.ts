import prisma from "../../utils/prisma";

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

    if (
      ev.entitlement &&
      ev.entitlement.isActive &&
      new Date() <= ev.entitlement.expiresAt
    ) {
      const mb = Number(ev.entitlement.storageLimitMB || 0);
      if (mb > 0) {
        totalStorageLimitMB += mb;
        storageSources.push({
          label: `${ev.title} (AI Photo Entitlement)`,
          storageMB: mb,
          source: "ENTITLEMENT",
        });
        eventStorageGranted = true;
      }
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

const toggleUserActiveAdmin = async (targetUserId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: targetUserId },
  });

  if (!user) {
    throw new Error("User not found!");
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

export const UserService = {
  computeUserStorageAccess,
  getUserDashboard,
  selectPackage,
  updateUserProfile,
  getAllUsersAdmin,
  toggleUserActiveAdmin,
  selectPackageAdmin,
};
