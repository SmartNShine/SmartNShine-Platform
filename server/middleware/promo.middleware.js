import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { normalizeIp } from "../utils/clientIp.js";
import { getClientUrl } from "../utils/oauthRedirect.js";

/**
 * Limits for the public offer endpoints. A whole college can share one address, so the
 * per-address limits are wide. What protects a single account is stricter and lives in
 * promoOffer.service.js: one-use tokens, five tries per code, and code limits per email.
 */
const asJson = (_req, res) => res.status(429).json({
  success: false, code: "rate_limited", message: "Too many requests from your network. Please wait a few minutes and try again.",
});
/** Sign-in steps are page loads, so send the student back to the offer page, not to raw JSON. */
const asRedirect = (req, res) => res.redirect(
  303, `${getClientUrl()}/offer${req.params.slug ? `/${encodeURIComponent(req.params.slug)}` : ""}#error=rate_limited`,
);

const perAddress = (limit, handler = asJson) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit,
  keyGenerator: (req) => ipKeyGenerator(normalizeIp(req.ip)),
  standardHeaders: true,
  legacyHeaders: false,
  handler,
});

export const offerViewLimiter = perAddress(1500);
export const offerSignInLimiter = perAddress(500, asRedirect);
export const offerCodeLimiter = perAddress(400);
