import {config} from "@/utils/constants";
import {authStorage} from "@/utils/storage";

/**
 * College offers. Uses fetch instead of the shared axios client on purpose: that client
 * shows global toasts and signs people out on errors this page explains itself.
 */
const request = async (path, options) => {
  let response;
  try {
    response = await fetch(`${config.apiUrl}/offers${path}`, options);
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
const post = (path, body, headers) => request(path, {
  method: "POST", headers: {"Content-Type": "application/json", ...headers}, body: JSON.stringify(body),
});
const login = () => ({Authorization: `Bearer ${authStorage.getToken()}`});

export const viewOffer = (slug, invite) => post(`/${encodeURIComponent(slug)}/view`, {invite});
export const claimOffer = (session) => post("/claim", session);
export const sendOfferCode = (session) => post("/code/send", session);
export const checkOfferCode = (session, code) => post("/code/check", {...session, code});
export const signInUrl = (slug) => `${config.apiUrl}/offers/${encodeURIComponent(slug)}/sign-in`;

/** Whether the student's college can see their progress. Null when there is no college to ask about. */
export const getSharing = async () => (await request("/sharing", {headers: login()})).sharing;
export const answerSharing = async (answer) => (await post("/sharing", answer, login())).sharing;
