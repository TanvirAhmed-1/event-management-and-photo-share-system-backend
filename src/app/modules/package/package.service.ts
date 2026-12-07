import prisma from "../../utils/prisma";

const getAllPackages = async (includeInactive = false) => {
  const result = await prisma.package.findMany({
    where: includeInactive
      ? undefined
      : {
          price: { gt: 0 },
          status: "ACTIVE",
        },
    include: includeInactive
      ? {
          _count: {
            select: { users: true },
          },
        }
      : undefined,
    orderBy: {
      price: "asc",
    },
  });
  return result;
};

const createPackage = async (payload: any) => {
  const result = await prisma.package.create({
    data: {
      name: String(payload.name || "").trim(),
      storageLimitMB: Number(payload.storageLimitMB),
      price: Number(payload.price),
      durationDays:
        payload.durationDays !== undefined ? Number(payload.durationDays) : 30,
      status: payload.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
      description: Array.isArray(payload.description) ? payload.description : [],
    },
  });
  return result;
};

const updatePackage = async (id: string, payload: any) => {
  const data: Record<string, any> = {};
  if (payload.name !== undefined) data.name = String(payload.name).trim();
  if (payload.storageLimitMB !== undefined)
    data.storageLimitMB = Number(payload.storageLimitMB);
  if (payload.price !== undefined) data.price = Number(payload.price);
  if (payload.durationDays !== undefined)
    data.durationDays = Number(payload.durationDays);
  if (payload.status !== undefined)
    data.status = payload.status === "INACTIVE" ? "INACTIVE" : "ACTIVE";
  if (payload.description !== undefined)
    data.description = Array.isArray(payload.description)
      ? payload.description
      : [];

  const result = await prisma.package.update({
    where: { id },
    data,
  });
  return result;
};

const deletePackage = async (id: string) => {
  return prisma.$transaction(async (tx) => {
    await tx.user.updateMany({
      where: { packageId: id },
      data: {
        packageId: null,
        packageActivatedAt: null,
        packageExpiredAt: null,
      },
    });
    return tx.package.delete({
      where: { id },
    });
  });
};

export const PackageService = {
  getAllPackages,
  createPackage,
  updatePackage,
  deletePackage,
};
