export const campusFeatures = {
  bulkImport: "Bulk student import",
  analytics: "Advanced analytics and readiness",
  reports: "Detailed reports and exports",
  assignments: "Assignments",
  announcements: "Announcements",
};

export function canUseCampusFeature(institution, feature) {
  const plan = institution?.campusSubscription;
  return plan === undefined || Boolean(plan?.features?.includes(feature));
}

const pageFeatures = {
  "resume-analytics": "analytics",
  "interview-analytics": "analytics",
  readiness: "analytics",
  leaderboard: "analytics",
  assignments: "assignments",
  announcements: "announcements",
  reports: "reports",
};

export function canOpenCampusPage(institution, path) {
  const feature = pageFeatures[path.split("/")[2]];
  return !feature || canUseCampusFeature(institution, feature);
}

export const TRIAL_SLOT_DAYS = 15;

export function addCampusDays(date, days) {
  return new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
}

export function campusToday() {
  return new Intl.DateTimeFormat("sv-SE", {timeZone: "Asia/Kolkata"}).format(new Date());
}

export function campusDateLabel(date) {
  return date ? new Date(date).toLocaleDateString("en-IN", {
    timeZone: "UTC", day: "numeric", month: "short", year: "numeric",
  }) : "No expiry";
}

/** A paid or waived plan with time left. The server refuses to replace it with a trial. */
export function hasUnexpiredPaidPlan(institution) {
  const plan = institution?.campusSubscription;
  return ["paid", "waived"].includes(plan?.paymentStatus) && plan.status !== "cancelled"
    && plan.endDate >= campusToday();
}

/** Days of trial access left, counting today (IST). Null when the campus is not on a trial. */
export function campusTrialDaysLeft(institution) {
  const plan = institution?.campusSubscription;
  if (plan?.paymentStatus !== "trial") return null;
  return Math.max(0, Math.round((Date.parse(plan.endDate) - Date.parse(campusToday())) / 86400000) + 1);
}
