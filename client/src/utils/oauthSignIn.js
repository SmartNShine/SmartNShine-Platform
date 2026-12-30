import {config} from "@/utils/constants";

/**
 * Google and GitHub sign-in from the browser's side. A secret stays in this tab and only
 * its hash is sent. The API returns a one-time code that works only with that secret, so
 * a sign-in link made by someone else can't log this browser into their account.
 */
const VERIFIER_KEY = "oauth:verifier";

const base64url = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/** Leave for Google or GitHub. Rejects when the browser lacks storage or crypto. */
export async function startOAuthSignIn(provider) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier)
  );
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  const query = new URLSearchParams({
    origin: window.location.origin,
    challenge: base64url(new Uint8Array(hash)),
  });
  window.location.assign(`${config.serverUrl}/api/auth/${provider}?${query}`);
}

const refused = (code) => Object.assign(new Error(code), {code});

async function collect() {
  const code = new URLSearchParams(window.location.hash.slice(1)).get("code");
  if (!code) return null;
  window.history.replaceState(
    window.history.state,
    "",
    window.location.pathname
  );
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  sessionStorage.removeItem(VERIFIER_KEY);
  if (!verifier) throw refused("sign_in_expired");

  const response = await fetch(`${config.apiUrl}/auth/oauth/session`, {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({code, verifier}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.token) throw refused(data?.code);
  return data;
}

let collecting = null;

/**
 * Trade the code in the address bar for `{token, provider, passwordRemoved}`; null when
 * there is none. The code works once, so repeated calls share the same request.
 */
export const collectOAuthSignIn = () => {
  collecting ??= collect().finally(() => {
    collecting = null;
  });
  return collecting;
};

const PROBLEMS = {
  sign_in_expired:
    "That sign-in expired or was started in another browser. Please try again.",
  sign_in_cancelled: "Sign-in was cancelled.",
  origin_not_allowed:
    "Google and GitHub sign-in isn't available from that address. Please sign in here.",
  email_unverified:
    "Your Google or GitHub account has no verified email address. Verify it there, then try again.",
  account_conflict:
    "A different Google or GitHub account is already linked to this email. Sign in with that one, or use your password.",
};

/** The message for `/login?error=…`, or an empty string when there is no error. */
export const oauthProblem = (code) =>
  code ? PROBLEMS[code] || "Sign-in didn't complete. Please try again." : "";
