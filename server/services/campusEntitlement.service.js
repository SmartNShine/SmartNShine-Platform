import logger from "../utils/logger.js";
import StudentInstitution from "../models/StudentInstitution.model.js";
import { campusAccess } from "../utils/campusSubscription.js";

/**
 * Student limits granted by an institution while its campus plan is active.
 * A student always gets the more generous of their own plan and their campus plan.
 */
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
    resumesPerMonth: Infinity,
    resumeDownloadsPerMonth: Infinity,
    atsScansPerMonth: Infinity,
    jobMatchesPerDay: 0,
    coverLettersPerMonth: Infinity,
    aiGenerationsPerMonth: Infinity,
    aiResumeExtractionsPerDay: 2,
    interviewsPerMonth: 10,
  },
};

export const CAMPUS_STUDENT_FEATURES = [
  "unlimited-resumes",
  "all-templates",
  "ats-score",
  "cover-letter",
  "portfolio",
  "analytics",
  "ai-resume-extraction",
];

/**
 * The campus plan a student gets today, or null. A failed lookup also returns
 * null, so the student falls back to their own plan instead of the request failing.
 */
export async function resolveCampusPlan(userId, now = new Date()) {
  let links;
  try {
    links = await StudentInstitution.find({ userId, status: "active" })
      .select("institutionId")
      .populate("institutionId", "name shortName status campusSubscription")
      .lean();
  } catch (error) {
    logger.error("Campus plan lookup failed", error, { userId: String(userId) }, "CAMPUS");
    return null;
  }

  for (const { institutionId: institution } of links) {
    if (!institution) continue;
    const access = campusAccess(institution, now);
    if (access.status !== "active") continue;
    const kind = access.trial ? "trial" : "paid";
    return {
      kind,
      institutionId: institution._id,
      institutionName: institution.name,
      endDate: access.endDate ?? null,
      limits: CAMPUS_STUDENT_LIMITS[kind],
      features: CAMPUS_STUDENT_FEATURES,
    };
  }
  return null;
}

/**
 * Attach the campus plan to a loaded User document for this request only.
 * `$locals` is never saved, so the plan is re-checked on every request.
 */
export async function attachCampusPlan(user, now = new Date()) {
  if (!user || user.role === "admin" || user.role === "tpo" || user.isTpo) return user;
  user.$locals.campusPlan = await resolveCampusPlan(user._id, now);
  return user;
}

export const campusPlanOf = (user) => user?.$locals?.campusPlan ?? null;

/** A small public summary for API responses. */
export function campusPlanSummary(user) {
  const plan = campusPlanOf(user);
  if (!plan) return null;
  const { kind, institutionId, institutionName, endDate } = plan;
  return { kind, institutionId, institutionName, endDate };
}
