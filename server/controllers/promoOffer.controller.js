import { PromoError, publicOffer, resolveInvitation } from "../services/promoCampaign.service.js";
import { checkEmailCode, claimOffer, finishSignIn, sendEmailCode, startSignIn } from "../services/promoOffer.service.js";
import { sharingStatus, startSharing, stopSharing } from "../services/promoSharing.service.js";
import { getClientUrl } from "../utils/oauthRedirect.js";
import logger from "../utils/logger.js";

const production = () => process.env.NODE_ENV === "production";
// The __Host- prefix makes browsers insist on HTTPS and on this exact host.
const cookieName = () => (production() ? "__Host-offer" : "offer");
const cookieOptions = () => ({ httpOnly: true, secure: production(), sameSite: "lax", path: "/" });

const readCookie = (req, name) =>
  req.headers.cookie?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);

/** Results travel in the URL fragment, which browsers never send to a server or a referrer. */
const backToOffer = (res, slug, fragment) =>
  res.redirect(303, `${getClientUrl()}/offer${slug ? `/${encodeURIComponent(slug)}` : ""}#${new URLSearchParams(fragment)}`);

const endpoint = (handler) => async (req, res) => {
  try {
    res.json({ success: true, ...(await handler(req)) });
  } catch (error) {
    if (error instanceof PromoError) {
      const { code, message, retryAfter, attemptsLeft } = error;
      return res.status(error.status).json({ success: false, code, message, retryAfter, attemptsLeft });
    }
    logger.error("College offer request failed", error, { route: req.route?.path }, "PROMO");
    return res.status(500).json({ success: false, code: "server_error", message: "Something went wrong. Please try again." });
  }
};

/** POST /api/offers/:slug/view { invite } */
export const viewOffer = endpoint(async (req) => {
  const { invitation, campaign } = await resolveInvitation(req.params.slug, req.body?.invite);
  return { offer: publicOffer(campaign, invitation) };
});

/**
 * POST /api/offers/:slug/sign-in { invite, challenge }
 * A normal form post, not a fetch: the browser must load this page for the cookie and
 * the redirect to Google to work. The token goes in the body, so it stays out of logs.
 */
export async function beginSignIn(req, res) {
  const { slug } = req.params;
  try {
    const { url, cookie, maxAgeMs } = await startSignIn({
      slug, invite: req.body?.invite, clientChallenge: req.body?.challenge, ip: req.ip,
    });
    res.cookie(cookieName(), cookie, { ...cookieOptions(), maxAge: maxAgeMs });
    return res.redirect(303, url);
  } catch (error) {
    if (!(error instanceof PromoError)) logger.error("College offer sign-in failed to start", error, {}, "PROMO");
    return backToOffer(res, slug, { error: error instanceof PromoError ? error.code : "auth_failed" });
  }
}

/** GET /api/offers/auth/callback — registered with Google as a redirect URI. */
export async function googleCallback(req, res) {
  const cookie = readCookie(req, cookieName());
  res.clearCookie(cookieName(), cookieOptions());
  try {
    const { code, state, error } = req.query;
    const { slug, session, error: problem } = await finishSignIn({ code, state, error, cookie, ip: req.ip });
    return backToOffer(res, slug, problem ? { error: problem } : { session });
  } catch (error) {
    logger.error("College offer Google callback failed", error, {}, "PROMO");
    return backToOffer(res, null, { error: "auth_failed" });
  }
}

const sessionOf = (req) => ({ session: req.body?.session, verifier: req.body?.verifier, ip: req.ip });

/** POST /api/offers/code/send { session, verifier } */
export const sendCode = endpoint((req) => sendEmailCode(sessionOf(req)));

/** POST /api/offers/code/check { session, verifier, code } */
export const checkCode = endpoint((req) => checkEmailCode({ ...sessionOf(req), code: req.body?.code }));

/** POST /api/offers/claim { session, verifier } */
export const claim = endpoint((req) => claimOffer(sessionOf(req)));

/* Sharing progress with the college. These two need the student's normal login. */

/** GET /api/offers/sharing */
export const viewSharing = endpoint(async (req) => ({ sharing: await sharingStatus(req.user.userId) }));

/** POST /api/offers/sharing { share, branchId, passingYear, rollNumber } */
export const answerSharing = endpoint(async (req) => {
  const { share, ...details } = req.body ?? {};
  if (typeof share !== "boolean") throw new PromoError("invalid_input", { status: 400, message: "Choose yes or no." });
  return { sharing: await (share ? startSharing(req.user.userId, details) : stopSharing(req.user.userId)) };
});
