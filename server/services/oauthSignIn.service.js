import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import OAuthSignIn from "../models/OAuthSignIn.model.js";
import User from "../models/User.model.js";

/**
 * Keeps a Google or GitHub sign-in tied to the browser that started it.
 *
 * An HttpOnly cookie must match when the provider sends the visitor back, so a login
 * can't be started by one person and finished by another. The website then gets a
 * one-time code instead of the JWT, and can only trade it in with a secret that never
 * left the tab, so a leaked or planted link signs nobody in.
 */

const SIGN_IN_MINUTES = 10;
const COLLECT_MINUTES = 2;

const randomToken = () => crypto.randomBytes(32).toString("base64url");
const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("base64url");
/** 32 bytes as base64url: the shape of every token and SHA-256 hash used here. */
export const isToken = (value) =>
  typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
const minutesFrom = (now, minutes) =>
  new Date(now.getTime() + minutes * 60 * 1000);

/** Step 1. Returns the `state` for the provider and the value for the cookie. */
export async function beginOAuthSignIn({
  provider,
  clientOrigin,
  clientChallenge,
  now = new Date(),
}) {
  const [state, cookie] = [randomToken(), randomToken()];
  await OAuthSignIn.create({
    provider,
    clientOrigin,
    clientChallenge,
    stateHash: hashToken(state),
    cookieHash: hashToken(cookie),
    expiresAt: minutesFrom(now, SIGN_IN_MINUTES),
  });
  return {state, cookie, maxAgeMs: SIGN_IN_MINUTES * 60 * 1000};
}

/**
 * Step 2. The sign-in this callback belongs to, or null when the state is missing,
 * expired, already used, or was issued to another browser or provider.
 */
export async function takeOAuthState({provider, state, cookie, now = new Date()}) {
  if (!isToken(state) || !isToken(cookie)) return null;
  // Leaving "started" is atomic, so a replayed callback finds nothing.
  return OAuthSignIn.findOneAndUpdate(
    {
      provider,
      stateHash: hashToken(state),
      cookieHash: hashToken(cookie),
      status: "started",
      expiresAt: {$gt: now},
    },
    {$set: {status: "exchanging"}},
    {new: true}
  );
}

/** Step 3. The account is known: store it and return the website's one-time code. */
export async function finishOAuthSignIn(
  signIn,
  {userId, passwordRemoved, now = new Date()}
) {
  const code = randomToken();
  signIn.set({
    status: "finished",
    codeHash: hashToken(code),
    userId,
    passwordRemoved,
    expiresAt: minutesFrom(now, COLLECT_MINUTES),
  });
  await signIn.save();
  return code;
}

/** Step 4. Trade the code and the tab's secret for a JWT, once. Null when refused. */
export async function collectOAuthSignIn({code, verifier, now = new Date()}) {
  if (!isToken(code) || !isToken(verifier)) return null;
  const signIn = await OAuthSignIn.findOneAndDelete({
    codeHash: hashToken(code),
    clientChallenge: hashToken(verifier),
    status: "finished",
    expiresAt: {$gt: now},
  });
  const user = signIn && (await User.findById(signIn.userId));
  if (!user) return null;
  return {
    token: jwt.sign(
      {userId: user._id, email: user.email, role: user.role},
      process.env.JWT_SECRET,
      {expiresIn: "7d"}
    ),
    provider: signIn.provider,
    passwordRemoved: signIn.passwordRemoved,
  };
}
