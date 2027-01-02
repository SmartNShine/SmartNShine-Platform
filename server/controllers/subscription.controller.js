import logger from "../utils/logger.js";
import { campusAccess, CAMPUS_FEATURES } from "../utils/campusSubscription.js";
import { campusPlanSummary } from "../services/campusEntitlement.service.js";
import { promoPlanSummary } from "../services/promoCampaign.service.js";
import { PROMO_SOURCE, promoCap } from "../config/plans.js";
import { hasOwnPro } from "../utils/planPeriod.js";
import { countInstitutionStudentSeats } from "../utils/institutionStudentLimit.js";
import {OPENAI_STANDARD_MODEL} from "../config/openaiModels.js";
import * as paymentService from "../services/payment.service.js";
import Subscription from "../models/Subscription.model.js";
import UsageLog from "../models/UsageLog.model.js";
import User from "../models/User.model.js";

/**
 * Subscription Controller
 * Handles subscription-related operations
 */

/**
 * Get pricing information
 */
export async function getPricing(req, res) {
  try {
    const {pricing, promotion} = await paymentService.getDynamicPricing();
    res.json({
      success: true,
      pricing,
      promotion,
    });
  } catch (error) {
    logger.error("Get pricing error", error, {}, "SUBSCRIPTION");
    res.status(500).json({
      success: false,
      message: "Failed to get pricing information",
    });
  }
}

/**
 * Create payment order
 */
export async function createPaymentOrder(req, res) {
  try {
    const {tier, plan, resumeId} = req.body;
    const userId = req.user._id;

    // Validate inputs
    if (!tier || !plan) {
      return res.status(400).json({
        success: false,
        message: "Tier and plan are required",
      });
    }

    // Create order
    const order = await paymentService.createOrder(tier, plan, userId, resumeId);

    res.json({
      success: true,
      order,
      key: process.env.RAZORPAY_KEY_ID,
    });
  } catch (error) {
    logger.error("Create payment order error", error, {}, "SUBSCRIPTION");
    const statusCode = error.message?.includes("Invalid subscription") ||
      error.message?.includes("select a resume") ||
      error.message?.includes("Selected resume") ||
      error.message?.includes("already includes")
      ? 400
      : 500;
    res.status(statusCode).json({
      success: false,
      message: error.message || "Failed to create payment order",
    });
  }
}

/**
 * Verify payment and create subscription
 */
