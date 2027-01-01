import logger from "../utils/logger.js";
import Razorpay from "razorpay";
import crypto from "crypto";
import Subscription from "../models/Subscription.model.js";
import User from "../models/User.model.js";
import Resume from "../models/Resume.model.js";
import Settings from "../models/Settings.model.js";
import {sendPaymentConfirmationEmail} from "./email.service.js";
import {notifyPaymentFailure, notifyPaymentWithoutPlan} from "./adminNotification.service.js";
import {FREE_INTERVIEW_MINUTES, PRO_INTERVIEWS_PER_MONTH} from "./interview-access.service.js";
import {PROMO_SOURCE, REGULAR_PRICES} from "../config/plans.js";
import {hasOwnPro} from "../utils/planPeriod.js";
import {publicSale, saleOffers} from "../utils/sale.js";

/**
 * Payment Service (Razorpay Integration)
 * Handles payment creation, verification, and subscription management
 */

/**
 * Generate unique receipt ID
 * Format: RCP-YYYYMMDD-XXXXXX (e.g., RCP-20251202-A1B2C3)
 */
function generateReceiptId() {
  const date = new Date();
  const dateStr = date.toISOString().slice(0, 10).replace(/-/g, ""); // YYYYMMDD
  const random = crypto.randomBytes(3).toString("hex").toUpperCase(); // 6 chars
  return `RCP-${dateStr}-${random}`;
}

// Initialize Razorpay instance (with fallback for missing keys)
const razorpay =
  process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
    ? new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
      })
    : null;

// Pricing configuration (in INR)
export const PRICING = {
  free: {
    amount: 0,
    plan: "free",
    features: [
      "1 Active resume per month",
      "OpenAI GPT-5.4 AI model",
      "3 Core ATS templates",
      "Master Career Profile Hub",
      "5 Career Q&A interview questions",
      `${FREE_INTERVIEW_MINUTES}-Minute AI Interview Simulation`,
      "Basic ATS keyword check",
      "Standard PDF export",
    ],
  },
  "one-time": {
    amount: REGULAR_PRICES.oneTime,
    plan: "one-time",
    features: [
      "1 Dedicated resume (21-day pass)",
      "OpenAI GPT-5.4 AI rewriting",
      "All 16 ATS-Certified templates",
      "1 Deep ATS diagnostic scan",
      "1 Live Portfolio website",
      "Full Career Q&A Studio access",
      "AI PDF/DOCX resume parser",
      "21-day full access",
    ],
  },
  pro: {
    monthly: {
      amount: REGULAR_PRICES.proMonthly,
    },
    yearly: {
      amount: REGULAR_PRICES.proYearly, // ~17% discount (2 months free)
    },
    plan: "monthly",
    features: [
      "Unlimited resumes & exports",
      "OpenAI GPT-5.4 Premium AI model",
      "All 16 ATS-Certified templates",
      "Unlimited ATS diagnostic scans",
      "Unlimited Public Portfolio websites",
      "Unlimited Career Q&A mock interviews",
      `${PRO_INTERVIEWS_PER_MONTH} AI interviews per month`,
      "Unlimited AI resume file parsers",
      "Master Career Profile Hub 2-way sync",
      "Priority PDF rendering & 24/7 support",
    ],
  },
  campus: {
    plan: "campus",
    badge: "COLLEGE & TPO",
    features: [
      "Dedicated Institutional TPO Dashboard",
      "Bulk student import within the campus seat limit",
      "Automated Placement Readiness Engine",
      "AI Mock Interview Simulator (Tech & Voice)",
      "ATS Resume diagnostics & branch scoring",
      "Batch & Branch analytics & leaderboards",
      "Campus-wide assignments & tracking",
      "NAAC / NBA Accreditation & Placement reports",
    ],
  },
};

export const ACTIVE_TIERS = ["free", "one-time", "pro"];
export const PAID_TIERS = ["one-time", "pro"];
export const PLAN_DURATIONS = {
  free: ["free"],
  "one-time": ["one-time"],
  pro: ["monthly", "yearly"],
};

export function normalizeTier(tier) {
  return ACTIVE_TIERS.includes(tier) ? tier : "free";
}

/**
 * Prices as they are right now, with the sale applied while it runs. `originalAmount` is always
 * the regular price. `promotion` describes the running sale, or is null.
 */
