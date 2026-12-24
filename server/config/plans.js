/**
 * Plan limits and features: the single source for every access check.
 * The User model, the AI quota, interview access and campus plans all read from here.
 * Keep the pricing page (client PricingComparisonTable) in step when changing a value.
 */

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
    aiResumeExtractionsPerDay: 1,
  },
  "one-time": {
    resumesPerMonth: 1, // one dedicated resume
    resumeDownloadsPerMonth: Infinity,
    atsScansPerMonth: 1,
    jobMatchesPerDay: 0,
    coverLettersPerMonth: 0,
    aiGenerationsPerMonth: 150, // per 21-day window, not per month
    aiResumeExtractionsPerDay: 0,
  },
  pro: {
    resumesPerMonth: Infinity,
    resumeDownloadsPerMonth: Infinity,
    atsScansPerMonth: Infinity,
    jobMatchesPerDay: 0,
    coverLettersPerMonth: Infinity,
    aiGenerationsPerMonth: Infinity,
    aiResumeExtractionsPerDay: 2,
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