export async function verifyPayment(req, res) {
  try {
    const {orderId, paymentId, signature, tier, plan, resumeId} = req.body;
    const userId = req.user._id;

    console.log("💳 Payment verification request:", {
      orderId,
      paymentId,
      signature: signature ? "Present" : "Missing",
      tier,
      plan,
      resumeId,
      userId,
    });

    // Validate inputs
    if (!orderId || !paymentId || !tier || !plan) {
      logger.error("Required payment fields are missing", null, {}, "SUBSCRIPTION");
      return res.status(400).json({
        success: false,
        message: "Missing required payment details",
      });
    }

    // For UPI and some payment methods, signature might not be provided. Either way the
    // payment itself is confirmed with Razorpay.
    const hasValidSignature =
      !signature ||
      signature === "UPI_PAYMENT" ||
      paymentService.verifyPaymentSignature(orderId, paymentId, signature);
    const paid =
      hasValidSignature && (await paymentService.getPaidOrder(paymentId, orderId));

    if (!paid) {
      logger.error("Payment verification failed", null, {}, "SUBSCRIPTION");
      return res.status(400).json({
        success: false,
        message: "Invalid payment signature or payment verification failed",
      });
    }

    const isOrderValid =
      paid.userId === userId.toString() &&
      paid.tier === tier &&
      paid.plan === plan &&
      (tier !== "one-time" || paid.resumeId === (resumeId?.toString() || null));

    if (!isOrderValid) {
      logger.error("Payment order validation failed", null, {}, "SUBSCRIPTION");
      return res.status(400).json({
        success: false,
        message: "Payment order does not match selected subscription plan",
      });
    }

    console.log("✅ Payment verified successfully");

    // Create subscription, unless Razorpay's webhook already did. The running plan is then
    // returned as it is: asking again never extends it.
    const subscription = await paymentService
      .createSubscription(userId, tier, plan, paymentId, orderId, paid.amount, resumeId, {
        paidAt: paid.paidAt,
      })
      .catch(async (error) => {
        if (error.code !== paymentService.PAYMENT_ALREADY_USED) throw error;
        const existing = await Subscription.findOne({
          userId,
          paymentMethod: "razorpay",
          paymentId,
        });
        if (!existing?.isActive()) throw error;
        return existing;
      });

    console.log("✅ Subscription created successfully:", {
      tier: subscription.tier,
      plan: subscription.plan,
      status: subscription.status,
      startDate: subscription.startDate,
      endDate: subscription.endDate,
    });

    // Fetch updated user with subscription
    const updatedUser = await User.findById(userId);

    console.log("✅ Updated user subscription:", updatedUser.subscription);

    res.json({
      success: true,
      message: "Payment verified and subscription activated",
      subscription: {
        tier: subscription.tier,
        plan: subscription.plan,
        status: subscription.status,
        startDate: subscription.startDate,
        endDate: subscription.endDate,
        unlockedResumeId: subscription.unlockedResumeId,
        assignmentStatus: subscription.assignmentStatus,
      },
      user: {
        _id: updatedUser._id,
        email: updatedUser.email,
        name: updatedUser.name,
        subscription: updatedUser.subscription,
      },
    });
  } catch (error) {
    logger.error("Verify payment error", error, {}, "SUBSCRIPTION");
    if (error.code === paymentService.PAYMENT_ALREADY_USED) {
      return res.status(409).json({
        success: false,
        code: error.code,
        message: error.message,
      });
    }
    const statusCode =
      error.message?.includes("Invalid subscription") ||
      error.message?.includes("select a resume") ||
      error.message?.includes("Selected resume")
        ? 400
        : 500;
    res.status(statusCode).json({
      success: false,
      message: error.message || "Failed to verify payment",
    });
  }
}

/**
 * Get current subscription status
 */