export async function getDynamicPricing() {
  try {
    const {promotion: sale} = await Settings.getSettings();
    const now = Date.now();
    const pricing = structuredClone(PRICING);
    const prices = {"one-time": pricing["one-time"], pro: pricing.pro.monthly};

    for (const price of Object.values(prices)) {
      price.originalAmount = price.amount;
    }
    for (const {tier, price} of saleOffers(sale, now)) {
      prices[tier].amount = price;
    }

    return {pricing, promotion: publicSale(sale, now)};
  } catch (err) {
    logger.error("Error getting dynamic pricing from settings", err, {}, "PAYMENT");
    return {pricing: PRICING, promotion: null};
  }
}

export function getPlanAmount(tier, plan) {
  const pricing = PRICING[tier];

  if (!pricing || !PLAN_DURATIONS[tier]?.includes(plan)) {
    throw new Error(`Invalid subscription selection: ${tier}/${plan}`);
  }

  if (tier === "pro") {
    return pricing[plan]?.amount;
  }

  return pricing.amount;
}

export async function getPlanAmountAsync(tier, plan) {
  const {pricing} = await getDynamicPricing();

  if (!pricing || !pricing[tier] || !PLAN_DURATIONS[tier]?.includes(plan)) {
    throw new Error(`Invalid subscription selection: ${tier}/${plan}`);
  }

  if (tier === "pro") {
    return pricing[tier][plan]?.amount || pricing[tier]?.monthly?.amount;
  }

  return pricing[tier].amount;
}

export function assertPaidPlan(tier, plan) {
  if (!PAID_TIERS.includes(tier)) {
    throw new Error("Cannot create an order for a free or legacy tier");
  }

  const amount = getPlanAmount(tier, plan);
  if (!amount || amount <= 0) {
    throw new Error("Cannot create an order for an invalid amount");
  }

  return amount;
}

export async function assertPaidPlanAsync(tier, plan) {
  if (!PAID_TIERS.includes(tier)) {
    throw new Error("Cannot create an order for a free or legacy tier");
  }

  const amount = await getPlanAmountAsync(tier, plan);
  if (!amount || amount <= 0) {
    throw new Error("Cannot create an order for an invalid amount");
  }

  return amount;
}

function getEndDateForPlan(plan, fromDate = new Date()) {
  const endDate = new Date(fromDate);

  switch (plan) {
    case "monthly":
      endDate.setMonth(endDate.getMonth() + 1);
      break;
    case "yearly":
      endDate.setFullYear(endDate.getFullYear() + 1);
      break;
    case "one-time":
      endDate.setDate(endDate.getDate() + 21);
      break;
    default:
      throw new Error(`Invalid plan: ${plan}`);
  }

  return endDate;
}

function getResetUsage(existingUsage = {}) {
  return {
    resumesCreated: 0,
    resumesThisMonth: 0,
    resumesDownloaded: existingUsage.resumesDownloaded || 0,
    resumesDownloadedThisMonth: 0,
    atsScans: 0,
    atsScansThisMonth: 0,
    jobMatches: 0,
    jobMatchesToday: 0,
    coverLetters: 0,
    coverLettersThisMonth: 0,
    aiResumeExtractions: existingUsage.aiResumeExtractions || 0,
    aiResumeExtractionsToday: 0,
    aiGenerationsUsed: 0,
    aiGenerationsThisMonth: 0,
    tokensUsed: 0,
    lastResetDate: new Date(),
    lastDailyReset: new Date(),
  };
}

/**
 * Create a Razorpay order for payment
 * @param {string} tier - Subscription tier
 * @param {string} plan - Plan duration (monthly, yearly, one-time, etc.)
 * @param {string} userId - User ID
 * @returns {Promise<Object>} - Order details
 */
async function assertOwnedResume(userId, resumeId) {
  if (!resumeId) {
    throw refusal("Please select a resume for the one-time plan");
  }

  const resume = await Resume.findOne({_id: resumeId, userId}).select("_id");
  if (!resume) {
    throw refusal("Selected resume was not found for this account");
  }

  return resume;
}

