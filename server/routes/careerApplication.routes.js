import express from "express";
import { authenticateToken } from "../middleware/auth.middleware.js";
import { contactLimiter } from "../middleware/rateLimiter.middleware.js";
import { isAdmin } from "../middleware/admin.middleware.js";
import { isAdmin } from "../middleware/admin.middleware.js";
import {
  submitApplication,
  getAllApplications,
  getApplicationById,
  updateApplicationStatus,
  addFounderNote,
  updateApplicationRating,
  deleteApplication,
} from "../controllers/careerApplication.controller.js";

const router = express.Router();

// Public submission route (rate limited to prevent spam)
router.post("/submit", contactLimiter, submitApplication);

// Admin dashboard routes (admin role required)
router.use(authenticateToken, isAdmin);
router.get("/", getAllApplications);
router.get("/:id", getApplicationById);
router.patch("/:id/status", updateApplicationStatus);
router.patch("/:id/notes", addFounderNote);
router.patch("/:id/rating", updateApplicationRating);
router.delete("/:id", deleteApplication);

export default router;
