import express from "express";
import multer from "multer";
import {
  analyzeResume,
  calculateMatchScore,
  analyzeSkills,
} from "../controllers/ats.controller.js";
import {authenticateToken} from "../middleware/auth.middleware.js";
import {
  aiLimiter,
  resumeCheckLimiter,
  uploadLimiter,
} from "../middleware/rateLimiter.middleware.js";
import {checkAIQuota} from "../middleware/aiUsageTracker.middleware.js";
import { checkSubscription, checkUsageLimit, trackUsage } from "../middleware/subscription.middleware.js";
import { loadTailoringScan, tailorScannedResume } from "../controllers/atsTailoring.controller.js";
import { quickCheck, receiveResume } from "../controllers/resumeCheck.controller.js";
import { getATSAnalysis, listATSAnalyses } from "../controllers/atsHistory.controller.js";

const router = express.Router();

router.post("/quick-check", resumeCheckLimiter, receiveResume, quickCheck);

router.get("/history", authenticateToken, listATSAnalyses);
router.get("/history/:id", authenticateToken, getATSAnalysis);

// Configure multer for file upload (store in memory)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    if (
      file.mimetype === "application/pdf" ||
      file.mimetype ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF and DOCX files are allowed"));
    }
  },
});

// Analyze resume against job description (AI-powered + file upload + quota check)
router.post(
  "/analyze-resume",
  authenticateToken,
  checkSubscription,
  checkUsageLimit("atsScansPerMonth"),
  aiLimiter,
  checkAIQuota,
  trackUsage("ats"),
  upload.single("resumeFile"),
  (req, res, next) => req.file ? uploadLimiter(req, res, next) : next(),
  analyzeResume
);

router.post(
  "/tailor-resume",
  authenticateToken,
  aiLimiter,
  loadTailoringScan,
  checkSubscription,
  checkUsageLimit("aiGenerationsPerMonth"),
  checkAIQuota,
  tailorScannedResume
);

// Calculate match score between resume data and job description
router.post(
  "/match-score",
  authenticateToken,
  aiLimiter,
  checkAIQuota,
  calculateMatchScore
);

// Analyze skills from resume data
router.post(
  "/analyze-skills",
  authenticateToken,
  aiLimiter,
  checkAIQuota,
  analyzeSkills
);

export default router;