export async function createOrder(tier, plan, userId, resumeId = null) {
  try {
    console.log(
      `📝 Creating order for tier: ${tier}, plan: ${plan}, userId: ${userId}`
    );

    console.log(`🔑 Razorpay initialized:`, razorpay ? "YES" : "NO");
    console.log(
      `🔑 Razorpay KEY_ID:`,
      process.env.RAZORPAY_KEY_ID ? "Set" : "Not set"
    );
    console.log(
      `🔑 Razorpay KEY_SECRET:`,
      process.env.RAZORPAY_KEY_SECRET ? "Set" : "Not set"
    );

    if (!razorpay) {
      throw new Error(
        "Razorpay not configured. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET"
      );
    }

    const amount = await assertPaidPlanAsync(tier, plan);
    const normalizedResumeId = resumeId || null;

    if (tier === "one-time") {
      await assertOwnedResume(userId, normalizedResumeId);
      // The pass would replace Pro, so the customer would pay to get less.
      const user = await User.findById(userId).select("subscription");
      if (hasOwnPro(user?.subscription)) {
        throw new Error("Your Pro plan already includes everything in the One-Time Pass");
      }
    }

    console.log(`💰 Extracted amount: ${amount}`);

    if (!amount || amount === 0) {
      throw new Error("Cannot create order for free tier or invalid amount");
    }

    // Create Razorpay order
    console.log(`🔄 Attempting to create Razorpay order...`);

    // Generate short receipt ID (max 40 chars for Razorpay)
    // Format: rcpt_<timestamp>_<last8charsOfUserId>
    const timestamp = Date.now().toString();
    const userIdShort = userId.toString().slice(-8);
    const receipt = `rcpt_${timestamp}_${userIdShort}`;

    console.log(`📋 Order params:`, {
      amount: amount * 100,
      currency: "INR",
      receipt: receipt,
      receiptLength: receipt.length,
      notes: {userId, tier, plan, resumeId: normalizedResumeId},
    });

    const order = await razorpay.orders.create({
      amount: amount * 100, // Convert to paise
      currency: "INR",
      receipt: receipt,
      notes: {
        userId: userId.toString(),
        tier,
        plan,
        ...(normalizedResumeId && {resumeId: normalizedResumeId.toString()}),
      },
    });

    console.log(`✅ Razorpay order created: ${order.id} for ₹${amount}`);

    return {
      orderId: order.id,
      amount: amount,
      amountPaise: amount * 100,
      currency: "INR",
      tier,
      plan,
      resumeId: normalizedResumeId,
    };
  } catch (error) {
    logger.error("Razorpay order creation error", error, {}, "PAYMENT");

    const errorMessage =
      error.message ||
      error.description ||
      error.error?.description ||
      "Unknown error occurred";
    throw new Error(`Failed to create payment order: ${errorMessage}`);
  }
}

/**
 * Verify Razorpay payment signature
 * @param {string} orderId - Razorpay order ID
 * @param {string} paymentId - Razorpay payment ID
 * @param {string} signature - Razorpay signature
 * @returns {boolean} - True if signature is valid
 */
export function verifyPaymentSignature(orderId, paymentId, signature) {
  try {
    const text = `${orderId}|${paymentId}`;
    const generated_signature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(text)
      .digest("hex");

    return generated_signature === signature;
  } catch (error) {
    logger.error("Signature verification error", error, {}, "PAYMENT");
    return false;
  }
}

/**
 * Look up a completed plan purchase at Razorpay. Who bought what, and the price, come from the
 * order: only createOrder can set those, and they stay right if prices change before payment.
 * @param {string} paymentId - Razorpay payment ID
 * @param {string} orderId - Razorpay order ID
 * @returns {Promise<Object|null>} - null when this isn't a captured payment for a plan order
 */