export async function getSubscriptionStatus(req, res) {
  try {
    const userId = req.user._id || req.user.userId;

    if (req.user?.role === "tpo" || req.user?.isTpo) {
      const campus = req.institution;
      const plan = campus.campusSubscription;
      const access = campusAccess(campus);
      return res.json({
        success: true,
        subscription: {
          tier: "campus",
          plan: plan?.plan ?? "campus",
          status: access.status,
          isTpo: true,
          institutionId: campus._id,
          studentLimit: campus.studentLimit,
          studentSeatsUsed: await countInstitutionStudentSeats(campus._id),
          amount: plan?.amount,
          currency: "INR",
          paymentStatus: plan?.paymentStatus,
          isTrial: plan?.paymentStatus === "trial",
          startDate: plan?.startDate ?? campus.createdAt,
          endDate: plan?.endDate ?? null,
          daysRemaining: plan ? Math.max(0, Math.ceil((Date.parse(plan.endDate + "T23:59:59.999+05:30") - Date.now()) / 86400000)) : null,
          autoRenew: false,
          features: ["Institutional TPO Dashboard", ...access.features.map((key) => CAMPUS_FEATURES[key])],
        },
      });
    }

    if (req.user?.role === "admin") {
      return res.json({
        success: true,
        subscription: {
          tier: "pro",
          plan: "admin",
          status: "active",
          isAdmin: true,
          startDate: req.user.subscription?.startDate || req.user.createdAt,
          endDate: null,
          daysRemaining: null,
          autoRenew: false,
          features: paymentService.PRICING.pro?.features || [],
        },
      });
    }

    console.log("📊 Getting subscription status for user:", userId);

    // Get active subscription from database (not cached req.user)
    const activeSubscription = await Subscription.getActiveSubscription(userId);

    // Also get fresh user data from database
    const user = await User.findById(userId);
    // A cancelled Pro plan runs until its end date, so an older purchase must not show in its place.
    const cancelledPro = user?.subscription?.status === "cancelled" && hasOwnPro(user.subscription);
    const subscription = cancelledPro ? null : activeSubscription;

    console.log("📊 Active subscription from DB:", subscription);
    console.log("📊 User subscription from DB:", user?.subscription);

    // If there's an active subscription, use its data
    // Otherwise, fall back to user.subscription or free tier
    const subscriptionData = subscription || user?.subscription;
    const tier = paymentService.normalizeTier(subscriptionData?.tier || "free");
    const plan = tier === "free" ? "free" : subscriptionData?.plan;

    res.json({
      success: true,
      subscription: {
        tier,
        plan,
        status: "active",
        isAdmin: false,
        startDate: subscriptionData?.startDate || user?.createdAt,
        endDate: subscriptionData?.endDate,
        daysRemaining: subscription ? subscription.daysRemaining() : null,
        autoRenew: subscriptionData?.autoRenew || false,
        // Their own Pro is running: buying it again adds to it, and the pass would give nothing more.
        canAddTime: Boolean(hasOwnPro(user?.subscription) && user.subscription.endDate),
        features:
          paymentService.PRICING[tier]?.features || [],
        // Access provided by the student's college (trial or paid), if any.
        campus: campusPlanSummary(req.user),
        // The student's college offer: running, waiting for a paid plan to end, or ended.
        promotion: user ? await promoPlanSummary(user) : null,
      },
    });
  } catch (error) {
    logger.error("Get subscription status error", error, {}, "SUBSCRIPTION");
    res.status(500).json({
      success: false,
      message: "Failed to get subscription status",
    });
  }
}

/**
 * Get subscription history
 */
export async function getSubscriptionHistory(req, res) {
  try {
    const userId = req.user._id;

    console.log("📊 Fetching subscription history for user:", userId);

    const history = await Subscription.getUserSubscriptionHistory(userId);

    console.log("📊 Subscription history query result:", {
      userId,
      count: history?.length || 0,
      hasData: history && history.length > 0,
    });

    if (history && history.length > 0) {
      console.log("📊 Sample subscription:", {
        tier: history[0].tier,
        plan: history[0].plan,
        amount: history[0].amount,
        receiptId: history[0].receiptId,
        createdAt: history[0].createdAt,
        status: history[0].status,
      });
    }

    res.json({
      success: true,
      history: history || [],
      count: history?.length || 0,
    });
  } catch (error) {
    logger.error("Get subscription history error", error, {}, "SUBSCRIPTION");
    res.status(500).json({
      success: false,
      message: "Failed to get subscription history",
      error: error.message,
    });
  }
}

/**
 * Cancel subscription
 */
export async function cancelSubscription(req, res) {
  try {
    const userId = req.user._id;
    const {reason} = req.body;

    const subscription = await paymentService.cancelSubscription(
      userId,
      reason
    );

    res.json({
      success: true,
      message: "Subscription cancelled successfully",
      subscription: {
        tier: subscription.tier,
        status: subscription.status,
        endDate: subscription.endDate,
      },
    });
  } catch (error) {
    logger.error("Cancel subscription error", error, {}, "SUBSCRIPTION");
    res.status(500).json({
      success: false,
      message: error.message || "Failed to cancel subscription",
    });
  }
}

/**
 * Get usage statistics
 */
