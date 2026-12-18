import httpStatus from "http-status";
import prisma from "../../utils/prisma";
import AppError from "../../errors/AppError";

function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function seedDefaultCmsIfEmpty() {
  const sectionCount = await prisma.footerSection.count();
  if (sectionCount > 0) return;

  await prisma.$transaction(async (tx) => {
    const existingCount = await tx.footerSection.count();
    if (existingCount > 0) return;

    const termsPage = await tx.dynamicPage.upsert({
      where: { slug: "terms-and-conditions" },
      update: {},
      create: {
        title: "Terms & Conditions",
        slug: "terms-and-conditions",
        eyebrow: "Legal & Booking Policy",
        subtitle:
          "Clear guidelines covering 3-stage bKash milestone payments, date stock reservations, and AI Photo Cloud usage.",
        content: [
          "## 1. Booking & 3-Stage Milestone Payments",
          "Eventora reserves your selected event date and vendor service stock as soon as the **30% Booking Advance** is confirmed via bKash or verified office payment.",
          "- **Stage 1 (30% Advance):** Locks your date, stage, and service stock immediately.",
          "- **Stage 2 (50% Pre-Event):** Due 3–7 days prior to the event for catering and crew preparation.",
          "- **Stage 3 (20% Final Settlement):** Cleared on event day upon setup completion.",
          "",
          "## 2. Cancellation & Stock Release",
          "Hosts can cancel an active booking from their dashboard. Reserved date stock is released immediately for other celebrations, and paid installments remain recorded in the Eventora ledger for Admin settlement.",
          "",
          "## 3. AI Photo Finder Privacy",
          "Guest selfies used to search event galleries are processed in memory for facial matching and are **never permanently stored**.",
        ].join("\n"),
        metaTitle: "Terms & Conditions | Eventora Bangladesh",
        metaDescription:
          "Read Eventora's transparent booking terms, 3-stage bKash milestone rules, and AI photo privacy commitments.",
        isPublished: true,
      },
    });

    const privacyPage = await tx.dynamicPage.upsert({
      where: { slug: "privacy-and-biometric-policy" },
      update: {},
      create: {
        title: "Privacy & Biometric Security",
        slug: "privacy-and-biometric-policy",
        eyebrow: "Trust & Data Protection",
        subtitle:
          "How Eventora safeguards your family event galleries, bKash transaction records, and guest facial matching.",
        content: [
          "## Zero Permanent Selfie Storage",
          "When guests scan an event QR code and take a selfie, Eventora extracts a temporary mathematical vector to match photos in **0.18 seconds** and immediately discards the selfie image.",
          "",
          "## Host-Controlled Gallery Access",
          "Event galleries remain encrypted and accessible only via the host's private Event ID or QR standee.",
          "",
          "## Payment & Invoice Security",
          "All bKash Tokenized Checkout transactions and office receipts are verified server-side and stored with tamper-evident invoice numbers.",
        ].join("\n"),
        metaTitle: "Privacy & Biometric Security | Eventora Bangladesh",
        metaDescription:
          "Learn how Eventora protects wedding photos, biometric selfie matching, and customer booking data.",
        isPublished: true,
      },
    });

    const marketplace = await tx.footerSection.create({
      data: { title: "Marketplace", sortOrder: 1, isActive: true },
    });

    const platform = await tx.footerSection.create({
      data: { title: "Platform", sortOrder: 2, isActive: true },
    });

    await tx.footerLink.createMany({
      data: [
        { sectionId: marketplace.id, label: "Wedding Packages", customUrl: "/events/wedding", sortOrder: 1 },
        { sectionId: marketplace.id, label: "All Packages", customUrl: "/packages", sortOrder: 2 },
        { sectionId: marketplace.id, label: "Services Catalog", customUrl: "/services", sortOrder: 3 },
        { sectionId: marketplace.id, label: "Food & Catering", customUrl: "/food", sortOrder: 4 },
        { sectionId: marketplace.id, label: "Build Custom Event", customUrl: "/events/new", sortOrder: 5 },
        { sectionId: platform.id, label: "AI Photo Finder", customUrl: "/guest", sortOrder: 1 },
        { sectionId: platform.id, label: "Platform Guide", customUrl: "/guide", sortOrder: 2 },
        { sectionId: platform.id, label: "Event Journal", customUrl: "/blog", sortOrder: 3 },
        { sectionId: platform.id, label: "Terms & Conditions", pageId: termsPage.id, sortOrder: 4 },
        { sectionId: platform.id, label: "Privacy & Security", pageId: privacyPage.id, sortOrder: 5 },
      ],
    });
  });
}

