import logger from "../utils/logger.js";
import User from "../models/User.model.js";
import Subscription from "../models/Subscription.model.js";
import TPO from "../models/TPO.model.js";
import Institution from "../models/Institution.model.js";
import { campusAccessError } from "../utils/campusSubscription.js";
import { attachCampusPlan, campusPlanOf, campusPlanSummary } from "../services/campusEntitlement.service.js";
import { resumePromoPlan } from "../services/promoCampaign.service.js";
import { describePromoLimits, planLengthInDays, promoCap } from "../config/plans.js";
import { getPromoPeriod } from "../utils/planPeriod.js";

const ACTIVE_TIERS = ["free", "one-time", "pro"];
const ACTION_FIELD_MAP = {
  edit: "canEdit",
  download: "canDownload",
  ai: "canUseAI",
  view: "canView",
};

/**
 * Subscription Middleware
 * Handles subscription checks, usage limits, and tracking
 */

/**
 * Check if user has an active subscription
 * Attaches subscription info to req.user
 */
export async function checkSubscription(req, res, next) {
  try {
    // Get userId from JWT payload (set by authenticateToken middleware)
    const userId = req.user.userId || req.user._id;

    console.log("🔍 checkSubscription middleware:");
    console.log("  - userId:", userId);
    console.log("  - req.user:", JSON.stringify(req.user, null, 2));

    const isOfficer = req.user?.role === "tpo" || req.user?.userType === "tpo";
    const user = (isOfficer && await TPO.findById(userId)) || await User.findById(userId);
    if (user?.role === "tpo") {
      const campus = await Institution.findById(user.institutionId).lean();
      const denied = campusAccessError(campus);
      if (denied) return res.status(403).json(denied);
      if (user.status === "disabled") return res.status(403).json({ message: "TPO account disabled." });
      req.institution = campus;
      req.user = user;
      req.user.isTpo = true;
      // The dedicated TPO collection has no consumer subscription document.
      if (user instanceof TPO) {
        const plan = campus.campusSubscription;
        user.subscription = {
          tier: "campus", plan: plan?.plan ?? "campus", status: "active",
          startDate: plan?.startDate ?? user.createdAt, endDate: plan?.endDate ?? null,
          autoRenew: false, hasActiveSubscription: true,
          features: { canEdit: true, canDownload: true, canUseAI: true, canView: true },
        };
        user.getUsageLimit = () => Infinity;
        user.hasReachedLimit = () => false;
        user.isPremiumUser = () => true;
        user.canAccessFeature = () => true;
      }
      return next();
    }
    if (!user) {
      logger.error("User not found during subscription check", null, {}, "SUBSCRIPTION");
      return res.status(404).json({
        error: "User not found",
        message: "Your account could not be found. Please contact support.",
      });
    }

    if (user.role === "admin") {
      req.user = user;
      return next();
    }

    await Subscription.updateMany(
      {
        userId,
        status: "active",
        endDate: {$lte: new Date()},
      },
      {$set: {status: "expired", autoRenew: false}}
    );

    if (!ACTIVE_TIERS.includes(user.subscription?.tier)) {
      user.subscription.tier = "free";
      user.subscription.plan = "free";
      user.subscription.status = "active";
      user.subscription.endDate = undefined;
      user.subscription.autoRenew = false;
      await user.save();
    }

    // Check subscription status and expiry
    await user.checkSubscriptionExpiry();
    // A college offer that is still running takes over again once a paid plan ends.
    await resumePromoPlan(user);

    // Check if daily usage needs to be reset (for job matches and AI extractions)
    const now = new Date();
    const lastReset = user.usage.lastDailyReset;

    if (lastReset) {
      const hoursSinceReset = (now - new Date(lastReset)) / (1000 * 60 * 60);
      // Reset if more than 24 hours have passed
      if (hoursSinceReset >= 24) {
        console.log("🔄 Resetting daily usage counters for user:", user.email);
        await user.resetDailyUsage();
      }
    } else {
      // First time - initialize the reset date
      user.usage.lastDailyReset = now;
      await user.save();
    }

    await resetMonthlyUsageIfDue(user, now);
    // Students linked to a campus on an active plan or trial get campus limits.
    await attachCampusPlan(user, now);

    // Attach updated user to request
    req.user = user;

    console.log("✅ Subscription check passed for:", user.email);
    console.log("  - Tier:", user.subscription?.tier || "free");
    console.log("  - Status:", user.subscription?.status || "N/A");

    next();
  } catch (error) {
    logger.error("Subscription check error", error, {}, "SUBSCRIPTION");
    res.status(500).json({
      error: "Subscription check failed",
      message: "Failed to check subscription status. Please try again.",
    });
  }
}

