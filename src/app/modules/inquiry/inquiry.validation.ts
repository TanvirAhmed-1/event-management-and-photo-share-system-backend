import { z } from "zod";

export const createInquirySchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(100),
  phone: z.string().trim().min(6, "Valid phone number is required").max(30),
  email: z.string().trim().email().optional().or(z.literal("")),
  eventType: z.string().trim().max(80).optional(),
  eventDate: z.string().trim().optional(),
  guestCount: z.coerce.number().int().min(1).max(20000).optional(),
  budget: z.string().trim().max(80).optional(),
  packageName: z.string().trim().max(120).optional(),
  message: z.string().trim().min(5, "Please provide brief details about your event").max(1500),
});

export const updateInquirySchema = z.object({
  status: z.enum(["NEW", "CONTACTED", "CONVERTED", "CLOSED"]).optional(),
  adminNotes: z.string().trim().max(1500).optional().nullable(),
});
