import passport, {isOAuthConfigured} from "../config/passport.config.js";
import {OAuthAccountError} from "../services/oauthAccount.service.js";
import {
  beginOAuthSignIn,
  collectOAuthSignIn,
  finishOAuthSignIn,
  isToken,
  takeOAuthState,
} from "../services/oauthSignIn.service.js";
import logger from "../utils/logger.js";
import {getClientUrl, resolveClientOrigin} from "../utils/oauthRedirect.js";

const LABELS = {google: "Google", github: "GitHub"};
const SCOPES = {google: ["profile", "email"], github: ["user:email"]};

const production = () => process.env.NODE_ENV === "production";
// The __Host- prefix makes browsers insist on HTTPS and on this exact host.
const cookieName = () => (production() ? "__Host-oauth" : "oauth");
const cookieOptions = () => ({
  httpOnly: true,
  secure: production(),
  sameSite: "lax",
  path: "/",
});

const readCookie = (req, name) =>
  req.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);

const backToLogin = (res, origin, error) =>
  res.redirect(303, `${origin}/login?${new URLSearchParams({error})}`);

/** GET /api/auth/:provider?origin=&challenge= — opened as a page, not fetched. */
export const startOAuth = (provider) => async (req, res, next) => {
  if (!isOAuthConfigured(provider)) {
    return res.status(503).json({
      error: `${LABELS[provider]} OAuth is not configured on this server`,
      message: `Please contact the administrator to enable ${LABELS[provider]} authentication`,
    });
  }
  const clientOrigin = resolveClientOrigin(req.query.origin);
  if (!clientOrigin) return backToLogin(res, getClientUrl(), "origin_not_allowed");
  const {challenge} = req.query;
  // Also reached from a page that was open before an update: the reload fixes it.
  if (!isToken(challenge)) return backToLogin(res, clientOrigin, "sign_in_expired");

  try {
    const {state, cookie, maxAgeMs} = await beginOAuthSignIn({
      provider,
      clientOrigin,
      clientChallenge: challenge,
    });
    res.cookie(cookieName(), cookie, {...cookieOptions(), maxAge: maxAgeMs});
    return passport.authenticate(provider, {
      scope: SCOPES[provider],
      session: false,
      state,
    })(req, res, next);
  } catch (error) {
    logger.error("OAuth sign-in failed to start", error, {provider}, "AUTH");
    return backToLogin(res, clientOrigin, "sign_in_failed");
  }
};

/** GET /api/auth/:provider/callback — registered with Google and GitHub. */
export const oauthCallback = (provider) => async (req, res, next) => {
  const cookie = readCookie(req, cookieName());
  res.clearCookie(cookieName(), cookieOptions());
  if (!isOAuthConfigured(provider)) {
    return backToLogin(res, getClientUrl(), `${provider}_not_configured`);
  }

  let signIn;
  try {
    signIn = await takeOAuthState({provider, state: req.query.state, cookie});
  } catch (error) {
    logger.error("OAuth state check failed", error, {provider}, "AUTH");
    return backToLogin(res, getClientUrl(), "sign_in_failed");
  }
  if (!signIn) return backToLogin(res, getClientUrl(), "sign_in_expired");

  const {clientOrigin} = signIn;
  if (req.query.error === "access_denied") {
    return backToLogin(res, clientOrigin, "sign_in_cancelled");
  }

  return passport.authenticate(
    provider,
    {session: false},
    async (error, user, info) => {
      try {
        if (error) throw error;
        if (!user) return backToLogin(res, clientOrigin, `${provider}_auth_failed`);
        const code = await finishOAuthSignIn(signIn, {
          userId: user._id,
          passwordRemoved: info?.passwordRemoved,
        });
        // Browsers never send the fragment to a server or in a referrer.
        return res.redirect(
          303,
          `${clientOrigin}/auth/callback#${new URLSearchParams({code})}`
        );
      } catch (failure) {
        if (failure instanceof OAuthAccountError) {
          return backToLogin(res, clientOrigin, failure.code);
        }
        logger.error("OAuth sign-in failed", failure, {provider}, "AUTH");
        return backToLogin(res, clientOrigin, `${provider}_auth_failed`);
      }
    }
  )(req, res, next);
};

/** POST /api/auth/oauth/session {code, verifier} — returns the JWT, once. */
export const collectOAuthSession = async (req, res) => {
  try {
    const {code, verifier} = req.body ?? {};
    const result = await collectOAuthSignIn({code, verifier});
    if (!result) {
      return res.status(410).json({
        error: "This sign-in has expired. Please sign in again.",
        code: "sign_in_expired",
      });
    }
    return res.json(result);
  } catch (error) {
    logger.error("OAuth session exchange failed", error, {}, "AUTH");
    return res.status(500).json({error: "Sign-in failed", code: "sign_in_failed"});
  }
};