/**
 * Monthly counters reset at the start of each calendar month (UTC).
 * One-time purchases are scoped to their 21-day window instead; payment resets them.
 * College offers count from the day the plan started.
 */
export async function resetMonthlyUsageIfDue(user, now = new Date()) {
  if (user.subscription?.tier === "one-time") return false;
  const last = user.usage?.lastResetDate;
  if (!last) {
    user.usage.lastResetDate = now;
    await user.save();
    return false;
  }
  const lastReset = new Date(last);
  const promoPeriod = getPromoPeriod(user, now);
  const newMonth = promoPeriod
    ? lastReset < promoPeriod.startsAt
    : now.getUTCFullYear() * 12 + now.getUTCMonth() >
      lastReset.getUTCFullYear() * 12 + lastReset.getUTCMonth();
  if (!newMonth) return false;
  await user.resetMonthlyUsage();
  return true;
}

/**
 * Check if user has reached usage limit for a specific feature
 * @param {string} limitType - Type of limit to check (resumes, atsScans, jobMatches, coverLetters)
 */
const named = (name, fn) => Object.defineProperty(fn, "name", {value: name});

export function checkUsageLimit(limitType) {
  return named(`checkUsageLimit:${limitType}`, async (req, res, next) => {
    try {
      const user = req.user;

      if (!user) {
        logger.error("Usage limit check failed: user not authenticated", null, {}, "SUBSCRIPTION");
        return res.status(401).json({
          error: "Authentication required",
          message: "Please log in to use this feature",
        });
      }

      // Admin and TPO users have unlimited access to all features
      if (user.role === "admin" || user.role === "tpo" || user.isTpo) {
        console.log(`✅ Staff/TPO user ${user._id} - usage limit check bypassed for ${limitType}`);
        return next();
      }

      // Map limitType to actual usage field
      const usageFieldMap = {
        resumesPerMonth: "resumesThisMonth",
        resumeDownloadsPerMonth: "resumesDownloadedThisMonth",
        atsScansPerMonth: "atsScansThisMonth",
        jobMatchesPerDay: "jobMatchesToday",
        coverLettersPerMonth: "coverLettersThisMonth",
        aiGenerationsPerMonth: "aiGenerationsThisMonth",
        aiResumeExtractionsPerDay: "aiResumeExtractionsToday",
      };

      const usageField = usageFieldMap[limitType];
      const actualUsage = user.usage?.[usageField] || 0;
      const usageLimit = user.getUsageLimit(limitType);
      const hasReached = user.hasReachedLimit(limitType);

      console.log(`🔍 Checking usage limit for ${limitType}:`, {
        userId: user._id,
        tier: user.subscription?.tier || "free",
        usageField: usageField,
        actualUsage: actualUsage,
        limit: usageLimit,
        hasReached: hasReached,
        comparison: `${actualUsage} >= ${usageLimit} = ${hasReached}`,
        rawUsageObject: user.usage, // Show full usage object for debugging
      });

      // Check if limit reached
      if (hasReached) {
        const limit = user.getUsageLimit(limitType);
        const tier = user.subscription?.tier || "free";

        console.log(`⚠️ User has reached limit for ${limitType}`);

        // Customize messages based on limit type and tier
        const limitMessages = {
          resumesPerMonth: {
            free: {
              title: "Resume Limit Reached",
              message:
                "You've created your 1 free resume for this month. Upgrade to create unlimited resumes!",
              action: "Upgrade to Pro",
            },
            "one-time": {
              title: "Resume Limit Reached",
              message:
                "You've already created your resume with the One-Time plan. Upgrade to Pro to create unlimited resumes!",
              action: "Upgrade to Pro",
            },
          },
          resumeDownloadsPerMonth: {
            free: {
              title: "Download Limit Reached",
              message:
                "You've used your 1 free download for this month. Upgrade to download unlimited times!",
              action: "Upgrade Now",
            },
            "one-time": {
              title: "Download Limit Reached",
              message:
                "You've reached your download limit. Upgrade to Pro for unlimited downloads!",
              action: "Upgrade to Pro",
            },
          },
          aiGenerationsPerMonth: {
            free: {
              title: "AI Feature Limit Reached",
              message:
                "You've used your 1 free AI generation for this month. Upgrade to use AI features unlimited times!",
              action: "Upgrade Now",
            },
            "one-time": {
              title: "AI Generation Limit Reached",
              message:
                "You've reached your monthly AI generation limit. Upgrade to Pro for unlimited AI features!",
              action: "Upgrade to Pro",
            },
          },
          atsScansPerMonth: {
            free: {
              title: "ATS Scan Limit Reached",
              message:
                "You've used your free ATS scan for this month. Upgrade for more scans!",
              action: "Upgrade Now",
            },
            "one-time": {
              title: "ATS Scan Limit Reached",
              message:
                "You've used your ATS scans. Upgrade to Pro for unlimited scans!",
              action: "Upgrade to Pro",
            },
          },
          jobMatchesPerDay: {
            free: {
              title: "Job Matching Not Available",
              message:
                "Job matching is not available on the free plan. Upgrade to unlock this feature!",
              action: "Upgrade Now",
            },
            "one-time": {
              title: "Daily Job Match Limit Reached",
              message:
                "You've used your 3 job matches for today. Upgrade to Pro for more matches!",
              action: "Upgrade to Pro",
            },
          },
          coverLettersPerMonth: {
            free: {
              title: "Cover Letters Not Available",
              message:
                "Cover letter generation is not available on the free plan. Upgrade to unlock this feature!",
              action: "Upgrade Now",
            },
            "one-time": {
              title: "Cover Letter Limit Reached",
              message:
                "You've used your cover letters. Upgrade to Pro for unlimited cover letters!",
              action: "Upgrade to Pro",
            },
          },
          aiResumeExtractionsPerDay: {
            free: {
              title: "Daily AI Extraction Limit Reached",
              message:
                "You've used your 1 free AI resume extraction for today. Upgrade to extract more resumes!",
              action: "Upgrade Now",
            },
            "one-time": {
              title: "Daily AI Extraction Limit Reached",
              message:
                "You've used your 10 AI resume extractions for today. Try again tomorrow or upgrade to Pro!",
              action: "Upgrade to Pro",
            },
            pro: {
              title: "Daily AI Extraction Limit Reached",
              message:
                "You've used your 2 AI resume extractions for today. This limit resets at midnight!",
              action: "Try Tomorrow",
            },
          },
        };

        const defaultMessage = {
          title: "Limit Reached",
          message: `You have reached your ${limitType} limit (${limit}). Upgrade for more access!`,
          action: "Upgrade Now",
        };

        const promoLimit = promoCap(user.subscription, limitType);
        const {label, per} = promoLimit === null ? {}
          : describePromoLimits(user.subscription.limits, planLengthInDays(user.subscription)).find(({key}) => key === limitType);
        const promoMessage = promoLimit !== null && promoLimit === limit && {
          title: `${label}: limit reached`,
          message: `Your college offer includes ${limit}${per ? ` per ${per}` : ""}, and you've used them all. Buy Pro to keep going without this limit.`,
          action: "See Pro plan",
        };

        const customMessage =
          promoMessage || limitMessages[limitType]?.[tier] || defaultMessage;

        return res.status(403).json({
          success: false,
          error: customMessage.title,
          message: customMessage.message,
          action: customMessage.action,
          limit,
          current: tier,
          upgradeRequired: true,
          upgradeUrl: "/pricing",
        });
      }

      console.log(`✅ Usage limit check passed for ${limitType}`);
      next();
    } catch (error) {
      logger.error(`Usage limit check error (${limitType})`, error, {}, "SUBSCRIPTION");
      res.status(500).json({
        error: "Usage check failed",
        message: "Failed to check usage limit. Please try again.",
      });
    }
  });
}

