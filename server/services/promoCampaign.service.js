import crypto from "node:crypto";
import mongoose from "mongoose";
import PromoCampaign from "../models/PromoCampaign.model.js";
import PromoEvent from "../models/PromoEvent.model.js";
import PromoInvitation from "../models/PromoInvitation.model.js";
import PromoRedemption from "../models/PromoRedemption.model.js";
import Subscription from "../models/Subscription.model.js";
import User from "../models/User.model.js";
import { describePromoLimits, planLengthInDays, PROMO_SOURCE } from "../config/plans.js";
import { getClientUrl } from "../utils/oauthRedirect.js";
import { getSessionSecret } from "../utils/requiredSecrets.js";
import logger from "../utils/logger.js";

/**
 * College promotional campaigns: who may claim, claiming a seat, and the plan it gives.
 * Google sign-in and the browser side live in promoOffer.service.js.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const MESSAGES = {
  invalid_invitation: "This invitation link isn't valid. Open the link from your college email again, or ask your college for a new one.",
  invitation_revoked: "This invitation link has been replaced. Ask your college for the current one.",
  invitation_expired: "This invitation link has expired.",
  campaign_not_started: "This offer hasn't started yet.",
  campaign_paused: "This offer is paused right now. Please try again later.",
  campaign_expired: "This offer has ended.",
  not_invited: "This email isn't on the college's list for this offer.",
  email_mismatch: "This invitation belongs to a different college email. Sign in with the address it was sent to.",
  already_redeemed: "You've already claimed this offer.",
  existing_plan: "You already have a plan running, so we left it as it is and didn't use a seat.",
  account_conflict: "Your college email is linked to a different Google account on SmartNShine. Contact support to fix it.",
  account_blocked: "This SmartNShine account is disabled. Contact support.",
  staff_account: "Staff accounts can't claim student offers.",
  seats_full: "All free subscriptions have been claimed.",
};

export class PromoError extends Error {
  constructor(code, { status = 403, message } = {}) {
    super(message || MESSAGES[code] || "Something went wrong. Please try again.");
    this.code = code;
    this.status = status;
  }
}

export const seatsFullMessage = (campaign) =>
  `All ${campaign.maxRedemptions} exclusive free subscriptions have been claimed. ` +
  "You can still continue with SmartNShine by choosing one of our regular plans.";

const refuse = (code, campaign) =>
  new PromoError(code, code === "seats_full" && campaign ? { message: seatsFullMessage(campaign) } : {});

/* ---------- Tokens ---------- */

export const randomToken = () => crypto.randomBytes(32).toString("base64url");
export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
/** For 256-bit random tokens, which cannot be guessed back from their hash. */
export const hashToken = (token) => crypto.createHash("sha256").update(token).digest("base64url");
/** For short or guessable values (codes, emails, IPs): useless without the server secret. */
export const keyedHash = (purpose, value) =>
  crypto.createHmac("sha256", getSessionSecret()).update(`promo:${purpose}:${value}`).digest("base64url");
export const sameHash = (a, b) =>
  typeof a === "string" && typeof b === "string" && a.length === b.length &&
  crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const invitationLink = (slug, token) => `${getClientUrl()}/offer/${slug}?invite=${token}`;

/** Never fails the request it belongs to. */
export async function recordPromoEvent(type, { campaignId, invitationId, userId, reason, email, ip }) {
  try {
    await PromoEvent.create({
      type, campaignId, invitationId, userId, reason,
      emailHash: email ? keyedHash("email", email) : undefined,
      emailDomain: email ? email.slice(email.lastIndexOf("@") + 1) : undefined,
      ipHash: ip ? keyedHash("ip", ip) : undefined,
    });
  } catch (error) {
    logger.error("Could not record promotion event", error, { type, campaignId: String(campaignId) }, "PROMO");
  }
}

/* ---------- Eligibility ---------- */

/** Why nobody can claim this campaign right now, or null when it is open. */
export function campaignProblem(campaign, now = new Date()) {
  if (!campaign || campaign.status === "draft") return "invalid_invitation";
  if (campaign.status === "expired" || (campaign.expiresAt && campaign.expiresAt <= now)) return "campaign_expired";
  if (campaign.status === "paused") return "campaign_paused";
  if (campaign.startsAt && campaign.startsAt > now) return "campaign_not_started";
  if (campaign.redeemedCount >= campaign.maxRedemptions) return "seats_full";
  return null;
}

