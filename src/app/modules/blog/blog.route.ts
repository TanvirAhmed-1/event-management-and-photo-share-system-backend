import { Router } from "express";
import auth from "../../middlewares/auth";
import { ADMIN_ROLES } from "../../constants/roles";
import validateData from "../../middlewares/validateData";
import { BlogController } from "./blog.controller";
import { BlogValidation } from "./blog.validation";

const router = Router();

// Public
router.get("/", BlogController.getAllBlogs);
router.get("/:slug", BlogController.getBlogBySlug);

// Admin Management
router.post(
  "/",
  auth(...ADMIN_ROLES),
  validateData(BlogValidation.createBlogSchema),
  BlogController.createBlog
);

router.patch(
  "/:id",
  auth(...ADMIN_ROLES),
  validateData(BlogValidation.updateBlogSchema),
  BlogController.updateBlog
);

router.patch(
  "/:id/toggle-publish",
  auth(...ADMIN_ROLES),
  BlogController.togglePublishBlog
);

router.delete("/:id", auth(...ADMIN_ROLES), BlogController.deleteBlog);

export const BlogRoutes = router;