/**
 * Require paid tier (one-time or pro)
 */
export async function requirePremium(req, res, next) {
  try {
    const user = req.user;

    if (!user) {
      return res.status(401).json({message: "User not authenticated"});
    }

    if (user.role === "admin" || user.role === "tpo" || user.isTpo) {
      return next();
    }

    if (!user.isPremiumUser()) {
      return res.status(403).json({
        message: "This feature requires a paid subscription",
        tier: user.subscription?.tier || "free",
        upgradeRequired: true,
        upgradeUrl: "/pricing",
      });
    }

    next();
  } catch (error) {
    logger.error("Paid subscription check error", error, {}, "SUBSCRIPTION");
    res.status(500).json({message: "Failed to check subscription status"});
  }
}

/**
 * Require specific subscription tier
 * @param {Array<string>} allowedTiers - Array of allowed tiers
 */
export function requireTier(allowedTiers) {
  return async (req, res, next) => {
    try {
      const user = req.user;

      if (!user) {
        return res.status(401).json({message: "User not authenticated"});
      }

      if (user.role === "admin" || user.role === "tpo" || user.isTpo) {
        return next();
      }

      const userTier = user.subscription?.tier || "free";

      if (!allowedTiers.includes(userTier)) {
        return res.status(403).json({
          message: `This feature requires one of the following tiers: ${allowedTiers.join(
            ", "
          )}`,
          currentTier: userTier,
          requiredTiers: allowedTiers,
          upgradeRequired: true,
          upgradeUrl: "/pricing",
        });
      }

      next();
    } catch (error) {
      logger.error("Tier check error", error, {}, "SUBSCRIPTION");
      res.status(500).json({message: "Failed to check subscription tier"});
    }
  };
}

