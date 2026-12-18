import { z } from "zod";

export const createDynamicPageSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(160),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .optional(),
  eyebrow: z.string().trim().max(80).optional().nullable(),
  subtitle: z.string().trim().max(400).optional().nullable(),
  content: z.string().trim().min(10, "Page content must be at least 10 characters"),
  coverImageUrl: z.string().trim().max(500).optional().nullable(),
  metaTitle: z.string().trim().max(160).optional().nullable(),
  metaDescription: z.string().trim().max(320).optional().nullable(),
  isPublished: z.boolean().optional(),
});

export const updateDynamicPageSchema = createDynamicPageSchema.partial();

export const createFooterSectionSchema = z.object({
  title: z.string().trim().min(1, "Section title is required").max(80),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

export const updateFooterSectionSchema = createFooterSectionSchema.partial();

export const createFooterLinkSchema = z
  .object({
    sectionId: z.string().uuid("Valid footer section is required"),
    label: z.string().trim().min(1, "Link label is required").max(80),
    pageId: z.string().uuid().optional().nullable(),
    customUrl: z.string().trim().max(300).optional().nullable(),
    sortOrder: z.number().int().min(0).max(999).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.pageId) || Boolean(data.customUrl?.trim()), {
    message: "Either a dynamic page or a custom URL must be provided",
  });

export const updateFooterLinkSchema = z.object({
  sectionId: z.string().uuid().optional(),
  label: z.string().trim().min(1).max(80).optional(),
  pageId: z.string().uuid().optional().nullable(),
  customUrl: z.string().trim().max(300).optional().nullable(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});
