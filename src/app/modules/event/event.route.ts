import { Router } from "express";
import { EventController } from "./event.controller";
import auth from "../../middlewares/auth";
import { ADMIN_ROLES, ALL_AUTHENTICATED_ROLES } from "../../constants/roles";
import validateData from "../../middlewares/validateData";
import { EventValidation } from "./event.validation";

const router = Router();

// 1. Basic CRUD & Listing
router.post(
  "/custom-create",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(EventValidation.customCreateEventSchema),
  EventController.customCreateEvent
);

router.post(
  "/",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(EventValidation.createEventSchema),
  EventController.createEvent
);
router.get("/availability", EventController.getDateAvailabilitySummary);
router.get("/public-galleries", EventController.getPublicGalleries);
router.get("/", auth(...ALL_AUTHENTICATED_ROLES), EventController.getAllEvents);
router.get("/:id", auth(...ALL_AUTHENTICATED_ROLES), EventController.getEventById);
router.patch("/:id/gallery-pin", auth(...ALL_AUTHENTICATED_ROLES), EventController.updateGalleryPin);

// 2. Wizard & Planning Step Endpoints
router.patch(
  "/:id",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(EventValidation.updateEventDetailsSchema),
  EventController.updateEventDetails
);

router.put(
  "/:id/services",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(EventValidation.selectServicesSchema),
  EventController.selectServices
);

router.put(
  "/:id/food",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(EventValidation.selectFoodSchema),
  EventController.selectFood
);

router.get("/:id/budget-preview", auth(...ALL_AUTHENTICATED_ROLES), EventController.previewEventBudget);

router.post(
  "/:id/confirm",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(EventValidation.confirmEventSchema),
  EventController.confirmEvent
);

router.patch(
  "/:id/guest-count",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(EventValidation.updateGuestCountSchema),
  EventController.updateGuestCount
);

// 3. Cancellation, Deletion & Admin Controls
router.post(
  "/:id/cancel",
  auth(...ALL_AUTHENTICATED_ROLES),
  validateData(EventValidation.cancelEventSchema),
  EventController.cancelEvent
);
router.delete("/:id", auth(...ALL_AUTHENTICATED_ROLES), EventController.deleteEvent);
router.patch("/admin/events/:id/toggle-active", auth(...ADMIN_ROLES), EventController.toggleEventActiveAdmin);
router.patch("/admin/events/:id/status", auth(...ADMIN_ROLES), EventController.updateEventStatusAdmin);

export const EventRoutes = router;