/**
 * Check if user can access a specific feature
 * @param {string} feature - Feature to check access for
 */
export function requireFeature(feature) {
  return async (req, res, next) => {
    try {
      const user = req.user;

      if (!user) {
        return res.status(401).json({message: "User not authenticated"});
      }

      if (user.role === "admin" || user.role === "tpo" || user.isTpo) {
        return next();
      }

      if (!user.canAccessFeature(feature)) {
        return res.status(403).json({
          message: `This feature is not available in your current plan`,
          feature,
          tier: user.subscription?.tier || "free",
          upgradeRequired: true,
          upgradeUrl: "/pricing",
        });
      }

      next();
    } catch (error) {
      logger.error(`Feature check error (${feature})`, error, {}, "SUBSCRIPTION");
      res.status(500).json({message: "Failed to check feature access"});
    }
  };
}

/**
 * Track usage after successful operation
 * @param {string} usageType - Type of usage to track (resume, atsScan, jobMatch, coverLetter)
 */
export function trackUsage(usageType) {
  return named(`trackUsage:${usageType}`, async (req, res, next) => {
    // Store original res.json to intercept it
    const originalJson = res.json;

    res.json = async function (data) {
      try {
        // Only track if response was successful (status 2xx)
        if (res.statusCode >= 200 && res.statusCode < 300) {
          const user = req.user;

          if (user) {
            if (typeof user.incrementUsage === "function") {
              await user.incrementUsage(usageType);
              console.log(`✅ Tracked ${usageType} usage for user ${user._id}`);
            }
          }
        }
      } catch (error) {
        logger.error(`Failed to track ${usageType} usage`, error, {}, "SUBSCRIPTION");
        // Don't fail the request if tracking fails
      }

      // Call original res.json
      return originalJson.call(this, data);
    };

    next();
  });
}

/**
 * Rate limiting based on tier
 * Free: 10 requests/hour
 * One-time: 20 requests/hour (during 21-day access)
 * Pro: 100 requests/hour
 */
const rateLimitStore = new Map(); // Simple in-memory store (use Redis in production)

