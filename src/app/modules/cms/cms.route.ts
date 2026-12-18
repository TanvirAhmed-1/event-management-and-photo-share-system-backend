import { Router } from "express";
import auth from "../../middlewares/auth";
import validateData from "../../middlewares/validateData";
import { CmsController } from "./cms.controller";
import {
  createDynamicPageSchema,
  createFooterLinkSchema,
  createFooterSectionSchema,
  updateDynamicPageSchema,
  updateFooterLinkSchema,
  updateFooterSectionSchema,
} from "./cms.validation";

const router = Router();

// Public routes
router.get("/pages/:slug", CmsController.getPublishedPageBySlug);
router.get("/footer", CmsController.getPublicFooter);

// Admin Dynamic Pages CRUD
router.get("/admin/pages", auth("SUPER_ADMIN", "ADMIN"), CmsController.getAdminPages);
router.post(
  "/admin/pages",
  auth("SUPER_ADMIN", "ADMIN"),
  validateData(createDynamicPageSchema),
  CmsController.createDynamicPage
);
router.patch(
  "/admin/pages/:id",
  auth("SUPER_ADMIN", "ADMIN"),
  validateData(updateDynamicPageSchema),
  CmsController.updateDynamicPage
);
router.delete("/admin/pages/:id", auth("SUPER_ADMIN", "ADMIN"), CmsController.deleteDynamicPage);

// Admin Footer Sections & Tagged Page Links CRUD
router.get("/admin/footer", auth("SUPER_ADMIN", "ADMIN"), CmsController.getAdminFooter);
router.post(
  "/admin/footer/sections",
  auth("SUPER_ADMIN", "ADMIN"),
  validateData(createFooterSectionSchema),
  CmsController.createFooterSection
);
router.patch(
  "/admin/footer/sections/:id",
  auth("SUPER_ADMIN", "ADMIN"),
  validateData(updateFooterSectionSchema),
  CmsController.updateFooterSection
);
router.delete(
  "/admin/footer/sections/:id",
  auth("SUPER_ADMIN", "ADMIN"),
  CmsController.deleteFooterSection
);

router.post(
  "/admin/footer/links",
  auth("SUPER_ADMIN", "ADMIN"),
  validateData(createFooterLinkSchema),
  CmsController.createFooterLink
);
router.patch(
  "/admin/footer/links/:id",
  auth("SUPER_ADMIN", "ADMIN"),
  validateData(updateFooterLinkSchema),
  CmsController.updateFooterLink
);
router.delete(
  "/admin/footer/links/:id",
  auth("SUPER_ADMIN", "ADMIN"),
  CmsController.deleteFooterLink
);

export const CmsRoutes = router;
