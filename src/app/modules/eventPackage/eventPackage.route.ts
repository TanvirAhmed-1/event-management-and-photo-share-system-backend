import { Router } from "express";
import auth from "../../middlewares/auth";
import validateData from "../../middlewares/validateData";
import { EventPackageController } from "./eventPackage.controller";
import { EventPackageValidation } from "./eventPackage.validation";

const router = Router();

router.get("/", EventPackageController.getAllEventPackages);
router.get("/:id", EventPackageController.getEventPackageById);

router.post(
  "/",
  auth("ADMIN", "SUPER_ADMIN"),
  validateData(EventPackageValidation.createEventPackageSchema),
  EventPackageController.createEventPackage
);

router.patch(
  "/:id",
  auth("ADMIN", "SUPER_ADMIN"),
  validateData(EventPackageValidation.updateEventPackageSchema),
  EventPackageController.updateEventPackage
);

router.patch(
  "/:id/toggle-active",
  auth("ADMIN", "SUPER_ADMIN"),
  EventPackageController.toggleActiveEventPackage
);

router.delete(
  "/:id",
  auth("ADMIN", "SUPER_ADMIN"),
  EventPackageController.deleteEventPackage
);

export const EventPackageRoutes = router;
