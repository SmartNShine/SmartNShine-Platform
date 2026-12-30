import crypto from "node:crypto";
import PromoAuthTransaction from "../models/PromoAuthTransaction.model.js";
import PromoCampaign from "../models/PromoCampaign.model.js";
import PromoEvent from "../models/PromoEvent.model.js";
import PromoRedemption from "../models/PromoRedemption.model.js";
import User from "../models/User.model.js";
import { generateToken } from "../middleware/auth.middleware.js";
import logger from "../utils/logger.js";
import { notifyNewUser } from "./adminNotification.service.js";
import { sendOfferCodeEmail } from "./email.service.js";
import {
  googleAuthorizationUrl, identityProblem, IdentityError, isGoogleConfigured, verifyGoogleSignIn,
} from "./googleIdentity.service.js";
import {
  campaignProblem, hashToken, keyedHash, PromoError, randomToken, recordPromoEvent, redeemSeat,
  resolveInvitation, sameHash, seatsFullMessage, TOKEN_RE,
} from "./promoCampaign.service.js";

/**
 * The student's side of a college offer: start Google sign-in, come back, confirm the
 * mailbox if the campaign asks for it, then claim.
 *
 * Two secrets tie the trip to one browser. An HttpOnly cookie must match when Google
 * returns, and a secret that never leaves the student's tab (sent only as a SHA-256
 * "challenge" at the start) is needed to collect the result. So nobody can sign a
 * student into someone else's account, or pick up a result from a leaked link.
 */

const SIGN_IN_MINUTES = 10;
const CLAIM_MINUTES = 20;
export const OTP = { minutes: 5, attempts: 5, cooldownSeconds: 60, sendsPerSession: 5, sendsPerEmailPerHour: 8 };

const minutesFrom = (now, minutes) => new Date(now.getTime() + minutes * 60 * 1000);

const signInError = (code, status, message) => new PromoError(code, { status, message });
const expired = () => signInError("session_expired", 410, "Your sign-in timed out. Please sign in again.");

/** Step 1. Check the link and return where to send the student, plus the cookie value. */
export async function startSignIn({ slug, invite, clientChallenge, ip, now = new Date() }) {
  if (!isGoogleConfigured()) {
    throw signInError("auth_unavailable", 503, "Google sign-in isn't available right now.");
  }
  if (typeof clientChallenge !== "string" || !TOKEN_RE.test(clientChallenge)) {
    throw signInError("auth_failed", 400, "Google sign-in didn't complete. Please try again.");
  }
  const { invitation, campaign } = await resolveInvitation(slug, invite, now);
  const closed = campaignProblem(campaign, now);
  if (closed) throw new PromoError(closed, closed === "seats_full" ? { message: seatsFullMessage(campaign) } : {});

  const [state, cookie, nonce, codeVerifier] = [randomToken(), randomToken(), randomToken(), randomToken()];
  await PromoAuthTransaction.create({
    campaignId: campaign._id,
    invitationId: invitation._id,
    stateHash: hashToken(state),
    cookieHash: hashToken(cookie),
    nonce,
    codeVerifier,
    clientChallenge,
    expiresAt: minutesFrom(now, SIGN_IN_MINUTES),
  });
  await recordPromoEvent("auth_started", { campaignId: campaign._id, invitationId: invitation._id, ip });
  return {
    url: googleAuthorizationUrl({ state, nonce, codeVerifier, allowedDomains: campaign.allowedDomains }),
    cookie,
    maxAgeMs: SIGN_IN_MINUTES * 60 * 1000,
  };
}

/**
 * Step 2. Google sent the student back. Always returns a result to show, never throws:
 * `{ slug, session }` when the account is eligible, otherwise `{ slug, error }`.
 */
export async function finishSignIn({ code, state, error, cookie, ip, now = new Date() }) {
  if (typeof state !== "string" || !TOKEN_RE.test(state) || typeof cookie !== "string") return { error: "session_expired" };

  // Taking the transaction out of "started" is atomic, so a replayed callback finds nothing.
  const transaction = await PromoAuthTransaction.findOneAndUpdate(
    { stateHash: hashToken(state), cookieHash: hashToken(cookie), status: "started", expiresAt: { $gt: now } },
    { $set: { status: "exchanging" } },
    { new: true },
  );
  if (!transaction) return { error: "session_expired" };

  const campaign = await PromoCampaign.findById(transaction.campaignId);
  if (!campaign) return { error: "auth_failed" };
  const fail = async (reason, email) => {
    transaction.status = "failed";
    await transaction.save();
    await recordPromoEvent("auth_failed", {
      campaignId: campaign._id, invitationId: transaction.invitationId, reason, email, ip,
    });
    return { slug: campaign.slug, error: reason };
  };

  if (error) return fail(error === "access_denied" ? "auth_cancelled" : "auth_failed");
  if (typeof code !== "string" || !code) return fail("auth_failed");

  let identity;
  try {
    identity = await verifyGoogleSignIn({ code, codeVerifier: transaction.codeVerifier, nonce: transaction.nonce });
  } catch (failure) {
    if (!(failure instanceof IdentityError)) throw failure;
    logger.warn("Offer sign-in rejected", { reason: failure.reason, detail: failure.detail }, "PROMO");
    return fail("auth_failed");
  }
  const problem = identityProblem(identity, campaign.allowedDomains);
  if (problem) return fail(problem, identity.email);

  const session = randomToken();
  transaction.set({
    status: "verified",
    sessionHash: hashToken(session),
    identity: { sub: identity.sub, email: identity.email, name: identity.name, picture: identity.picture },
    expiresAt: minutesFrom(now, CLAIM_MINUTES),
  });
  await transaction.save();
  await recordPromoEvent("auth_succeeded", {
    campaignId: campaign._id, invitationId: transaction.invitationId, email: identity.email, ip,
  });
  return { slug: campaign.slug, session };
}