export function invitationProblem(invitation, now = new Date()) {
  if (!invitation) return "invalid_invitation";
  if (invitation.revokedAt) return "invitation_revoked";
  if (invitation.expiresAt && invitation.expiresAt <= now) return "invitation_expired";
  return null;
}

/** Find the campaign and invitation behind a link. Throws unless the link itself is good. */
export async function resolveInvitation(slug, token, now = new Date()) {
  if (typeof slug !== "string" || typeof token !== "string" || !TOKEN_RE.test(token)) {
    throw refuse("invalid_invitation");
  }
  const invitation = await PromoInvitation.findOne({ tokenHash: hashToken(token) });
  const campaign = invitation && await PromoCampaign.findById(invitation.campaignId);
  if (!campaign || campaign.slug !== slug || campaign.status === "draft") throw refuse("invalid_invitation");
  const problem = invitationProblem(invitation, now);
  if (problem) throw refuse(problem);
  return { invitation, campaign };
}

const maskEmail = (email) => email.replace(/^(.)[^@]*/, "$1•••");

/** The only campaign fields a visitor with a valid link can see. */
export function publicOffer(campaign, invitation, now = new Date()) {
  const problem = campaignProblem(campaign, now);
  return {
    slug: campaign.slug,
    name: campaign.name,
    institutionName: campaign.institutionName,
    shortName: campaign.institutionShortName || campaign.institutionName,
    logoUrl: campaign.logoUrl || null,
    allowedDomains: campaign.allowedDomains,
    seats: campaign.maxRedemptions,
    seatsLeft: Math.max(0, campaign.maxRedemptions - campaign.redeemedCount),
    durationDays: campaign.durationDays,
    startsAt: campaign.startsAt,
    expiresAt: campaign.expiresAt,
    needsEmailCode: campaign.additionalVerification === "email_otp",
    startsAfterExistingPlan: campaign.existingPlanPolicy === "start_after_existing",
    limits: describePromoLimits(campaign.limits, campaign.durationDays),
    invitedEmail: invitation?.email ? maskEmail(invitation.email) : null,
    asksToShare: Boolean(campaign.institutionId),
    state: problem || "open",
    message: problem ? refuse(problem, campaign).message : null,
  };
}

/* ---------- Claiming a seat ---------- */

/** A plan the student already has that this offer must not replace. */
function runningPlan(user, now) {
  const plan = user.subscription;
  if (!["one-time", "pro"].includes(plan?.tier) || !["active", "cancelled"].includes(plan.status)) return null;
  return !plan.endDate || plan.endDate > now ? plan : null;
}

const userPlanFrom = (subscription) => ({
  tier: subscription.tier,
  plan: subscription.plan,
  status: "active",
  startDate: subscription.startDate,
  endDate: subscription.endDate,
  receiptId: subscription.receiptId,
  autoRenew: false,
  source: PROMO_SOURCE,
  campaignId: subscription.campaignId,
  limits: subscription.limits?.toObject?.() ?? subscription.limits,
});

/** Find or create the account for a verified Google identity. Runs inside the redemption transaction. */
async function accountFor(identity, db) {
  let user = await User.findOne({ googleId: identity.sub }).session(db);
  let created = false;
  let passwordRemoved = false;

  if (!user) {
    user = await User.findOne({ email: identity.email }).session(db);
    if (user?.googleId) throw refuse("account_conflict");
    if (user) {
      // Sign-up never confirmed who owns this mailbox, so whoever set this password may not be
      // the student. Google has now confirmed the owner: only they keep access.
      passwordRemoved = Boolean(user.password);
      user.password = undefined;
      user.resetPasswordToken = undefined;
      user.resetPasswordExpires = undefined;
      user.googleId = identity.sub;
      user.provider = "google";
      user.profilePicture ||= identity.picture || undefined;
    } else {
      created = true;
      user = new User({
        googleId: identity.sub,
        email: identity.email,
        name: identity.name || identity.email.split("@")[0],
        provider: "google",
        profilePicture: identity.picture || undefined,
      });
    }
  }
  if (user.role !== "user") throw refuse("staff_account");
  if (user.status === "disabled") throw refuse("account_blocked");
  user.lastLogin = new Date();
  return { user, created, passwordRemoved };
}

