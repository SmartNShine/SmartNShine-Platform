/**
 * Meta (Facebook/Instagram) Pixel helpers.
 * The pixel itself is loaded in index.html, only on smartnshine.in,
 * so these calls do nothing in local development.
 */

const fbq = (...args) => {
  if (typeof window !== "undefined" && typeof window.fbq === "function") {
    window.fbq(...args);
  }
};

export const trackPageView = () => fbq("track", "PageView");

// Fires once per account, so a page refresh does not count a second sign-up.
export const trackSignUp = (userId, method) => {
  try {
    const key = `meta_signup_tracked_${userId || "unknown"}`;
    if (userId && localStorage.getItem(key)) return;
    fbq("track", "CompleteRegistration", {content_name: method, status: true});
    if (userId) localStorage.setItem(key, "1");
  } catch {
    fbq("track", "CompleteRegistration", {content_name: method, status: true});
  }
};

// OAuth sign-ins land on /auth/callback for both new and returning users.
// Treat an account created in the last 10 minutes as a new sign-up.
export const isNewlyCreatedAccount = (user) => {
  const created = user?.createdAt ? new Date(user.createdAt).getTime() : NaN;
  return Number.isFinite(created) && Date.now() - created < 10 * 60 * 1000;
};
