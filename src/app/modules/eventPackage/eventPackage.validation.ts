import { z } from "zod";

const imageUrlOrPath = z
  .string()
  .refine(
    (val) => !val || val.startsWith("http://") || val.startsWith("https://") || val.startsWith("/"),
    "Invalid image URL or path"
  )
  .optional()
  .nullable();

const createEventPackageSchema = z.object({
  name: z.string({ required_error: "Package name is required" }).min(2),
  slug: z.string().optional(),
  subtitle: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  coverImage: imageUrlOrPath,
  badge: z.string().optional().nullable(),
  eventTypeId: z.string({ required_error: "Event Type is required" }).uuid("Invalid eventTypeId"),
  basePrice: z.number({ required_error: "Base price is required" }).nonnegative(),
  pricePerPerson: z.number().nonnegative().optional().default(0),
  includedGuests: z.number().int().nonnegative().optional().default(100),
  minGuests: z.number().int().positive().optional().default(20),
  maxGuests: z.number().int().positive().optional().nullable(),
  features: z.array(z.string()).optional().default([]),
  includedServiceIds: z.array(z.string()).optional().default([]),
  includedFoodItemIds: z.array(z.string()).optional().default([]),
  includesAiPhotoShare: z.boolean().optional().default(true),
  aiStorageLimitMB: z.number().positive().optional().default(5000),
  isFeatured: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
  displayOrder: z.number().int().optional().default(0),
});

const updateEventPackageSchema = createEventPackageSchema.partial();

export const EventPackageValidation = {
  createEventPackageSchema,
  updateEventPackageSchema,
};