/** The signed-in session, only for the tab that started it. */
async function loadSession({ session, verifier }, now) {
  if (typeof session !== "string" || !TOKEN_RE.test(session) || typeof verifier !== "string" || !TOKEN_RE.test(verifier)) {
    throw expired();
  }
  const transaction = await PromoAuthTransaction.findOne({
    sessionHash: hashToken(session), status: { $in: ["verified", "claimed"] }, expiresAt: { $gt: now },
  });
  if (!transaction || !sameHash(hashToken(verifier), transaction.clientChallenge)) throw expired();
  const campaign = await PromoCampaign.findById(transaction.campaignId);
  if (!campaign) throw expired();
  return { transaction, campaign };
}

/* ---------- Email code (optional per campaign) ---------- */

const otpError = (code, message, extra) => Object.assign(new PromoError(code, { status: 400, message }), extra);
const codeHash = (transaction, code) => keyedHash("otp", `${transaction._id}:${code}`);

/**
 * Email a six-digit code to the verified college address. This confirms the mailbox once
 * more; it is not a second factor, because Google sign-in already opens the same mailbox.
 */
export async function sendEmailCode({ session, verifier, ip, now = new Date(), deliver = sendOfferCodeEmail }) {
  const { transaction, campaign } = await loadSession({ session, verifier }, now);
  if (campaign.additionalVerification !== "email_otp" || transaction.otp?.verifiedAt) return { alreadyVerified: true };

  const { email } = transaction.identity;
  const sentToEmail = await PromoEvent.countDocuments({
    emailHash: keyedHash("email", email), type: "otp_sent", createdAt: { $gt: minutesFrom(now, -60) },
  });
  if (sentToEmail >= OTP.sendsPerEmailPerHour) {
    throw otpError("otp_limit", "Too many codes were sent to this email. Please try again in an hour.");
  }

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  // The cooldown and the send limit are part of the update, so parallel clicks send one email.
  const claimed = await PromoAuthTransaction.findOneAndUpdate(
    {
      _id: transaction._id,
      "otp.verifiedAt": null,
      $and: [
        { $or: [{ "otp.lastSentAt": null }, { "otp.lastSentAt": { $lte: new Date(now.getTime() - OTP.cooldownSeconds * 1000) } }] },
        { $or: [{ "otp.sentCount": null }, { "otp.sentCount": { $lt: OTP.sendsPerSession } }] },
      ],
    },
    {
      $set: {
        "otp.codeHash": codeHash(transaction, code),
        "otp.expiresAt": minutesFrom(now, OTP.minutes),
        "otp.lastSentAt": now,
        "otp.attempts": 0,
      },
      $inc: { "otp.sentCount": 1 },
    },
    { new: true },
  );
  if (!claimed) {
    if ((transaction.otp?.sentCount ?? 0) >= OTP.sendsPerSession) {
      throw otpError("otp_limit", "Too many codes were sent. Please sign in with Google again.");
    }
    const waited = Math.floor((now - (transaction.otp?.lastSentAt ?? now)) / 1000);
    const retryAfter = Math.max(1, OTP.cooldownSeconds - waited);
    throw otpError("otp_cooldown", `Please wait ${retryAfter} seconds before asking for another code.`, { retryAfter });
  }

  try {
    await deliver({ email, name: transaction.identity.name, code, minutes: OTP.minutes, offer: campaign.name });
  } catch (error) {
    logger.error("Could not send offer code email", error, {}, "PROMO");
    // The code never arrived, so let the student retry at once.
    await PromoAuthTransaction.updateOne({ _id: transaction._id }, { $set: { "otp.lastSentAt": null, "otp.codeHash": null } });
    throw new PromoError("otp_not_sent", { status: 502, message: "We couldn't send the code. Please try again." });
  }
  await recordPromoEvent("otp_sent", { campaignId: campaign._id, email, ip });
  return { sentTo: email, expiresInSeconds: OTP.minutes * 60, retryAfter: OTP.cooldownSeconds };
}

