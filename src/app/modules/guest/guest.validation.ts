import { z } from "zod";

export const guestGroupEnum = z.enum([
  "BRIDE_SIDE",
  "GROOM_SIDE",
  "FAMILY",
  "FRIENDS",
  "VIP",
  "CORPORATE",
  "OTHER",
]);

export const guestRsvpStatusEnum = z.enum([
  "INVITED",
  "CONFIRMED",
  "MAYBE",
  "DECLINED",
]);

export const publicRsvpStatusEnum = z.enum(["CONFIRMED", "MAYBE", "DECLINED"]);

const optionalNullableString = (max = 200) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v));

const guestEntrySchema = z.object({
  name: z.string().trim().min(1, "Guest name is required").max(120),
  phone: optionalNullableString(30),
  email: z
    .string()
    .trim()
    .email("Invalid email address")
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  group: guestGroupEnum.optional().default("FRIENDS"),
  isVip: z.boolean().optional().default(false),
  partySize: z.coerce.number().int().min(1).max(50).optional().default(1),
  rsvpStatus: guestRsvpStatusEnum.optional().default("INVITED"),
  mealPreference: optionalNullableString(80),
  tableNumber: optionalNullableString(30),
  notes: optionalNullableString(500),
});

export const createGuestSchema = guestEntrySchema;

export const bulkImportGuestsSchema = z.object({
  guests: z
    .array(guestEntrySchema)
    .min(1, "Provide at least one guest to import")
    .max(500, "Maximum 500 guests can be imported at once"),
});

export const updateGuestSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: optionalNullableString(30),
  email: z
    .string()
    .trim()
    .email("Invalid email address")
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  group: guestGroupEnum.optional(),
  isVip: z.boolean().optional(),
  partySize: z.coerce.number().int().min(1).max(50).optional(),
  rsvpStatus: guestRsvpStatusEnum.optional(),
  mealPreference: optionalNullableString(80),
  tableNumber: optionalNullableString(30),
  notes: optionalNullableString(500),
  invitedAt: z.string().datetime().optional().nullable(),
});

export const checkInGuestSchema = z
  .object({
    guestId: z.string().trim().min(1).optional(),
    passCode: z.string().trim().min(1).max(200).optional(),
    checkedInCount: z.coerce.number().int().min(1).max(50).optional(),
    undo: z.boolean().optional().default(false),
  })
  .refine((data) => Boolean(data.guestId || data.passCode), {
    message: "Provide either guestId or passCode to check in",
  });

export const syncGuestCountSchema = z.object({
  mode: z
    .enum(["CONFIRMED", "CONFIRMED_AND_MAYBE"])
    .optional()
    .default("CONFIRMED"),
});

export const publicRsvpSchema = z.object({
  inviteToken: optionalNullableString(120),
  name: z.string().trim().min(1, "Please enter your full name").max(120),
  phone: z.string().trim().min(5, "Please enter a valid phone number").max(30),
  email: z
    .string()
    .trim()
    .email("Invalid email address")
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  rsvpStatus: publicRsvpStatusEnum,
  partySize: z.coerce.number().int().min(1).max(50).optional().default(1),
  mealPreference: optionalNullableString(80),
  notes: optionalNullableString(500),
});

export const updateEventGuestSettingsSchema = z.object({
  rsvpEnabled: z.boolean().optional(),
  isGalleryPublic: z.boolean().optional(),
});

export const GuestValidation = {
  createGuestSchema,
  bulkImportGuestsSchema,
  updateGuestSchema,
  checkInGuestSchema,
  syncGuestCountSchema,
  publicRsvpSchema,
  updateEventGuestSettingsSchema,
};