export async function getPaidOrder(paymentId, orderId) {
  if (!razorpay) {
    throw new Error("Razorpay not configured");
  }

  let payment, order;
  try {
    [payment, order] = await Promise.all([
      razorpay.payments.fetch(paymentId),
      razorpay.orders.fetch(orderId),
    ]);
  } catch (error) {
    if ([400, 404].includes(error?.statusCode)) return null; // No such payment or order
    logger.error("Razorpay lookup error", error, {}, "PAYMENT");
    throw new Error("We could not reach Razorpay to confirm this payment");
  }

  const {userId, tier, plan, resumeId} = order.notes || {};
  const checks = {
    // "pay_1?x" also fetches pay_1, but would be stored as if it were another payment.
    paymentIdMatch: payment.id === paymentId,
    orderIdMatch: order.id === orderId && payment.order_id === orderId,
    captured: payment.status === "captured",
    amountMatch: payment.amount === order.amount && order.currency === "INR",
    planOrder:
      Boolean(userId) &&
      PAID_TIERS.includes(tier) &&
      PLAN_DURATIONS[tier].includes(plan),
  };
  if (!Object.values(checks).every(Boolean)) {
    logger.error("Payment verification failed", null, checks, "PAYMENT");
    return null;
  }

  return {
    userId: String(userId),
    tier,
    plan,
    resumeId: resumeId ? String(resumeId) : null,
    amount: order.amount / 100, // Razorpay amounts are in paise
    paidAt: new Date(payment.created_at * 1000),
  };
}

export const PAYMENT_ALREADY_USED = "PAYMENT_ALREADY_USED";

/** A reason not to start a plan that trying again won't change. */
const refusal = (message, code) =>
  Object.assign(new Error(message), {code, final: true});

const paymentAlreadyUsed = () =>
  refusal(
    "This payment has already been used to activate a plan",
    PAYMENT_ALREADY_USED
  );

/**
 * Create subscription after successful payment. Each payment works once: a second call
 * with the same paymentId throws PAYMENT_ALREADY_USED and changes nothing.
 * @param {string} userId - User ID
 * @param {string} tier - Subscription tier
 * @param {string} plan - Plan duration
 * @param {string} paymentId - Razorpay payment ID
 * @param {string} orderId - Razorpay order ID
 * @param {number} amount - Amount paid
 * @param {string} resumeId - Resume to unlock, for the one-time plan
 * @param {Object} options
 * @param {Date} options.paidAt - When the payment was made
 * @param {boolean} options.keepNewerPlan - Refuse if a plan started after this payment is running
 * @returns {Promise<Object>} - Created subscription
 */
