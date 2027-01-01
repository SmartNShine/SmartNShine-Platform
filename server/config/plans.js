/**
 * Plan limits and features: the single source for every access check.
 * The User model, the AI quota, interview access and campus plans all read from here.
 * Keep the pricing page (client PricingComparisonTable) in step when changing a value.
 */

// In whole rupees. A sale can lower these for a while (see utils/sale.js). The refund and shipping
// policies, FAQs and page descriptions also mention these prices.
export const REGULAR_PRICES = { oneTime: 49, proMonthly: 199, proYearly: 1990 };

// Free plan "Basic Check" on the pricing page.
export const FREE_ATS_SCANS_PER_MONTH = 1;

export const FREE_INTERVIEW_MINUTES = 30;
export const PRO_INTERVIEWS_PER_MONTH = 10;

// One-time purchases are scoped to a 21-day window from the purchase date.
export const ONE_TIME_PERIOD_DAYS = 21;

export const PLAN_LIMITS = {
  free: {
    resumesPerMonth: 1,
    resumeDownloadsPerMonth: 1,
    atsScansPerMonth: FREE_ATS_SCANS_PER_MONTH,
    jobMatchesPerDay: 0,
    coverLettersPerMonth: 0,
    aiGenerationsPerMonth: 10,
    aiResumeExtractionsPerDay: 2, // room for a second try when the first file reads badly
  },
  "one-time": {
    resumesPerMonth: 1, // one dedicated resume
    resumeDownloadsPerMonth: Infinity,
    atsScansPerMonth: 1,
    jobMatchesPerDay: 0,
    coverLettersPerMonth: 0,
    aiGenerationsPerMonth: 150, // per 21-day window, not per month
    aiResumeExtractionsPerDay: 5,
  },
  pro: {
    resumesPerMonth: Infinity,
    resumeDownloadsPerMonth: Infinity,
    atsScansPerMonth: Infinity,
    jobMatchesPerDay: 0,
    coverLettersPerMonth: Infinity,
    aiGenerationsPerMonth: Infinity,
    aiResumeExtractionsPerDay: Infinity, // sold as unlimited; the upload rate limit still applies
    interviewsPerMonth: PRO_INTERVIEWS_PER_MONTH,
  },
};

export const PLAN_FEATURES = {
  free: ["basic-resume", "one-template"],
  "one-time": ["basic-resume", "all-templates", "ats-score"],
  pro: [
    "unlimited-resumes",
    "all-templates",
    "ats-score",
    "cover-letter",
    "job-match",
    "portfolio",
    "analytics",
    "ai-resume-extraction",
  ],
};

/** Limits a campus grants its linked students while its plan or trial is active. */
export const CAMPUS_STUDENT_LIMITS = {
  trial: {
    resumesPerMonth: Infinity,
    resumeDownloadsPerMonth: Infinity,
    atsScansPerMonth: 20,
    jobMatchesPerDay: 0,
    coverLettersPerMonth: 10,
    aiGenerationsPerMonth: 100,
    aiResumeExtractionsPerDay: 2,
    interviewsPerMonth: 3,
  },
  paid: {
    ...PLAN_LIMITS.pro,
    interviewsPerMonth: PRO_INTERVIEWS_PER_MONTH,
  },
};

export const CAMPUS_STUDENT_FEATURES = PLAN_FEATURES.pro.filter((feature) => feature !== "job-match");

/** AI request quota per tier, derived from the plan limits above. */
export const AI_QUOTA_LIMITS = {
  free: { daily: Infinity, monthly: PLAN_LIMITS.free.aiGenerationsPerMonth },
  "one-time": {
    daily: Infinity,
    period: ONE_TIME_PERIOD_DAYS,
    periodLimit: PLAN_LIMITS["one-time"].aiGenerationsPerMonth,
  },
  pro: { daily: Infinity, monthly: PLAN_LIMITS.pro.aiGenerationsPerMonth },
  admin: { daily: Infinity, monthly: Infinity },
};

export const PROMO_SOURCE = "college_promotion";

/**
 * College promotions give the Pro plan with a cap on each costly feature.
 * An admin sets the caps per campaign. `null` keeps the Pro plan's own limit,
 * and a cap can never be higher than that limit.
 */
export const PROMO_LIMIT_FIELDS = {
  interviewsPerMonth: { label: "AI mock interviews", per: "month", default: 3, plan: PRO_INTERVIEWS_PER_MONTH },
  atsScansPerMonth: { label: "Job description analyses", per: "month", default: 15, plan: PLAN_LIMITS.pro.atsScansPerMonth },
  resumesPerMonth: { label: "New resumes", per: "month", default: 5, plan: PLAN_LIMITS.pro.resumesPerMonth },
  livePortfolios: { label: "Live portfolio websites", per: null, default: 1, plan: Infinity },
  aiGenerationsPerMonth: { label: "AI writing requests", per: "month", default: 100, plan: PLAN_LIMITS.pro.aiGenerationsPerMonth },
  resumeDownloadsPerMonth: { label: "Resume downloads", per: "month", default: null, plan: PLAN_LIMITS.pro.resumeDownloadsPerMonth },
  aiResumeExtractionsPerDay: { label: "Resume file imports", per: "day", default: 2, plan: PLAN_LIMITS.pro.aiResumeExtractionsPerDay },
};

export const PROMO_DEFAULT_LIMITS = Object.fromEntries(
  Object.entries(PROMO_LIMIT_FIELDS).map(([key, field]) => [key, field.default]),
);

/** The promotion cap for one limit, or null when the plan's own limit applies. */
export function promoCap(subscription, limitType) {
  if (subscription?.source !== PROMO_SOURCE || subscription.tier !== "pro") return null;
  return subscription.limits?.[limitType] ?? null;
}

/**
 * What a student actually gets, for the offer page and the plan page. Unlimited is `null`.
 * A plan of 28 days or less never reaches a second month, so its monthly limits are
 * totals for the whole plan (`per: null`).
 */
export function describePromoLimits(limits, days) {
  return Object.entries(PROMO_LIMIT_FIELDS).map(([key, { label, per, plan }]) => {
    const value = Math.min(limits?.[key] ?? Infinity, plan);
    return { key, label, per: per === "month" && days <= 28 ? null : per, value: value === Infinity ? null : value };
  });
}

export const planLengthInDays = ({ startDate, endDate }) => Math.round((endDate - startDate) / 86_400_000);