export function tierBasedRateLimit(req, res, next) {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({message: "User not authenticated"});
    }

    if (user.role === "admin" || user.role === "tpo" || user.isTpo) {
      return next();
    }

    const tier = user.subscription?.tier || "free";
    const userId = user._id.toString();

    // Define rate limits per tier (requests per hour)
    const limits = {
      free: 10,
      "one-time": 20,
      pro: 100,
    };

    const limit = limits[tier] || limits.free;
    const now = Date.now();
    const windowMs = 60 * 60 * 1000; // 1 hour

    // Get or create user's rate limit data
    if (!rateLimitStore.has(userId)) {
      rateLimitStore.set(userId, {
        count: 0,
        resetTime: now + windowMs,
      });
    }

    const userLimit = rateLimitStore.get(userId);

    // Reset if window expired
    if (now > userLimit.resetTime) {
      userLimit.count = 0;
      userLimit.resetTime = now + windowMs;
    }

    // Check if limit exceeded
    if (userLimit.count >= limit) {
      const resetIn = Math.ceil((userLimit.resetTime - now) / 1000 / 60); // minutes
      return res.status(429).json({
        message: "Rate limit exceeded",
        limit,
        resetIn: `${resetIn} minutes`,
        tier,
        upgradeUrl: "/pricing",
      });
    }

    // Increment count
    userLimit.count++;
    rateLimitStore.set(userId, userLimit);

    // Add rate limit headers
    res.set({
      "X-RateLimit-Limit": limit,
      "X-RateLimit-Remaining": limit - userLimit.count,
      "X-RateLimit-Reset": new Date(userLimit.resetTime).toISOString(),
    });

    next();
  } catch (error) {
    logger.error("Rate limit error", error, {}, "SUBSCRIPTION");
    // Don't block request on rate limit error
    next();
  }
}

/**
 * Clean up expired rate limit entries (call periodically)
 */
export function cleanupRateLimitStore() {
  const now = Date.now();
  for (const [userId, data] of rateLimitStore.entries()) {
    if (now > data.resetTime + 60 * 60 * 1000) {
      // 1 hour after reset
      rateLimitStore.delete(userId);
    }
  }
}

// Run cleanup every hour
setInterval(cleanupRateLimitStore, 60 * 60 * 1000).unref();

/**
 * Get user's current usage statistics
 */
export async function getUserUsageStats(req, res) {
  try {
    const user = req.user;

    if (!user) {
      return res.status(401).json({message: "User not authenticated"});
    }

    if (user.role === "tpo" || user.isTpo) {
      return res.json({
        tier: "campus",
        status: "active",
        usage: {
          resumes: { used: 0, limit: Infinity, unlimited: true },
          atsScans: { used: 0, limit: Infinity, unlimited: true },
          jobMatches: { used: 0, limit: Infinity, unlimited: true },
          coverLetters: { used: 0, limit: Infinity, unlimited: true },
        },
        subscription: {
          startDate: req.institution?.campusSubscription?.startDate ?? user.createdAt,
          endDate: req.institution?.campusSubscription?.endDate ?? null,
          autoRenew: false,
        },
      });
    }

    const stats = {
      tier: user.subscription?.tier || "free",
      campus: campusPlanSummary(user),
      status: user.subscription?.status || "active",
      usage: {
        resumes: {
          used: user.usage?.resumesThisMonth || 0,
          limit: user.getUsageLimit("resumesPerMonth"),
          unlimited: user.getUsageLimit("resumesPerMonth") === Infinity,
        },
        atsScans: {
          used: user.usage?.atsScansThisMonth || 0,
          limit: user.getUsageLimit("atsScansPerMonth"),
          unlimited: user.getUsageLimit("atsScansPerMonth") === Infinity,
        },
        jobMatches: {
          used: user.usage?.jobMatchesToday || 0,
          limit: user.getUsageLimit("jobMatchesPerDay"),
          unlimited: user.getUsageLimit("jobMatchesPerDay") === Infinity,
        },
        coverLetters: {
          used: user.usage?.coverLettersThisMonth || 0,
          limit: user.getUsageLimit("coverLettersPerMonth"),
          unlimited: user.getUsageLimit("coverLettersPerMonth") === Infinity,
        },
      },
      subscription: {
        startDate: user.subscription?.startDate,
        endDate: user.subscription?.endDate,
        autoRenew: user.subscription?.autoRenew || false,
      },
    };

    res.json(stats);
  } catch (error) {
    logger.error("Get usage stats error", error, {}, "SUBSCRIPTION");
    res.status(500).json({message: "Failed to get usage statistics"});
  }
}

