export const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString("en-IN", {day: "numeric", month: "long", year: "numeric"}) : null;

export const domainList = (domains) => domains.map((domain) => `@${domain}`).join(" or ");

export const seatNumber = (number, seats) => String(number).padStart(String(seats).length, "0");

/** Nobody else can claim, and that won't change by waiting. */
export const isOver = (offer) => ["seats_full", "campaign_expired"].includes(offer.state);

/** Why Google sign-in sent the student back. Other codes are explained by the offer itself. */
export function signInProblem(code, domains = []) {
  const account = domains.length ? domainList(domains) : "college";
  return {
    personal_account: `That's a personal Google account. Choose your ${account} account instead.`,
    wrong_domain: `That account isn't part of this offer. Choose your ${account} account instead.`,
    email_unverified: "Google hasn't verified that email address, so we can't use it.",
    auth_cancelled: "Google sign-in was cancelled. You can try again whenever you're ready.",
    auth_failed: "Google sign-in didn't complete. Please try again.",
    auth_unavailable: "Google sign-in isn't available right now. Please try again later.",
    session_expired: "Your sign-in timed out. Please sign in again.",
    rate_limited: "Too many people are signing in from your network. Wait a few minutes and try again.",
  }[code] || null;
}
