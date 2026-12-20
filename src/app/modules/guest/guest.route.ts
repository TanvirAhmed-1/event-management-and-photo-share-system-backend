import { Router } from "express";
import rateLimit from "express-rate-limit";
import auth from "../../middlewares/auth";
import validateData from "../../middlewares/validateData";
import { ALL_AUTHENTICATED_ROLES } from "../../constants/roles";
import { GuestController } from "./guest.controller";
import { GuestValidation } from "./guest.validation";

const router = Router();

const publicRsvpLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many RSVP requests. Please wait a minute and try again.",
  },
});

// Public guest-facing event lookup & RSVP submission
router.get(
  "/public/event/:eventId",
  publicRsvpLimiter,
  GuestController.getPublicEventInfo
);
router.post(
  "/public/event/:eventId/rsvp",
  publicRsvpLimiter,
  validateData(GuestValidation.publicRsvpSchema),
  GuestController.submitPublicRsvp
);

// Host / Admin authenticated Guest Management & Check-In
router.get(
  "/event/:eventId",
  auth(...ALL_AUTHENTICATED_ROLES),
  GuestController.getEventGuests
);
router.post(
  "/event/:eventId",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(GuestValidation.createGuestSchema),
  GuestController.createGuest
);
router.post(
  "/event/:eventId/bulk-import",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(GuestValidation.bulkImportGuestsSchema),
  GuestController.bulkImportGuests
);
router.post(
  "/event/:eventId/check-in",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(GuestValidation.checkInGuestSchema),
  GuestController.checkInGuest
);
router.post(
  "/event/:eventId/sync-guest-count",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(GuestValidation.syncGuestCountSchema),
  GuestController.syncGuestCount
);
router.patch(
  "/event/:eventId/settings",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(GuestValidation.updateEventGuestSettingsSchema),
  GuestController.updateEventGuestSettings
);

router.patch(
  "/:guestId",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(GuestValidation.updateGuestSchema),
  GuestController.updateGuest
);
router.delete(
  "/:guestId",
  auth(...ALL_AUTHENTICATED_ROLES),
  GuestController.deleteGuest
);

export const GuestRoutes = router;
