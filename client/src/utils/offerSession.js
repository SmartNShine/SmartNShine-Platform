import {signInUrl} from "@/api/offer.api";

/**
 * What this tab remembers while a student goes to Google and back. It lives in
 * sessionStorage, so it ends with the tab and is never sent anywhere by the browser.
 * The invitation itself is put there by the first script in index.html.
 */
const key = (name, slug) => `offer:${name}:${slug}`;

const read = (name, slug) => {
  try {
    return sessionStorage.getItem(key(name, slug));
  } catch {
    return null;
  }
};
const write = (name, slug, value) => {
  try {
    if (value) sessionStorage.setItem(key(name, slug), value);
    else sessionStorage.removeItem(key(name, slug));
  } catch {
    // Storage is blocked. The page notices that the invitation is missing.
  }
};

export const readInvite = (slug) => read("invite", slug);
export const lastOfferSlug = () => read("last", "slug");

const base64url = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/**
 * Leave for Google. A real form post, so the token travels in the request body and the
 * API can set its cookie. The secret stays here; only its hash is sent.
 */
export async function startSignIn(slug, invite) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  write("verifier", slug, verifier);
  write("session", slug, null);
  write("last", "slug", slug);

  const form = document.createElement("form");
  form.method = "POST";
  form.action = signInUrl(slug);
  for (const [name, value] of Object.entries({invite, challenge})) {
    const input = document.createElement("input");
    Object.assign(input, {type: "hidden", name, value});
    form.append(input);
  }
  document.body.append(form);
  form.submit();
}

/** Pick up what Google sign-in returned in the URL fragment, and clear it from the address bar. */
export function readReturn(slug) {
  const result = new URLSearchParams(window.location.hash.slice(1));
  if (result.has("session")) write("session", slug, result.get("session"));
  if (result.has("session") || result.has("error")) {
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }
  const session = read("session", slug);
  const verifier = read("verifier", slug);
  return {
    error: result.get("error"),
    session: session && verifier ? {session, verifier} : null,
  };
}

export const endSession = (slug) => {
  write("session", slug, null);
  write("verifier", slug, null);
};

/** Google refuses to sign people in inside these apps' built-in browsers. */
export const inAppBrowser = () => /FBAN|FBAV|Instagram|LinkedInApp|Snapchat|; wv\)/i.test(navigator.userAgent);
