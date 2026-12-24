import express from "express";
import upload from "../config/multer.config.js";
import {authenticateToken} from "../middleware/auth.middleware.js";
import {
  aiLimiter,
  uploadLimiter,
} from "../middleware/rateLimiter.middleware.js";
import {checkAIQuota} from "../middleware/aiUsageTracker.middleware.js";
import {
  checkSubscription,
  checkUsageLimit,
  checkResumeActionAccess,
  checkResumeSubscriptionAccess,
  checkTemplateAccess,
} from "../middleware/subscription.middleware.js";
import {
  validateResumeCreate,
  validateResumeUpdate,
  validateResumeId,
  validateContentEnhance,
  validateSkillsCategorize,
  validateAchievementsSegregation,
  validateCustomSectionProcessing,
  validateFileUpload,
} from "../middleware/validation.middleware.js";
import {
  uploadResume,
  enhanceContent,
  generateSummary,
  saveResume,
  updateResume,
  getResumes,
  getResumeById,
  deleteResume,
  categorizeSkills,
  segregateAchievements,
  processCustomSection,
  trackDownload,
  exportResumePdf,
  getPdfSession,
  getPublicTemplates,
  tailorResume,
  compressResume,
  getBulletRewrites,
} from "../controllers/resume.controller.js";

const router = express.Router();

// Public route - Fetch active templates with dynamic SEO & ratings
router.get("/templates/public", getPublicTemplates);

// Protected routes - require authentication for resume upload and processing
router.post(
  "/upload",
  authenticateToken,
  checkSubscription,
  checkUsageLimit("aiResumeExtractionsPerDay"),
  uploadLimiter, // Rate limit file uploads
  upload.single("resume"),
  validateFileUpload,
  uploadResume
);

// Protected routes - enhance content (requires authentication + AI rate limiting + quota check)
router.post(
  "/enhance",
  authenticateToken,
  checkSubscription,
  checkResumeSubscriptionAccess, // NEW: Check if resume's subscription is active
  checkUsageLimit("aiGenerationsPerMonth"),
  aiLimiter,
  checkAIQuota,
  validateContentEnhance,
  enhanceContent
);

// Protected routes - generate summary (requires authentication + AI rate limiting + quota check)
router.post(
  "/generate-summary",
  authenticateToken,
  checkSubscription,
  checkResumeSubscriptionAccess, // NEW: Check if resume's subscription is active
  checkUsageLimit("aiGenerationsPerMonth"),
  aiLimiter,
  checkAIQuota,
  validateContentEnhance,
  generateSummary
);

// Protected routes - categorize skills with AI (requires authentication + AI rate limiting + quota check)
// NOTE: No resumeId check needed - this is text processing only, can be used for new resumes
router.post(
  "/categorize-skills",
  authenticateToken,
  checkSubscription,
  // checkResumeSubscriptionAccess removed - not needed for text-only processing
  checkUsageLimit("aiGenerationsPerMonth"),
  aiLimiter,
  checkAIQuota,
  validateSkillsCategorize,
  categorizeSkills
);

// Protected routes - segregate achievements with AI (requires authentication + AI rate limiting + quota check)
router.post(
  "/segregate-achievements",
  authenticateToken,
  checkSubscription,
  checkResumeSubscriptionAccess, // NEW: Check if resume's subscription is active
  checkUsageLimit("aiGenerationsPerMonth"),
  aiLimiter,
  checkAIQuota,
  validateAchievementsSegregation,
  segregateAchievements
);

// Protected routes - tailor resume to job description with AI
router.post(
  "/tailor",
  authenticateToken,
  checkSubscription,
  checkUsageLimit("aiGenerationsPerMonth"),
  aiLimiter,
  checkAIQuota,
  tailorResume
);

// Protected routes - compress resume to 1 page with AI
router.post(
  "/compress",
  authenticateToken,
  checkSubscription,
  checkUsageLimit("aiGenerationsPerMonth"),
  aiLimiter,
  checkAIQuota,
  compressResume
);

// Protected routes - generate 3 tailored variations of bullet/summary with AI
router.post(
  "/bullet-rewrites",
  authenticateToken,
  checkSubscription,
  checkUsageLimit("aiGenerationsPerMonth"),
  aiLimiter,
  checkAIQuota,
  getBulletRewrites
);


// Protected routes - process custom section with AI (requires authentication + AI rate limiting + quota check)
router.post(
  "/process-custom-section",
  authenticateToken,
  checkSubscription,
  checkResumeSubscriptionAccess, // NEW: Check if resume's subscription is active
  checkUsageLimit("aiGenerationsPerMonth"),
  aiLimiter,
  checkAIQuota,
  validateCustomSectionProcessing,
  processCustomSection
);

// Protected routes - require authentication
router.post(
  "/save",
  authenticateToken,
  checkSubscription,
  checkUsageLimit("resumesPerMonth"),
  validateResumeCreate,
  saveResume
);

// Track resume download (before download happens on frontend)
router.post(
  "/track-download",
  authenticateToken,
  checkSubscription,
  checkResumeActionAccess("download"),
  checkTemplateAccess,
  checkUsageLimit("resumeDownloadsPerMonth"),
  trackDownload
);

router.post(
  "/export-pdf",
  authenticateToken,
  checkSubscription,
  checkResumeActionAccess("download"),
  checkTemplateAccess,
  checkUsageLimit("resumeDownloadsPerMonth"),
  exportResumePdf
);

router.get("/pdf-session/:token", getPdfSession);

router.put(
  "/:id",
  authenticateToken,
  checkSubscription,
  checkResumeActionAccess("edit"),
  validateResumeUpdate,
  updateResume
);
router.get("/list", authenticateToken, checkSubscription, getResumes);
router.get("/:id", authenticateToken, checkSubscription, validateResumeId, getResumeById);
router.delete("/:id", authenticateToken, validateResumeId, deleteResume);

export default router;
