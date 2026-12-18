import prisma from "../../utils/prisma";
import { logAudit } from "../../utils/audit";

const getPlatformSettings = async () => {
  let settings = await prisma.platformSetting.findUnique({
    where: { id: "default" },
  });

  if (!settings) {
    settings = await prisma.platformSetting.create({
      data: {
        id: "default",
        maxEventsPerDay: 1,
        allowSameDateRequests: true,
        warnAdminOnSameDate: true,
        serviceCities: [],
      },
    });
  }

  return settings;
};

const updatePlatformSettings = async (payload: {
  maxEventsPerDay?: number;
  allowSameDateRequests?: boolean;
  warnAdminOnSameDate?: boolean;
  serviceCities?: string[];
  cancellationPolicy?: string;
  draftHoldHours?: number;
}) => {
  await getPlatformSettings();

  const cleanCities = Array.isArray(payload.serviceCities)
    ? Array.from(
      new Set(
        payload.serviceCities
          .map((c) => String(c || "").trim())
          .filter(Boolean)
      )
    )
    : undefined;

  const updated = await prisma.platformSetting.update({
    where: { id: "default" },
    data: {
      ...(payload.maxEventsPerDay !== undefined
        ? { maxEventsPerDay: Math.max(1, Math.min(50, Number(payload.maxEventsPerDay))) }
        : {}),
      ...(payload.allowSameDateRequests !== undefined
        ? { allowSameDateRequests: Boolean(payload.allowSameDateRequests) }
        : {}),
      ...(payload.warnAdminOnSameDate !== undefined
        ? { warnAdminOnSameDate: Boolean(payload.warnAdminOnSameDate) }
        : {}),
      ...(cleanCities !== undefined ? { serviceCities: cleanCities } : {}),
      ...(typeof payload.cancellationPolicy === "string" && payload.cancellationPolicy.trim()
        ? { cancellationPolicy: payload.cancellationPolicy.trim() }
        : {}),
      ...(payload.draftHoldHours !== undefined
        ? { draftHoldHours: Math.max(6, Math.min(168, Number(payload.draftHoldHours) || 48)) }
        : {}),
    },
  });

  return updated;
};

const getCompanyInfo = async () => {
  let company = await prisma.companyInfo.findUnique({
    where: { id: "default" },
  });

  if (!company) {
    company = await prisma.companyInfo.create({
      data: { id: "default" },
    });
  }

  return company;
};