export async function checkEmailCode({ session, verifier, code, ip, now = new Date() }) {
  const { transaction, campaign } = await loadSession({ session, verifier }, now);
  if (transaction.otp?.verifiedAt) return { verified: true };
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) throw otpError("otp_wrong", "Enter the 6-digit code from the email.");

  // Count the attempt before comparing, so parallel guesses cannot exceed the limit.
  const attempt = await PromoAuthTransaction.findOneAndUpdate(
    {
      _id: transaction._id,
      "otp.verifiedAt": null,
      "otp.codeHash": { $type: "string" },
      "otp.expiresAt": { $gt: now },
      "otp.attempts": { $lt: OTP.attempts },
    },
    { $inc: { "otp.attempts": 1 } },
    { new: true },
  );
  if (!attempt) throw otpError("otp_expired", "This code no longer works. Ask for a new one.");

  if (!sameHash(attempt.otp.codeHash, codeHash(transaction, code))) {
    await recordPromoEvent("otp_failed", { campaignId: campaign._id, email: transaction.identity.email, ip });
    const left = OTP.attempts - attempt.otp.attempts;
    throw otpError("otp_wrong", left
      ? `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.`
      : "That code isn't right. Ask for a new one.", { attemptsLeft: left });
  }
  // Clearing the hash in the same update means a code works only once.
  await PromoAuthTransaction.updateOne(
    { _id: transaction._id, "otp.codeHash": attempt.otp.codeHash },
    { $set: { "otp.verifiedAt": now, "otp.codeHash": null } },
  );
  return { verified: true };
}

/* ---------- Claim ---------- */

/** The same shape a normal login returns, so the website can sign the student in directly. */
const signedIn = (user) => ({
  token: generateToken(user._id, user.email),
  user: {
    id: user._id, _id: user._id, email: user.email, name: user.name, role: user.role, status: user.status,
    profilePicture: user.profilePicture, subscription: { tier: user.subscription.tier, status: user.subscription.status },
  },
});

const claimResult = ({ campaign, redemption, subscription }) => ({
  institutionName: campaign.institutionName,
  name: redemption.name,
  seatNumber: redemption.seatNumber,
  seats: campaign.maxRedemptions,
  startsLater: subscription.status === "pending",
  asksToShare: Boolean(campaign.institutionId),
  startDate: subscription.startDate,
  endDate: subscription.endDate,
});

/** Step 3. Claim the seat, turn the plan on and sign the student in. Safe to repeat. */
export async function claimOffer({ session, verifier, ip, now = new Date() }) {
  const { transaction, campaign } = await loadSession({ session, verifier }, now);
  const { identity } = transaction;

  if (transaction.status === "claimed") {
    // The first answer got lost on the way (a refresh, a dropped connection): give it again.
    const redemption = await PromoRedemption.findById(transaction.redemptionId).populate("subscriptionId");
    const user = redemption && await User.findById(redemption.userId);
    if (!user) throw expired();
    return {
      status: "claimed", ...claimResult({ campaign, redemption, subscription: redemption.subscriptionId }), ...signedIn(user),
    };
  }
  if (campaign.additionalVerification === "email_otp" && !transaction.otp?.verifiedAt) {
    return { status: "code_required", email: identity.email };
  }

  try {
    const claimed = await redeemSeat({
      campaignId: campaign._id,
      invitationId: transaction.invitationId,
      identity,
      now,
      onClaimed: (redemption, db) => PromoAuthTransaction.updateOne(
        { _id: transaction._id }, { $set: { status: "claimed", redemptionId: redemption._id } }, { session: db },
      ),
    });
    if (claimed.created) notifyNewUser(claimed.user, "college_promotion");
    await recordPromoEvent("claimed", {
      campaignId: campaign._id, invitationId: transaction.invitationId, userId: claimed.user._id, email: identity.email, ip,
    });
    return {
      status: "claimed", ...claimResult(claimed), passwordRemoved: claimed.passwordRemoved, ...signedIn(claimed.user),
    };
  } catch (error) {
    if (!(error instanceof PromoError)) throw error;
    if (error.code === "already_redeemed") {
      // A double click: the other request from this same sign-in took the seat.
      const latest = await PromoAuthTransaction.exists({ _id: transaction._id, status: "claimed" });
      if (latest) return claimOffer({ session, verifier, ip, now });
    }
    await recordPromoEvent("claim_refused", {
      campaignId: campaign._id, invitationId: transaction.invitationId, reason: error.code, email: identity.email, ip,
    });
    if (error.code === "already_redeemed") {
      // They proved who they are, so take them to their account instead of a dead end.
      const user = await User.findOne({ googleId: identity.sub, status: { $ne: "disabled" } });
      return { status: "already_claimed", message: error.message, ...(user ? signedIn(user) : {}) };
    }
    throw error;
  }
}
