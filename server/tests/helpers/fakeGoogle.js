import crypto from "node:crypto";
import { OAuth2Client } from "google-auth-library";

/**
 * Stands in for Google's two network calls: the token endpoint and the public signing
 * keys. ID tokens are really signed, so the app's own verification runs unchanged.
 */
export function installFakeGoogle(t) {
  const real = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const forged = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const codes = new Map();
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const sign = (claims, key) => {
    const body = `${encode({ alg: "RS256", kid: "test-key", typ: "JWT" })}.${encode(claims)}`;
    return `${body}.${crypto.sign("RSA-SHA256", Buffer.from(body), key).toString("base64url")}`;
  };

  t.mock.method(OAuth2Client.prototype, "getFederatedSignonCertsAsync", async () => ({
    certs: { "test-key": real.publicKey.export({ type: "spki", format: "pem" }) }, format: "PEM",
  }));
  t.mock.method(OAuth2Client.prototype, "getToken", async ({ code, codeVerifier }) => {
    const grant = codes.get(code);
    codes.delete(code); // Google accepts a code once.
    if (!grant) throw new Error("invalid_grant");
    if (crypto.createHash("sha256").update(codeVerifier).digest("base64url") !== grant.challenge) {
      throw new Error("invalid_grant: PKCE");
    }
    return { tokens: { id_token: grant.idToken, access_token: "unused" } };
  });

  return {
    /** The student picks an account. Returns the query Google adds to the callback. */
    consent(authorizationUrl, account, { claims = {}, forge = false } = {}) {
      const query = new URL(authorizationUrl).searchParams;
      const now = Math.floor(Date.now() / 1000);
      const domain = account.email.split("@")[1];
      const idToken = sign({
        iss: "https://accounts.google.com",
        aud: query.get("client_id"),
        azp: query.get("client_id"),
        sub: account.sub ?? `google-${account.email}`,
        email: account.email,
        email_verified: true,
        ...(domain === "gmail.com" ? {} : { hd: domain }),
        name: account.name ?? account.email.split("@")[0],
        nonce: query.get("nonce"),
        iat: now,
        exp: now + 3600,
        ...claims,
      }, forge ? forged.privateKey : real.privateKey);
      const code = crypto.randomBytes(16).toString("hex");
      codes.set(code, { idToken, challenge: query.get("code_challenge") });
      return new URLSearchParams({ code, state: query.get("state") });
    },
  };
}