export async function getUsageStats(req, res) {
  try {
    const userId = req.user._id;
    const user = req.user;

    const isAdmin = user.role === "admin";
    const tier = isAdmin ? "pro" : (user.subscription?.tier || "free");

    const getFeatureLimit = (limitType) => {
      const limit = user.getUsageLimit(limitType);
      const isUnlimited = isAdmin || limit === Infinity;
      return {
        limit: isUnlimited ? null : limit,
        unlimited: isUnlimited,
      };
    };

    // Get basic usage stats
    const basicStats = {
      campus: campusPlanSummary(user),
      // Matches checkTemplateAccess: premium templates download only with "all-templates".
      canUseAllTemplates: isAdmin || Boolean(user.canAccessFeature?.("all-templates")),
      tier,
      isAdmin,
      usage: {
        resumes: {
          used: user.usage?.resumesThisMonth || 0,
          total: user.usage?.resumesCreated || 0,
          ...getFeatureLimit("resumesPerMonth"),
        },
        aiGenerations: {
          used: user.usage?.aiGenerationsThisMonth || 0,
          total: user.usage?.aiGenerationsUsed || 0,
          ...getFeatureLimit("aiGenerationsPerMonth"),
        },
        atsScans: {
          used: user.usage?.atsScansThisMonth || 0,
          total: user.usage?.atsScans || 0,
          ...getFeatureLimit("atsScansPerMonth"),
        },
        jobMatches: {
          used: user.usage?.jobMatchesToday || 0,
          total: user.usage?.jobMatches || 0,
          ...getFeatureLimit("jobMatchesPerDay"),
        },
        coverLetters: {
          used: user.usage?.coverLettersThisMonth || 0,
          total: user.usage?.coverLetters || 0,
          ...getFeatureLimit("coverLettersPerMonth"),
        },
      },
      // Limits of a college offer that have no counter above. `null` means no cap.
      promotion: user.subscription?.source === PROMO_SOURCE
        ? {
          livePortfolios: promoCap(user.subscription, "livePortfolios"),
          interviewsPerMonth: promoCap(user.subscription, "interviewsPerMonth"),
        }
        : null,
    };

    // Get detailed usage logs for last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const detailedUsage = await UsageLog.getUserUsageSummary(userId, {
      startDate: thirtyDaysAgo,
      endDate: new Date(),
    });

    res.json({
      success: true,
      stats: basicStats,
      detailed: detailedUsage,
    });
  } catch (error) {
    logger.error("Get usage stats error", error, {}, "SUBSCRIPTION");
    res.status(500).json({
      success: false,
      message: "Failed to get usage statistics",
    });
  }
}

/**
 * Get advanced analytics (Pro users only)
 * Provides comprehensive statistics and insights
 */
