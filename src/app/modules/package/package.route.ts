import auth from "../../middlewares/auth";
import { ADMIN_ROLES } from "../../constants/roles";
import { Router } from "express";
import { PackageController } from "./package.controller";

const router = Router();

router.get("/", PackageController.getAllPackages);
router.post("/", auth(...ADMIN_ROLES), PackageController.createPackage);
router.patch("/:id", auth(...ADMIN_ROLES), PackageController.updatePackage);
router.delete("/:id", auth(...ADMIN_ROLES), PackageController.deletePackage);

export const PackageRoutes = router;