async function assertInvited(campaign, invitation, email, db) {
  if (invitation.type === "individual") {
    if (invitation.email !== email) throw refuse("email_mismatch");
    return;
  }
  if (!campaign.invitedEmailsOnly) return;
  const listed = await PromoInvitation.findOne({
    campaignId: campaign._id, type: "individual", email, revokedAt: null,
  }).session(db);
  if (invitationProblem(listed)) throw refuse("not_invited");
}

/**
 * Claim one seat for a verified identity. Either everything below is saved (seat, account,
 * plan, redemption) or nothing is. The seat counter is a conditional update on the campaign
 * document, so simultaneous claims conflict there and MongoDB runs them one after another.
 *
 * `onClaimed(redemption, db)` runs in the same transaction.
 */
export async function redeemSeat({ campaignId, invitationId, identity, now = new Date(), onClaimed }) {
  const claim = () => mongoose.connection.transaction(async (db) => {
    const invitation = await PromoInvitation.findById(invitationId).session(db);
    const current = await PromoCampaign.findById(campaignId).session(db);
    const badLink = invitationProblem(invitation, now);
    if (badLink) throw refuse(badLink);

    const { user, created, passwordRemoved } = await accountFor(identity, db);
    const earlier = await PromoRedemption.findOne({
      campaignId,
      $or: [{ googleSub: identity.sub }, { email: identity.email }, { userId: user._id }],
    }).session(db);
    if (earlier) throw refuse("already_redeemed");

    const closed = campaignProblem(current, now);
    if (closed) throw refuse(closed, current);
    if (!current.allowedDomains.includes(identity.email.split("@").at(-1))) throw refuse("wrong_domain");
    await assertInvited(current, invitation, identity.email, db);

    const running = runningPlan(user, now);
    if (running && (current.existingPlanPolicy !== "start_after_existing" || !running.endDate)) {
      throw refuse("existing_plan");
    }

    const campaign = await PromoCampaign.findOneAndUpdate(
      { _id: campaignId, status: "active", $expr: { $lt: ["$redeemedCount", "$maxRedemptions"] } },
      { $inc: { redeemedCount: 1 } },
      { session: db, new: true, timestamps: false },
    );
    if (!campaign) throw refuse("seats_full", current);

    const startDate = running ? running.endDate : now;
    const [subscription] = await Subscription.create([{
      userId: user._id,
      tier: campaign.tier,
      plan: campaign.plan,
      // A waiting plan is switched on by resumePromoPlan() once the current one ends.
      status: running ? "pending" : "active",
      startDate,
      endDate: new Date(startDate.getTime() + campaign.durationDays * DAY_MS),
      amount: 0,
      currency: "INR",
      paymentMethod: "manual", // Keeps ₹0 offers out of every revenue report.
      receiptId: `PROMO-${crypto.randomBytes(8).toString("hex").toUpperCase()}`,
      autoRenew: false,
      source: PROMO_SOURCE,
      campaignId: campaign._id,
      limits: campaign.limits,
      metadata: { durationDays: campaign.durationDays },
      notes: campaign.name,
    }], { session: db });

    if (!running) user.subscription = userPlanFrom(subscription);
    user.promoSubscriptionId = subscription._id;
    await user.save({ session: db });

    const [redemption] = await PromoRedemption.create([{
      campaignId: campaign._id,
      invitationId: invitation._id,
      userId: user._id,
      subscriptionId: subscription._id,
      email: identity.email,
      name: identity.name,
      googleSub: identity.sub,
      seatNumber: campaign.redeemedCount,
      redeemedAt: now,
    }], { session: db });
    await onClaimed?.(redemption, db);

    return { campaign, user, subscription, redemption, created, passwordRemoved };
  });

  try {
    return await claim();
  } catch (error) {
    if (error?.code !== 11000) throw error;
    // The same student claimed in another tab at the same moment. Look again: the second
    // run sees that claim and reports it, instead of a database error.
    return claim();
  }
}

/* ---------- Plan lifecycle ---------- */

/**
 * Switch a student back to their college plan when no other plan is running: their paid plan
 * ended first, or the offer was waiting for it to end. Returns true if the plan changed.
 */
