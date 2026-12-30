import {config} from "@/utils/constants";

/**
 * College offers. Uses fetch instead of the shared axios client on purpose: that client
 * shows global toasts and signs people out on errors this page explains itself.
 */
const post = async (path, body) => {
  let response;
  try {
    response = await fetch(`${config.apiUrl}/offers${path}`, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(body),
    });
  } catch {
    throw Object.assign(new Error("We can't reach SmartNShine. Check your connection and try again."), {code: "network"});
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) {
    const error = new Error(data?.message || "Something went wrong. Please try again.");
    throw Object.assign(error, {code: data?.code || "server_error", retryAfter: data?.retryAfter});
  }
  return data;
};

export const viewOffer = (slug, invite) => post(`/${encodeURIComponent(slug)}/view`, {invite});
export const claimOffer = (session) => post("/claim", session);
export const sendOfferCode = (session) => post("/code/send", session);
export const checkOfferCode = (session, code) => post("/code/check", {...session, code});
export const signInUrl = (slug) => `${config.apiUrl}/offers/${encodeURIComponent(slug)}/sign-in`;
