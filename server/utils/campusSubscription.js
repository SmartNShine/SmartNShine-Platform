import { isInstitutionAccessBlocked } from "./institutionStatus.js";

export const CAMPUS_FEATURES = {
  bulkImport: "Bulk student import",
  analytics: "Advanced analytics and readiness",
  reports: "Detailed reports and exports",
  assignments: "Assignments",
  announcements: "Announcements",
};
export const PAYMENT_STATES = ["paid", "pending", "waived"];
export const PLAN_STATES = ["active", "paused", "cancelled"];

const indiaDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});

export function isCampusDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validCampusAmount(amount) {
  return typeof amount === "number" && amount >= 0 && Number.isSafeInteger(Math.round(amount * 100))
    && Math.round(amount * 100) / 100 === amount;
}

// Only the admin API supplies these fields. Never accept a computed access state.
export function campusPlanError(plan) {
  if (!plan || typeof plan.plan !== "string" || !plan.plan.trim() || plan.plan.length > 80) {
    return "Provide a campus plan name of up to 80 characters.";
  }
  if (!validCampusAmount(plan.amount)) return "Enter a non-negative INR amount with at most two decimal places.";
  if (!isCampusDate(plan.startDate) || !isCampusDate(plan.endDate) || plan.startDate > plan.endDate) {
    return "Enter valid dates. Expiry must be on or after the start date.";
  }
  if (!PLAN_STATES.includes(plan.status) || !PAYMENT_STATES.includes(plan.paymentStatus)) {
    return "Invalid subscription or payment status.";
  }
  if (!Array.isArray(plan.features) || plan.features.some((key) =>
    typeof key !== "string" || !Object.hasOwn(CAMPUS_FEATURES, key))) {
    return "Invalid campus feature selection.";
  }
  return null;
}

// Dates are inclusive calendar dates in India. Check on every request so even
// tokens issued before a suspension, expiry or renewal see the latest terms.
export function campusAccess(institution, now = new Date()) {
  const denied = (status, message) => ({ status, message, features: [] });
  if (!institution || isInstitutionAccessBlocked(institution.status)) {
    return denied("suspended", "Campus access is suspended. Contact SmartNShine support.");
  }
  const plan = institution.campusSubscription;
  if (plan === undefined) {
    // Existing institutions remain on their original seat-limited Campus plan.
    return { status: "active", features: Object.keys(CAMPUS_FEATURES), legacy: true };
  }
  if (campusPlanError(plan)) return denied("invalid", "Contact SmartNShine to configure the campus subscription.");
  if (plan.status !== "active") return denied(plan.status, `The campus subscription is ${plan.status}.`);
  const today = indiaDate.format(now);
  if (today < plan.startDate) return denied("scheduled", `Campus access starts on ${plan.startDate} (IST).`);
  if (today > plan.endDate) return denied("expired", `Campus subscription expired on ${plan.endDate} (IST). Contact SmartNShine to renew.`);
  if (plan.paymentStatus === "pending") return denied("pending", "Campus payment is pending confirmation.");
  return { status: "active", features: plan.features };
}

export function campusAccessError(institution, feature) {
  const access = campusAccess(institution);
  if (access.status !== "active") {
    return { success: false, code: "CAMPUS_ACCESS_BLOCKED", subscriptionStatus: access.status, message: access.message };
  }
  if (feature && !access.features.includes(feature)) {
    return { success: false, code: "CAMPUS_FEATURE_DISABLED", message: `${CAMPUS_FEATURES[feature]} is not included in the campus plan.` };
  }
  return null;
}