export async function createSubscription(
  userId,
  tier,
  plan,
  paymentId,
  orderId,
  amount,
  resumeId = null,
  {paidAt = new Date(), keepNewerPlan = false} = {}
) {
  try {
    // Generate unique receipt ID
    const receiptId = generateReceiptId();
    console.log(`📧 Generated Receipt ID: ${receiptId}`);

    const startDate = new Date();
    assertPaidPlan(tier, plan);
    let endDate;
    const normalizedResumeId = resumeId || null;

    // Saved together or not at all, so a failed attempt never uses up the payment.
    const {user, subscription} = await Subscription.db.transaction(async (db) => {
      // First, so that a repeated payment is always reported as one, whatever changed since.
      // The unique index guarantees the first part. The check also covers a database that
      // doesn't have the index yet because of old duplicates.
      const used = await Subscription.exists({
        $or: [
          {paymentMethod: "razorpay", paymentId},
          // The removed /renew endpoint set lastBillingDate and overwrote the payment id, so
          // whatever this user paid before that counts as used.
          {userId, lastBillingDate: {$gte: paidAt}},
        ],
      }).session(db);
      if (used) {
        throw paymentAlreadyUsed();
      }

      const user = await User.findById(userId).session(db);
      if (!user) {
        throw refusal("User not found");
      }
      if (tier === "one-time") {
        await assertOwnedResume(userId, normalizedResumeId);
      }

      const current = user.subscription;
      // createOrder refuses this too, but Pro may have started after the pass was ordered.
      if (tier === "one-time" && hasOwnPro(current, startDate)) {
        throw refusal("A running Pro plan already includes the One-Time Pass");
      }

      if (
        keepNewerPlan &&
        PAID_TIERS.includes(current?.tier) &&
        current.source !== PROMO_SOURCE &&
        current.startDate > paidAt &&
        (!current.endDate || current.endDate > startDate)
      ) {
        throw refusal("The customer already has a newer plan, so they may have paid twice");
      }

      // Buying Pro again early adds the new time to the days left.
      const addsToPro = tier === "pro" && hasOwnPro(current, startDate) && current.endDate;
      endDate = getEndDateForPlan(plan, addsToPro ? current.endDate : startDate);

      // Create subscription record
      const [subscription] = await Subscription.create(
        [
          {
            userId,
            tier,
            plan,
            status: "active",
            startDate,
            endDate,
            amount,
            currency: "INR",
            paymentMethod: "razorpay",
            paymentId,
            orderId,
            receiptId, // Add receipt ID
            autoRenew: plan === "monthly" || plan === "yearly",
            unlockedResumeId: tier === "one-time" ? normalizedResumeId : null,
            assignmentStatus:
              tier === "one-time" && normalizedResumeId ? "assigned" : "pending",
            assignedAt:
              tier === "one-time" && normalizedResumeId ? startDate : null,
          },
        ],
        {session: db}
      );

      if (tier === "one-time" && normalizedResumeId) {
        await Resume.findOneAndUpdate(
          {_id: normalizedResumeId, userId},
          {
            $set: {
              "subscriptionInfo.subscriptionId": subscription._id,
              "subscriptionInfo.createdWithTier": "one-time",
              "subscriptionInfo.createdWithSubscription": true,
              "subscriptionInfo.linkedAt": startDate,
            },
          },
          {session: db}
        );
      }

      // Update user subscription
      user.subscription = {
        tier,
        plan,
        status: "active",
        startDate,
        endDate,
        paymentId,
        orderId,
        receiptId, // Add receipt ID to user model
        autoRenew: subscription.autoRenew,
      };

      // Reset usage counters when new subscription is purchased
      // This allows users to buy the same plan again (e.g., one-time plan)
      // Reset both monthly/daily and total counters
      user.usage = getResetUsage(user.usage);

      await user.save({session: db});
      return {user, subscription};
    });

    console.log(
      `✅ Subscription created for user ${userId}: ${tier} (${plan})`
    );
    console.log(`🔄 Usage counters reset for new subscription`);

    // Send payment confirmation email
    try {
      await sendPaymentConfirmationEmail(user.email, user.name, {
        receiptId,
        tier,
        plan,
        amount,
        paymentId,
        orderId,
        transactionDate: startDate,
        startDate,
        endDate,
      });
      console.log(`📧 Payment confirmation email sent to ${user.email}`);
    } catch (emailError) {
      logger.error("Failed to send payment confirmation email", emailError, {}, "PAYMENT");
      // Don't throw error - payment was successful even if email fails
    }

    return subscription;
  } catch (error) {
    // The index refused a payment that another request used at the same moment.
    if (error.code === 11000 && error.keyPattern?.paymentId) {
      throw paymentAlreadyUsed();
    }
    if (error.final) throw error;
    logger.error("Subscription creation error", error, {}, "PAYMENT");
    throw new Error(`Failed to create subscription: ${error.message}`);
  }
}

/**
 * Cancel subscription
 * @param {string} userId - User ID
 * @param {string} reason - Cancellation reason
 * @returns {Promise<Object>} - Updated subscription
 */
export async function cancelSubscription(userId, reason = "User requested") {
  try {
    const user = await User.findById(userId);
    if (!user) {
      throw new Error("User not found");
    }

    // Get active subscription
    const subscription = await Subscription.getActiveSubscription(userId);
    if (!subscription) {
      throw new Error("No active subscription found");
    }

    if (subscription.tier !== "pro") {
      throw new Error("Only active Pro subscriptions can be cancelled");
    }
    if (subscription.source === PROMO_SOURCE) {
      throw new Error("a college offer is free and ends by itself, so there is nothing to cancel");
    }

    // Cancel subscription
    await subscription.cancel(reason);
    // After buying Pro again early there are two records for the same running plan.
    await Subscription.updateMany(
      {userId, tier: "pro", status: "active", source: {$ne: PROMO_SOURCE}},
      {$set: {status: "cancelled", cancelledAt: new Date(), cancelReason: reason, cancelledBy: "user", autoRenew: false}}
    );

    // Update user
    user.subscription.status = "cancelled";
    user.subscription.cancelledAt = new Date();
    user.subscription.autoRenew = false;

    await user.save();

    console.log(`✅ Subscription cancelled for user ${userId}`);

    return subscription;
  } catch (error) {
    logger.error("Subscription cancellation error", error, {}, "PAYMENT");
    throw new Error(`Failed to cancel subscription: ${error.message}`);
  }
}

/**
 * Handle Razorpay webhook events
 * @param {Object} event - Webhook event
 * @param {string} signature - Razorpay signature
 * @returns {Promise<void>}
 */
