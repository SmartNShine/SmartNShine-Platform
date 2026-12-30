import crypto from "node:crypto";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";

/**
 * Google sign-in for college offers: Authorization Code flow with PKCE and OpenID Connect.
 * google-auth-library checks the ID token's signature, issuer, audience and expiry;
 * the nonce and authorized party are checked here.
 */

export class IdentityError extends Error {
  constructor(reason) {
    super(`Google identity rejected: ${reason}`);
    this.reason = reason;
  }
}

const clientId = () => process.env.GOOGLE_CLIENT_ID;

export const isGoogleConfigured = () => Boolean(
  clientId() && process.env.GOOGLE_CLIENT_SECRET && process.env.SERVER_URL && !clientId().includes("PLACEHOLDER"),
);

/** Must be listed under "Authorized redirect URIs" in Google Cloud. */
export const googleCallbackUrl = () => `${process.env.SERVER_URL.replace(/\/+$/, "")}/api/offers/auth/callback`;

const createClient = () => new OAuth2Client({
  clientId: clientId(),
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  redirectUri: googleCallbackUrl(),
});

export function googleAuthorizationUrl({ state, nonce, codeVerifier, allowedDomains }) {
  return createClient().generateAuthUrl({
    access_type: "online",
    scope: ["openid", "email", "profile"],
    prompt: "select_account",
    // Only narrows Google's account chooser. Eligibility is decided from the verified ID token.
    hd: allowedDomains.length === 1 ? allowedDomains[0] : "*",
    state,
    nonce,
    code_challenge_method: CodeChallengeMethod.S256,
    code_challenge: crypto.createHash("sha256").update(codeVerifier).digest("base64url"),
  });
}

/** Exchange the code and return the verified identity. Throws IdentityError when anything is off. */
export async function verifyGoogleSignIn({ code, codeVerifier, nonce }) {
  const client = createClient();
  let claims;
  try {
    const { tokens } = await client.getToken({ code, codeVerifier, redirect_uri: googleCallbackUrl() });
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId() });
    claims = ticket.getPayload();
  } catch (error) {
    const rejected = new IdentityError("invalid_token");
    rejected.detail = error.message;
    throw rejected;
  }
  if (!claims?.sub) throw new IdentityError("missing_subject");
  if (claims.azp && claims.azp !== clientId()) throw new IdentityError("wrong_party");
  if (typeof claims.nonce !== "string" || claims.nonce !== nonce) throw new IdentityError("wrong_nonce");

  return {
    sub: claims.sub,
    email: String(claims.email || "").trim().toLowerCase(),
    emailVerified: claims.email_verified === true,
    hostedDomain: String(claims.hd || "").toLowerCase(),
    name: claims.name || "",
    picture: claims.picture || "",
  };
}

/** Why this Google account may not claim a college's offer, or null when it may. */
export function identityProblem(identity, allowedDomains) {
  const at = identity.email.lastIndexOf("@");
  if (at < 1) return "auth_failed";
  if (!identity.emailVerified) return "email_unverified";
  // Google sets `hd` only for accounts managed by an organisation. Without it the address is a personal account.
  if (!identity.hostedDomain) return "personal_account";
  const domain = identity.email.slice(at + 1);
  if (!allowedDomains.includes(domain) || !allowedDomains.includes(identity.hostedDomain)) return "wrong_domain";
  return null;
}
