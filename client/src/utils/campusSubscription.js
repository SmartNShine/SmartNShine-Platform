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

export function campusToday() {
  return new Intl.DateTimeFormat("sv-SE", {timeZone: "Asia/Kolkata"}).format(new Date());
}

export function campusDateLabel(date) {
  return date ? new Date(date).toLocaleDateString("en-IN", {
    timeZone: "UTC", day: "numeric", month: "short", year: "numeric",
  }) : "No expiry";
}