export async function resumePromoPlan(user, now = new Date()) {
  if (!user.promoSubscriptionId || user.subscription?.tier !== "free") return false;

  let subscription = await Subscription.findById(user.promoSubscriptionId);
  if (subscription?.status === "pending") {
    // The full duration starts now, however long the earlier plan ran.
    const days = subscription.metadata?.durationDays;
    subscription = await Subscription.findOneAndUpdate(
      { _id: subscription._id, status: "pending" },
      { $set: { status: "active", startDate: now, endDate: new Date(now.getTime() + days * DAY_MS) } },
      { new: true },
    ) ?? await Subscription.findById(subscription._id);
  }
  if (subscription?.isActive()) {
    user.subscription = userPlanFrom(subscription);
  } else {
    user.promoSubscriptionId = undefined;
  }
  await user.save();
  return true;
}

/** The student's latest college offer, for their plan page. */
export async function promoPlanSummary(user, now = new Date()) {
  const subscription = await Subscription.findOne({ userId: user._id, source: PROMO_SOURCE })
    .sort({ createdAt: -1 }).populate("campaignId", "name institutionName").lean();
  if (!subscription) return null;
  const ended = !["active", "pending"].includes(subscription.status) ||
    (subscription.status === "active" && subscription.endDate <= now);
  return {
    name: subscription.campaignId?.name || subscription.notes,
    institutionName: subscription.campaignId?.institutionName || null,
    // False while a plan the student paid for is running.
    inUse: !ended && user.subscription?.source === PROMO_SOURCE,
    state: ended ? "ended" : subscription.status === "pending" ? "waiting" : "active",
    startDate: subscription.startDate,
    endDate: subscription.endDate,
    limits: describePromoLimits(subscription.limits, planLengthInDays(subscription)),
  };
}

/** End one student's college plan. Their seat stays used, and any paid plan is untouched. */
export async function revokePromoAccess(redemptionId, { reason = "Removed by admin", now = new Date() } = {}) {
  return mongoose.connection.transaction(async (db) => {
    const redemption = await PromoRedemption.findOneAndUpdate(
      { _id: redemptionId, status: "active" },
      { $set: { status: "revoked", revokedAt: now } },
      { session: db, new: true },
    );
    if (!redemption) return null;
    await Subscription.updateOne(
      { _id: redemption.subscriptionId, status: { $in: ["active", "pending"] } },
      { $set: { status: "cancelled", cancelledAt: now, cancelReason: reason, cancelledBy: "admin" } },
      { session: db },
    );
    const user = await User.findById(redemption.userId).session(db);
    if (user?.promoSubscriptionId?.equals(redemption.subscriptionId)) {
      if (user.subscription?.source === PROMO_SOURCE) {
        user.subscription = { tier: "free", plan: "free", status: "active", startDate: now, autoRenew: false };
      }
      user.promoSubscriptionId = undefined;
      await user.save({ session: db });
    }
    return redemption;
  });
}

/** Give one student more days. An ended plan starts again from today. */
export async function extendPromoAccess(redemptionId, days, now = new Date()) {
  return mongoose.connection.transaction(async (db) => {
    const redemption = await PromoRedemption.findOne({ _id: redemptionId, status: "active" }).session(db);
    const subscription = redemption && await Subscription.findById(redemption.subscriptionId).session(db);
    if (!subscription || subscription.status === "cancelled") return null;

    if (subscription.status === "pending") {
      subscription.metadata = { ...subscription.metadata, durationDays: subscription.metadata.durationDays + days };
      subscription.endDate = new Date(subscription.endDate.getTime() + days * DAY_MS);
    } else {
      const from = subscription.endDate > now ? subscription.endDate : now;
      subscription.status = "active";
      subscription.endDate = new Date(from.getTime() + days * DAY_MS);
    }
    await subscription.save({ session: db });

    const user = await User.findById(redemption.userId).session(db);
    if (user) {
      user.promoSubscriptionId = subscription._id;
      if (subscription.status === "active" && (user.subscription?.source === PROMO_SOURCE || !runningPlan(user, now))) {
        user.subscription = userPlanFrom(subscription);
      }
      await user.save({ session: db });
    }
    return subscription;
  });
}

/** Change the caps of students who already claimed, not only future ones. */
export async function applyLimitsToClaimed(campaign, db) {
  const limits = campaign.limits.toObject();
  await Subscription.updateMany(
    { campaignId: campaign._id, source: PROMO_SOURCE, status: { $in: ["active", "pending"] } },
    { $set: { limits } }, { session: db },
  );
  await User.updateMany(
    { "subscription.campaignId": campaign._id, "subscription.source": PROMO_SOURCE },
    { $set: { "subscription.limits": limits } }, { session: db },
  );
}