export async function handleWebhook(event, signature, rawBody = null) {
  try {
    // Verify webhook signature
    const body = rawBody || JSON.stringify(event);
    const isValid = verifyWebhookSignature(body, signature);
    if (!isValid) {
      throw new Error("Invalid webhook signature");
    }

    const {event: eventType, payload} = event;

    console.log(`📨 Razorpay webhook: ${eventType}`);

    switch (eventType) {
      case "payment.captured":
        await handlePaymentCaptured(payload.payment.entity);
        break;

      case "payment.failed":
        await handlePaymentFailed(payload.payment.entity);
        break;

      case "subscription.activated":
        // Handle subscription activation
        console.log("Subscription activated:", payload.subscription.entity.id);
        break;

      case "subscription.cancelled":
        // Handle subscription cancellation
        console.log("Subscription cancelled:", payload.subscription.entity.id);
        break;

      default:
        console.log(`Unhandled webhook event: ${eventType}`);
    }
  } catch (error) {
    logger.error("Webhook handling error", error, {}, "PAYMENT");
    throw error;
  }
}

/**
 * Verify webhook signature
 * @param {string} body - Request body
 * @param {string} signature - Razorpay signature
 * @returns {boolean} - True if valid
 */
function verifyWebhookSignature(body, signature) {
  try {
    const generated_signature = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(body)
      .digest("hex");

    return generated_signature === signature;
  } catch (error) {
    logger.error("Webhook signature verification error", error, {}, "PAYMENT");
    return false;
  }
}

/**
 * Handle payment captured event: start the plan if the browser hasn't, e.g. because the
 * customer closed it right after paying. An error makes Razorpay send the event again.
 */
async function handlePaymentCaptured({id: paymentId, order_id: orderId}) {
  const paid = orderId ? await getPaidOrder(paymentId, orderId) : null;
  if (!paid) return; // Refunded meanwhile, or not a plan purchase

  const {userId, tier, plan, resumeId, amount, paidAt} = paid;
  try {
    await createSubscription(userId, tier, plan, paymentId, orderId, amount, resumeId, {
      paidAt,
      keepNewerPlan: true,
    });
  } catch (error) {
    if (error.code === PAYMENT_ALREADY_USED) return; // The browser was first
    if (!error.final) throw error;
    await notifyPaymentWithoutPlan({userId, paymentId, orderId, tier, plan, amount, reason: error.message});
  }
}

/**
 * Handle payment failed event. Plans start only once Razorpay has captured the money, so a
 * failure never ends one: it is an earlier try, or arrives after the payment went through.
 */
async function handlePaymentFailed(payment) {
  logger.error("Razorpay reported a failed payment", null, {}, "PAYMENT");
  await notifyPaymentFailure({payment});
}

/**
 * Get payment details from Razorpay
 * @param {string} paymentId - Razorpay payment ID
 * @returns {Promise<Object>} - Payment details
 */
export async function getPaymentDetails(paymentId) {
  try {
    const payment = await razorpay.payments.fetch(paymentId);
    return payment;
  } catch (error) {
    logger.error("Get payment details error", error, {}, "PAYMENT");
    throw new Error(`Failed to get payment details: ${error.message}`);
  }
}

/**
 * Refund payment
 * @param {string} paymentId - Razorpay payment ID
 * @param {number} amount - Amount to refund (in paise)
 * @returns {Promise<Object>} - Refund details
 */
export async function refundPayment(paymentId, amount = null) {
  try {
    const refund = await razorpay.payments.refund(paymentId, {
      amount: amount, // null for full refund
      speed: "normal",
    });

    console.log(
      `✅ Refund initiated: ${refund.id} for ₹${refund.amount / 100}`
    );
    return refund;
  } catch (error) {
    logger.error("Refund error", error, {}, "PAYMENT");
    throw new Error(`Failed to process refund: ${error.message}`);
  }
}

export default {
  createOrder,
  verifyPaymentSignature,
  getPaidOrder,
  createSubscription,
  cancelSubscription,
  handleWebhook,
  getPaymentDetails,
  refundPayment,
  getDynamicPricing,
  getPlanAmount,
  getPlanAmountAsync,
  assertPaidPlan,
  assertPaidPlanAsync,
  PRICING,
};