export async function getAdvancedAnalytics(req, res) {
  try {
    const userId = req.user._id;
    const user = req.user;
    const tier = user.subscription?.tier || "free";

    // Check if user has access to advanced analytics
    if (tier !== "pro") {
      return res.status(403).json({
        success: false,
        error: "Advanced Analytics - Pro Feature",
        message: "Upgrade to Pro to access advanced analytics and insights!",
        upgradeRequired: true,
        upgradeUrl: "/pricing",
      });
    }

    // Import AIUsage and Resume models
    const AIUsage = (await import("../models/AIUsage.model.js")).default;
    const Resume = (await import("../models/Resume.model.js")).default;

    // Date ranges
    const now = new Date();
    const last7Days = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const last30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    // 1. Overall usage summary
    const overallUsage = {
      resumesCreated: user.usage?.resumesCreated || 0,
      atsScans: user.usage?.atsScans || 0,
      jobMatches: user.usage?.jobMatches || 0,
      coverLetters: user.usage?.coverLetters || 0,
      aiRequestsTotal: user.usage?.tokensUsed || 0,
    };

    // 2. AI Usage Analytics
    const aiUsage = await AIUsage.aggregate([
      {$match: {userId: userId}},
      {
        $group: {
          _id: "$aiProvider",
          count: {$sum: 1},
          totalCost: {$sum: "$cost"},
          totalTokens: {$sum: "$tokens"},
        },
      },
    ]);

    const aiUsageLast7Days = await AIUsage.countDocuments({
      userId,
      createdAt: {$gte: last7Days},
    });

    const aiUsageLast30Days = await AIUsage.countDocuments({
      userId,
      createdAt: {$gte: last30Days},
    });

    const aiAnalytics = {
      byProvider: aiUsage.map((item) => ({
        provider: item._id || "unknown",
        requests: item.count,
        cost: item.totalCost,
        tokens: item.totalTokens,
      })),
      last7Days: aiUsageLast7Days,
      last30Days: aiUsageLast30Days,
      totalCost: aiUsage.reduce((sum, item) => sum + (item.totalCost || 0), 0),
    };

    // 3. Resume Analytics
    const resumes = await Resume.find({userId}).sort({updatedAt: -1});
    const resumeAnalytics = {
      total: resumes.length,
      last7Days: resumes.filter((r) => r.createdAt >= last7Days).length,
      last30Days: resumes.filter((r) => r.createdAt >= last30Days).length,
      byTemplate: resumes.reduce((acc, resume) => {
        const template = resume.template || "classic";
        acc[template] = (acc[template] || 0) + 1;
        return acc;
      }, {}),
      mostRecentlyUpdated: resumes.slice(0, 5).map((r) => ({
        id: r._id,
        title: r.resumeTitle || r.name || "Untitled",
        template: r.template,
        updatedAt: r.updatedAt,
      })),
    };

    // 4. Activity Timeline (last 30 days)
    const activityTimeline = [];
    for (let i = 29; i >= 0; i--) {
      const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const startOfDay = new Date(date.setHours(0, 0, 0, 0));
      const endOfDay = new Date(date.setHours(23, 59, 59, 999));

      const aiRequests = await AIUsage.countDocuments({
        userId,
        createdAt: {$gte: startOfDay, $lte: endOfDay},
      });

      const resumesCreated = await Resume.countDocuments({
        userId,
        createdAt: {$gte: startOfDay, $lte: endOfDay},
      });

      activityTimeline.push({
        date: startOfDay.toISOString().split("T")[0],
        aiRequests,
        resumesCreated,
      });
    }

    // 5. Subscription Info
    const subscriptionInfo = {
      tier,
      plan: user.subscription?.plan || "free",
      status: user.subscription?.status || "active",
      startDate: user.subscription?.startDate,
      endDate: user.subscription?.endDate,
      daysRemaining: user.subscription?.endDate
        ? Math.ceil(
            (new Date(user.subscription.endDate) - now) / (1000 * 60 * 60 * 24)
          )
        : null,
    };

    // 6. Current Month Usage
    const currentMonthUsage = {
      resumes: {
        used: user.usage?.resumesThisMonth || 0,
        limit: user.getUsageLimit("resumesPerMonth"),
      },
      atsScans: {
        used: user.usage?.atsScansThisMonth || 0,
        limit: user.getUsageLimit("atsScansPerMonth"),
      },
      coverLetters: {
        used: user.usage?.coverLettersThisMonth || 0,
        limit: user.getUsageLimit("coverLettersPerMonth"),
      },
      jobMatches: {
        used: user.usage?.jobMatchesToday || 0,
        limit: user.getUsageLimit("jobMatchesPerDay"),
      },
    };

    // 7. Cost Savings (vs Pay-as-you-go)
    const costSavings = {
      estimatedPayAsYouGo:
        overallUsage.resumesCreated * 10 +
        overallUsage.atsScans * 5 +
        overallUsage.coverLetters * 8,
      actualPaid: tier === "pro" ? 199 : tier === "one-time" ? 49 : 0,
      saved: 0,
    };
    costSavings.saved =
      costSavings.estimatedPayAsYouGo - costSavings.actualPaid;

    res.json({
      success: true,
      analytics: {
        overallUsage,
        aiAnalytics,
        resumeAnalytics,
        activityTimeline,
        subscriptionInfo,
        currentMonthUsage,
        costSavings,
        generatedAt: now,
      },
    });
  } catch (error) {
    logger.error("Get advanced analytics error", error, {}, "SUBSCRIPTION");
    res.status(500).json({
      success: false,
      message: "Failed to get advanced analytics",
    });
  }
}

