import { z } from "zod";

const imageUrlOrPath = z
  .string()
  .refine(
    (val) => !val || val.startsWith("http://") || val.startsWith("https://") || val.startsWith("/"),
    "Invalid image URL or path"
  )
  .optional()
  .nullable();

const serviceSelectionItemSchema = z.object({
  serviceId: z.string().uuid("Invalid serviceId"),
  packageId: z.string().uuid().optional().nullable(),
  vendorId: z.string().uuid().optional().nullable(),
  quantity: z.number().int().positive().optional(),
  hours: z.number().int().positive().optional(),
  days: z.number().int().positive().optional(),
  includeAiAddon: z.boolean().optional(),
  notes: z.string().optional(),
});

const foodSelectionItemSchema = z.object({
  foodItemId: z.string().uuid().optional().nullable(),
  foodPackageId: z.string().uuid().optional().nullable(),
  quantity: z.number().int().positive().optional().nullable(),
});

const createEventSchema = z.object({
  title: z.string({ required_error: "Event title is required" }).min(2),
  coverImage: imageUrlOrPath,
  eventTypeId: z.string().uuid("Invalid eventTypeId").optional(),
  bookingMode: z.enum(["PACKAGE", "CUSTOM"]).optional(),
  eventPackageId: z.string().uuid("Invalid eventPackageId").optional().nullable(),
  eventDate: z.string().optional(),
  eventTime: z.string().optional(),
  venue: z.string().optional(),
  guestCount: z.number().int().positive().optional(),
  description: z.string().optional(),
  additionalRequirements: z.string().optional(),
  customFieldValues: z.record(z.any()).optional(),
  services: z.array(serviceSelectionItemSchema).optional(),
  foods: z.array(foodSelectionItemSchema).optional(),
  autoConfirm: z.boolean().optional(),
});

const updateEventDetailsSchema = z.object({
  title: z.string().min(2).optional(),
  coverImage: imageUrlOrPath,
  eventTypeId: z.string().uuid().optional(),
  bookingMode: z.enum(["PACKAGE", "CUSTOM"]).optional(),
  eventPackageId: z.string().uuid().optional().nullable(),
  eventDate: z.string().optional(),
  eventTime: z.string().optional(),
  venue: z.string().optional(),
  guestCount: z.number().int().positive().optional(),
  description: z.string().optional(),
  additionalRequirements: z.string().optional(),
  customFieldValues: z.record(z.any()).optional(),
  services: z.array(serviceSelectionItemSchema).optional(),
  foods: z.array(foodSelectionItemSchema).optional(),
});

const selectServicesSchema = z.object({
  services: z.array(serviceSelectionItemSchema),
});

const selectFoodSchema = z.object({
  foods: z.array(foodSelectionItemSchema),
});

const updateGuestCountSchema = z.object({
  guestCount: z.number({ required_error: "guestCount is required" }).int().positive(),
});

const confirmEventSchema = z.object({
  expectedGrandTotal: z.number().nonnegative().optional().or(z.string().optional()),
});

export const EventValidation = {
  createEventSchema,
  updateEventDetailsSchema,
  selectServicesSchema,
  selectFoodSchema,
  updateGuestCountSchema,
  confirmEventSchema,
};