export async function getResumeAccess(user, resume) {
  const baseAccess = {
    canView: true,
    canEdit: true,
    canDownload: false,
    canUseAI: false,
    accessTier: "free",
    lockReason: null,
    upgradeRequired: false,
  };

  if (!user || !resume) {
    return {
      ...baseAccess,
      canView: false,
      canEdit: false,
      lockReason: "Resume not found",
      upgradeRequired: true,
    };
  }

  if (user.role === "admin" || user.role === "tpo" || user.isTpo) {
    return {
      ...baseAccess,
      canEdit: true,
      canDownload: true,
      canUseAI: true,
      accessTier: user.role === "tpo" ? "campus" : "admin",
    };
  }

  if (campusPlanOf(user)) {
    return {
      ...baseAccess,
      canEdit: true,
      canDownload: true,
      canUseAI: true,
      accessTier: "campus",
    };
  }

  const now = new Date();
  const userId = user._id || user.userId;
  const resumeId = resume._id;

  const activeSubscriptions = await Subscription.find({
    userId,
    status: "active",
    $or: [{endDate: {$exists: false}}, {endDate: {$gt: now}}],
  }).select("tier plan status endDate unlockedResumeId assignmentStatus");

  const activePro = activeSubscriptions.find((sub) => sub.tier === "pro");
  if (activePro) {
    return {
      ...baseAccess,
      canEdit: true,
      canDownload: true,
      canUseAI: true,
      accessTier: "pro",
    };
  }

  const matchingOneTime = activeSubscriptions.find(
    (sub) =>
      sub.tier === "one-time" &&
      sub.assignmentStatus === "assigned" &&
      sub.unlockedResumeId?.toString() === resumeId.toString()
  );

  if (matchingOneTime) {
    return {
      ...baseAccess,
      canEdit: true,
      canDownload: true,
      canUseAI: true,
      accessTier: "one-time",
    };
  }

  const hasActiveOneTime = activeSubscriptions.some(
    (sub) => sub.tier === "one-time"
  );

  if (hasActiveOneTime) {
    return {
      ...baseAccess,
      lockReason:
        "Your one-time plan unlocks a different resume. Unlock this resume with another one-time purchase or upgrade to Pro.",
      upgradeRequired: true,
    };
  }

  const createdWithPaidPlan =
    resume.subscriptionInfo?.createdWithSubscription &&
    ["one-time", "pro"].includes(resume.subscriptionInfo?.createdWithTier);

  if (createdWithPaidPlan) {
    return {
      ...baseAccess,
      accessTier: resume.subscriptionInfo.createdWithTier,
      lockReason:
        "The subscription that unlocked this resume has expired. Renew one-time access for this resume or upgrade to Pro.",
      upgradeRequired: true,
    };
  }

  return {
    ...baseAccess,
    canDownload: true,
    canUseAI: true,
    accessTier: "free",
  };
}

export function checkResumeActionAccess(action = "edit") {
  return async (req, res, next) => {
    try {
      const user = req.user;
      const resumeId = req.params.id || req.params.resumeId || req.body?.resumeId || req.body?.resumeData?._id;
      const actionField = ACTION_FIELD_MAP[action] || ACTION_FIELD_MAP.edit;

      if (!resumeId) {
        if (user?.role === "admin" && (action === "ai" || action === "download")) {
          return next();
        }
        return res.status(400).json({
          error: "Resume ID required",
          message: "Please provide a resume ID",
        });
      }

      const Resume = (await import("../models/Resume.model.js")).default;
      const resume = await Resume.findById(resumeId);

      if (!resume) {
        return res.status(404).json({
          error: "Resume not found",
          message: "The requested resume could not be found",
        });
      }

      if (resume.userId.toString() !== user._id.toString()) {
        return res.status(403).json({
          error: "Access denied",
          message: "You don't have permission to access this resume",
        });
      }

      const access = await getResumeAccess(user, resume);

      if (!access[actionField]) {
        return res.status(403).json({
          error: "Resume locked",
          message:
            access.lockReason ||
            "This resume is locked for your current subscription.",
          requiresUpgrade: true,
          upgradeRequired: true,
          access,
          resumeAccess: access,
          resumeId,
        });
      }

      req.resume = resume;
      req.resumeAccess = access;
      return next();
    } catch (error) {
      logger.error("Resume access check error", error, {}, "SUBSCRIPTION");
      return res.status(500).json({
        error: "Access check failed",
        message: "Failed to verify resume access. Please try again.",
      });
    }
  };
}