const updateCompanyInfo = async (
  actorId: string | undefined,
  payload: Record<string, any>
) => {
  const existing = await getCompanyInfo();

  const cleanKeywords = Array.isArray(payload.seoKeywords)
    ? Array.from(
        new Set(
          payload.seoKeywords
            .map((k: any) => String(k || "").trim())
            .filter(Boolean)
        )
      )
    : undefined;

  const strOrNull = (val: any) => {
    if (val === undefined) return undefined;
    const trimmed = String(val || "").trim();
    return trimmed ? trimmed : null;
  };

  const strOrKeep = (val: any) => {
    if (val === undefined) return undefined;
    const trimmed = String(val || "").trim();
    return trimmed || undefined;
  };

  const updated = await prisma.companyInfo.update({
    where: { id: "default" },
    data: {
      ...(strOrKeep(payload.companyName) ? { companyName: strOrKeep(payload.companyName) } : {}),
      ...(strOrKeep(payload.legalName) ? { legalName: strOrKeep(payload.legalName) } : {}),
      ...(strOrKeep(payload.tagline) ? { tagline: strOrKeep(payload.tagline) } : {}),
      ...(strOrKeep(payload.description) ? { description: strOrKeep(payload.description) } : {}),
      ...(payload.logoUrl !== undefined ? { logoUrl: strOrNull(payload.logoUrl) } : {}),
      ...(payload.ogLogoUrl !== undefined ? { ogLogoUrl: strOrNull(payload.ogLogoUrl) } : {}),
      ...(payload.faviconUrl !== undefined ? { faviconUrl: strOrNull(payload.faviconUrl) } : {}),
      ...(payload.ogImageUrl !== undefined ? { ogImageUrl: strOrNull(payload.ogImageUrl) } : {}),
      ...(strOrKeep(payload.siteUrl) ? { siteUrl: strOrKeep(payload.siteUrl) } : {}),
      ...(strOrKeep(payload.email) ? { email: strOrKeep(payload.email) } : {}),
      ...(strOrKeep(payload.supportEmail) ? { supportEmail: strOrKeep(payload.supportEmail) } : {}),
      ...(strOrKeep(payload.phone) ? { phone: strOrKeep(payload.phone) } : {}),
      ...(payload.whatsapp !== undefined ? { whatsapp: strOrNull(payload.whatsapp) } : {}),
      ...(strOrKeep(payload.address) ? { address: strOrKeep(payload.address) } : {}),
      ...(strOrKeep(payload.city) ? { city: strOrKeep(payload.city) } : {}),
      ...(strOrKeep(payload.country) ? { country: strOrKeep(payload.country) } : {}),
      ...(strOrKeep(payload.officeHours) ? { officeHours: strOrKeep(payload.officeHours) } : {}),
      ...(payload.tradeLicenseNo !== undefined
        ? { tradeLicenseNo: strOrNull(payload.tradeLicenseNo) }
        : {}),
      ...(payload.tinNumber !== undefined ? { tinNumber: strOrNull(payload.tinNumber) } : {}),
      ...(payload.facebookUrl !== undefined ? { facebookUrl: strOrNull(payload.facebookUrl) } : {}),
      ...(payload.instagramUrl !== undefined ? { instagramUrl: strOrNull(payload.instagramUrl) } : {}),
      ...(payload.youtubeUrl !== undefined ? { youtubeUrl: strOrNull(payload.youtubeUrl) } : {}),
      ...(payload.linkedinUrl !== undefined ? { linkedinUrl: strOrNull(payload.linkedinUrl) } : {}),
      ...(strOrKeep(payload.seoTitle) ? { seoTitle: strOrKeep(payload.seoTitle) } : {}),
      ...(strOrKeep(payload.seoTitleTemplate)
        ? { seoTitleTemplate: strOrKeep(payload.seoTitleTemplate) }
        : {}),
      ...(strOrKeep(payload.seoDescription)
        ? { seoDescription: strOrKeep(payload.seoDescription) }
        : {}),
      ...(payload.ogTitle !== undefined ? { ogTitle: strOrNull(payload.ogTitle) } : {}),
      ...(payload.ogDescription !== undefined ? { ogDescription: strOrNull(payload.ogDescription) } : {}),
      ...(payload.globalSeoContent !== undefined ? { globalSeoContent: strOrNull(payload.globalSeoContent) } : {}),
      ...(cleanKeywords !== undefined ? { seoKeywords: cleanKeywords } : {}),
      ...(payload.canonicalUrl !== undefined ? { canonicalUrl: strOrNull(payload.canonicalUrl) } : {}),
      ...(payload.googleVerification !== undefined
        ? { googleVerification: strOrNull(payload.googleVerification) }
        : {}),
      ...(payload.googleAnalyticsId !== undefined
        ? { googleAnalyticsId: strOrNull(payload.googleAnalyticsId) }
        : {}),
      ...(payload.robotsIndex !== undefined
        ? { robotsIndex: Boolean(payload.robotsIndex) }
        : {}),
    },
  });

  await logAudit({
    actorId,
    action: "COMPANY_INFO_UPDATED",
    entity: "CompanyInfo",
    entityId: "default",
    before: { companyName: existing.companyName, seoTitle: existing.seoTitle },
    after: { companyName: updated.companyName, seoTitle: updated.seoTitle },
  });

  return updated;
};

const getAuditLogsAdmin = async (
  limit = 30,
  filters?: { entity?: string; entityId?: string }
) => {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 30), 100);
  const where: Record<string, any> = {};
  if (filters?.entity) where.entity = filters.entity;
  if (filters?.entityId) where.entityId = filters.entityId;

  const logs = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: safeLimit,
  });

  const actorIds = Array.from(
    new Set(logs.map((l) => l.actorId).filter((id): id is string => Boolean(id)))
  );

  const actors = actorIds.length
    ? await prisma.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, name: true, email: true, role: true },
      })
    : [];

  const actorMap = new Map(actors.map((u) => [u.id, u]));

  return logs.map((l) => ({
    id: l.id,
    action: l.action,
    entity: l.entity,
    entityId: l.entityId,
    before: l.before,
    after: l.after,
    createdAt: l.createdAt,
    actor: l.actorId
      ? actorMap.get(l.actorId) || { id: l.actorId, name: "Staff", role: "ADMIN" }
      : { id: null, name: "System", role: "SYSTEM" },
  }));
};

const getPublicStats = async () => {
  const [totalEvents, completedEvents, totalPhotos, activeServices, reviewAgg] =
    await Promise.all([
      prisma.event.count({ where: { status: { not: "CANCELLED" } } }),
      prisma.event.count({ where: { status: { in: ["CONFIRMED", "COMPLETED"] } } }),
      prisma.photo.count(),
      prisma.service.count({ where: { isActive: true } }),
      prisma.review.aggregate({
        where: { showOnHome: true },
        _avg: { rating: true },
        _count: { id: true },
      }),
    ]);

  return {
    totalEvents,
    completedEvents,
    totalPhotos,
    activeServices,
    averageRating: Number((reviewAgg._avg.rating || 5).toFixed(1)),
    totalReviews: reviewAgg._count.id,
  };
};

export const SettingsService = {
  getPlatformSettings,
  updatePlatformSettings,
  getCompanyInfo,
  updateCompanyInfo,
  getAuditLogsAdmin,
  getPublicStats,
};