const getPublishedPageBySlug = async (slug: string) => {
  const cleanSlug = normalizeSlug(slug);
  const page = await prisma.dynamicPage.findUnique({
    where: { slug: cleanSlug },
  });

  if (!page || !page.isPublished) {
    throw new AppError(httpStatus.NOT_FOUND, "Requested page not found");
  }

  const relatedPages = await prisma.dynamicPage.findMany({
    where: { isPublished: true, id: { not: page.id } },
    select: { id: true, title: true, slug: true, eyebrow: true },
    orderBy: { updatedAt: "desc" },
    take: 6,
  });

  return { page, relatedPages };
};

const getPublicFooter = async () => {
  await seedDefaultCmsIfEmpty();
  return prisma.footerSection.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: {
      links: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          page: {
            select: { id: true, title: true, slug: true, isPublished: true },
          },
        },
      },
    },
  });
};

const getAdminPages = async () => {
  await seedDefaultCmsIfEmpty();
  return prisma.dynamicPage.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      _count: { select: { footerLinks: true } },
    },
  });
};

const createDynamicPage = async (payload: {
  title: string;
  slug?: string;
  eyebrow?: string | null;
  subtitle?: string | null;
  content: string;
  coverImageUrl?: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  isPublished?: boolean;
}) => {
  const slug = normalizeSlug(payload.slug || payload.title);
  if (!slug || slug.length < 2) {
    throw new AppError(httpStatus.BAD_REQUEST, "A valid URL slug is required");
  }

  const existing = await prisma.dynamicPage.findUnique({ where: { slug } });
  if (existing) {
    throw new AppError(
      httpStatus.CONFLICT,
      `A page with slug "${slug}" already exists`
    );
  }

  return prisma.dynamicPage.create({
    data: {
      title: payload.title,
      slug,
      eyebrow: payload.eyebrow || null,
      subtitle: payload.subtitle || null,
      content: payload.content,
      coverImageUrl: payload.coverImageUrl || null,
      metaTitle: payload.metaTitle || null,
      metaDescription: payload.metaDescription || null,
      isPublished: payload.isPublished ?? true,
    },
  });
};

const updateDynamicPage = async (
  id: string,
  payload: Partial<{
    title: string;
    slug: string;
    eyebrow: string | null;
    subtitle: string | null;
    content: string;
    coverImageUrl: string | null;
    metaTitle: string | null;
    metaDescription: string | null;
    isPublished: boolean;
  }>
) => {
  const existing = await prisma.dynamicPage.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(httpStatus.NOT_FOUND, "Dynamic page not found");
  }

  let nextSlug = existing.slug;
  if (payload.slug !== undefined) {
    nextSlug = normalizeSlug(payload.slug);
    if (!nextSlug || nextSlug.length < 2) {
      throw new AppError(httpStatus.BAD_REQUEST, "Invalid page slug");
    }
    if (nextSlug !== existing.slug) {
      const conflict = await prisma.dynamicPage.findUnique({ where: { slug: nextSlug } });
      if (conflict) {
        throw new AppError(httpStatus.CONFLICT, `Slug "${nextSlug}" is already in use`);
      }
    }
  }

  return prisma.dynamicPage.update({
    where: { id },
    data: {
      ...(payload.title !== undefined && { title: payload.title }),
      ...(payload.slug !== undefined && { slug: nextSlug }),
      ...(payload.eyebrow !== undefined && { eyebrow: payload.eyebrow || null }),
      ...(payload.subtitle !== undefined && { subtitle: payload.subtitle || null }),
      ...(payload.content !== undefined && { content: payload.content }),
      ...(payload.coverImageUrl !== undefined && { coverImageUrl: payload.coverImageUrl || null }),
      ...(payload.metaTitle !== undefined && { metaTitle: payload.metaTitle || null }),
      ...(payload.metaDescription !== undefined && { metaDescription: payload.metaDescription || null }),
      ...(payload.isPublished !== undefined && { isPublished: payload.isPublished }),
    },
  });
};