const hasStaffAccess = (user) => user?.role === "admin" || user?.role === "tpo" || user?.isTpo;

/**
 * Premium templates (Template.isPremium, set by an admin) export only on plans
 * with "all-templates". Runs after checkResumeActionAccess, which loads req.resume.
 */
export async function checkTemplateAccess(req, res, next) {
  try {
    const user = req.user;
    if (hasStaffAccess(user) || user.canAccessFeature("all-templates")) return next();

    const templateId = req.body?.template || req.body?.templateId || req.resume?.templateId || "classic";
    const Template = (await import("../models/Template.model.js")).default;
    const template = await Template.findOne({templateId}).select("name isPremium").lean();
    if (!template?.isPremium) return next();

    return res.status(403).json({
      success: false,
      code: "TEMPLATE_LOCKED",
      error: "Premium template",
      message: `${template.name || "This template"} is a premium template. Switch to a free template or upgrade to download it.`,
      templateId,
      upgradeRequired: true,
      upgradeUrl: "/pricing",
    });
  } catch (error) {
    logger.error("Template access check error", error, {}, "SUBSCRIPTION");
    return res.status(500).json({message: "Failed to verify template access"});
  }
}

/** Live portfolios: Pro and campus unlimited, college offers capped, one-time 1, free preview only. */
export const ONE_TIME_LIVE_PORTFOLIOS = 1;

export async function checkPortfolioPublishAccess(req, res, next) {
  try {
    const user = req.user;
    if (hasStaffAccess(user)) return next();
    if (user.canAccessFeature("portfolio")) {
      const cap = campusPlanOf(user)?.features?.includes("portfolio")
        ? null
        : promoCap(user.subscription, "livePortfolios");
      if (cap === null) return next();
      const Portfolio = (await import("../models/Portfolio.model.js")).default;
      const live = await Portfolio.countDocuments({
        userId: user._id,
        status: "published",
        _id: {$ne: req.params.id},
      });
      if (live < cap) return next();
      return res.status(403).json({
        success: false,
        code: "PORTFOLIO_LIMIT_REACHED",
        error: "Live portfolio limit reached",
        message: `Your college offer includes ${cap} live ${cap === 1 ? "portfolio" : "portfolios"}. Unpublish one, or buy Pro for unlimited portfolios.`,
        upgradeRequired: true,
        upgradeUrl: "/pricing",
      });
    }

    if (user.subscription?.tier === "one-time" && user.hasActiveSubscription()) {
      const Portfolio = (await import("../models/Portfolio.model.js")).default;
      const live = await Portfolio.countDocuments({
        userId: user._id,
        status: "published",
        _id: {$ne: req.params.id},
      });
      if (live < ONE_TIME_LIVE_PORTFOLIOS) return next();
      return res.status(403).json({
        success: false,
        code: "PORTFOLIO_LIMIT_REACHED",
        error: "Live portfolio limit reached",
        message: "Your one-time plan includes 1 live portfolio. Unpublish it or upgrade to Pro for unlimited portfolios.",
        upgradeRequired: true,
        upgradeUrl: "/pricing",
      });
    }

    return res.status(403).json({
      success: false,
      code: "PORTFOLIO_PUBLISH_LOCKED",
      error: "Publishing requires a paid plan",
      message: "You can build and preview your portfolio for free. Upgrade to publish it live.",
      upgradeRequired: true,
      upgradeUrl: "/pricing",
    });
  } catch (error) {
    logger.error("Portfolio publish check error", error, {}, "SUBSCRIPTION");
    return res.status(500).json({message: "Failed to verify portfolio access"});
  }
}

/**
 * Backward-compatible alias for AI/edit access checks.
 */
export async function checkResumeSubscriptionAccess(req, res, next) {
  return checkResumeActionAccess("ai")(req, res, next);
}

export default {
  checkSubscription,
  checkUsageLimit,
  requirePremium,
  requireFeature,
  trackUsage,
  tierBasedRateLimit,
  getUserUsageStats,
  getResumeAccess,
  checkResumeActionAccess,
  checkResumeSubscriptionAccess,
  checkTemplateAccess,
  checkPortfolioPublishAccess,
};