/**
 * Handle Razorpay webhooks
 */
export async function handleWebhook(req, res) {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body.toString("utf8")
      : JSON.stringify(req.body);
    const event = Buffer.isBuffer(req.body) ? JSON.parse(rawBody) : req.body;

    await paymentService.handleWebhook(event, signature, rawBody);

    res.json({success: true});
  } catch (error) {
    logger.error("Webhook handling error", error, {}, "SUBSCRIPTION");
    res.status(400).json({
      success: false,
      message: "Webhook processing failed",
    });
  }
}

/**
 * Compare plans (for upgrade/downgrade decisions)
 */
export async function comparePlans(req, res) {
  try {
    const {fromTier, toTier} = req.query;

    if (!fromTier && !toTier) {
      return res.json({
        success: true,
        plans: paymentService.PRICING,
      });
    }

    if (!fromTier || !toTier) {
      return res.status(400).json({
        success: false,
        message: "fromTier and toTier are required",
      });
    }

    const fromPlan = paymentService.PRICING[fromTier];
    const toPlan = paymentService.PRICING[toTier];

    if (!fromPlan || !toPlan) {
      return res.status(400).json({
        success: false,
        message: "Invalid tier specified",
      });
    }

    res.json({
      success: true,
      comparison: {
        from: {
          tier: fromTier,
          features: fromPlan.features,
        },
        to: {
          tier: toTier,
          features: toPlan.features,
        },
        isUpgrade:
          toTier === "pro" && fromTier !== "pro",
      },
    });
  } catch (error) {
    logger.error("Compare plans error", error, {}, "SUBSCRIPTION");
    res.status(500).json({
      success: false,
      message: "Failed to compare plans",
    });
  }
}

/**
 * Get AI service configuration for user
 * Returns tier-based AI model assignment (no user preferences)
 */
export async function getAIConfig(req, res) {
  try {
    const user = req.user;
    const tier = user.subscription?.tier || "free";

    const aiModel = OPENAI_STANDARD_MODEL;
    const config = {
      tier: paymentService.normalizeTier(tier),
      aiModel,
      isHybrid: false,
      provider: "openai",
      description: "OpenAI GPT-5.4 models",
    };

    res.json({
      success: true,
      config,
    });
  } catch (error) {
    logger.error("Get AI config error", error, {}, "SUBSCRIPTION");
    res.status(500).json({
      success: false,
      message: "Failed to get AI configuration",
    });
  }
}

/**
 * Update AI model preference (DEPRECATED - kept for API compatibility)
 * AI features use OpenAI models selected by the server.
 */
export async function updateAIPreference(req, res) {
  try {
    const user = req.user;
    const tier = user.subscription?.tier || "free";

    res.json({
      success: true,
      message: "SmartNShine uses OpenAI GPT-5.4 models",
      aiModel: OPENAI_STANDARD_MODEL,
      tier,
      provider: "openai",
    });
  } catch (error) {
    logger.error("Update AI preference error", error, {}, "SUBSCRIPTION");
    res.status(500).json({
      success: false,
      message: "Failed to get AI configuration",
    });
  }
}

export default {
  getPricing,
  createPaymentOrder,
  verifyPayment,
  getSubscriptionStatus,
  getSubscriptionHistory,
  cancelSubscription,
  getUsageStats,
  getAdvancedAnalytics,
  handleWebhook,
  comparePlans,
  getAIConfig,
  updateAIPreference,
};