const deleteDynamicPage = async (id: string) => {
  return prisma.dynamicPage.delete({ where: { id } });
};

const getAdminFooter = async () => {
  await seedDefaultCmsIfEmpty();
  return prisma.footerSection.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: {
      links: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          page: {
            select: { id: true, title: true, slug: true, isPublished: true },
          },
        },
      },
    },
  });
};

const createFooterSection = async (payload: {
  title: string;
  sortOrder?: number;
  isActive?: boolean;
}) => {
  const count = await prisma.footerSection.count();
  return prisma.footerSection.create({
    data: {
      title: payload.title,
      sortOrder: payload.sortOrder ?? count + 1,
      isActive: payload.isActive ?? true,
    },
    include: { links: true },
  });
};

const updateFooterSection = async (
  id: string,
  payload: Partial<{ title: string; sortOrder: number; isActive: boolean }>
) => {
  return prisma.footerSection.update({
    where: { id },
    data: payload,
    include: { links: true },
  });
};

const deleteFooterSection = async (id: string) => {
  return prisma.footerSection.delete({ where: { id } });
};

const createFooterLink = async (payload: {
  sectionId: string;
  label: string;
  pageId?: string | null;
  customUrl?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}) => {
  const section = await prisma.footerSection.findUnique({ where: { id: payload.sectionId } });
  if (!section) {
    throw new AppError(httpStatus.NOT_FOUND, "Footer section not found");
  }
  const linkCount = await prisma.footerLink.count({ where: { sectionId: payload.sectionId } });

  return prisma.footerLink.create({
    data: {
      sectionId: payload.sectionId,
      label: payload.label,
      pageId: payload.pageId || null,
      customUrl: payload.pageId ? null : payload.customUrl?.trim() || "/",
      sortOrder: payload.sortOrder ?? linkCount + 1,
      isActive: payload.isActive ?? true,
    },
    include: {
      page: { select: { id: true, title: true, slug: true, isPublished: true } },
    },
  });
};

const updateFooterLink = async (
  id: string,
  payload: Partial<{
    sectionId: string;
    label: string;
    pageId: string | null;
    customUrl: string | null;
    sortOrder: number;
    isActive: boolean;
  }>
) => {
  return prisma.footerLink.update({
    where: { id },
    data: {
      ...(payload.sectionId !== undefined && { sectionId: payload.sectionId }),
      ...(payload.label !== undefined && { label: payload.label }),
      ...(payload.pageId !== undefined && { pageId: payload.pageId || null }),
      ...(payload.customUrl !== undefined && { customUrl: payload.customUrl || null }),
      ...(payload.sortOrder !== undefined && { sortOrder: payload.sortOrder }),
      ...(payload.isActive !== undefined && { isActive: payload.isActive }),
    },
    include: {
      page: { select: { id: true, title: true, slug: true, isPublished: true } },
    },
  });
};

const deleteFooterLink = async (id: string) => {
  return prisma.footerLink.delete({ where: { id } });
};

export const CmsService = {
  getPublishedPageBySlug,
  getPublicFooter,
  getAdminPages,
  createDynamicPage,
  updateDynamicPage,
  deleteDynamicPage,
  getAdminFooter,
  createFooterSection,
  updateFooterSection,
  deleteFooterSection,
  createFooterLink,
  updateFooterLink,
  deleteFooterLink,
};
