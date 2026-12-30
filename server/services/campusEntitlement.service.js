import logger from "../utils/logger.js";
import StudentInstitution from "../models/StudentInstitution.model.js";
import { campusAccess } from "../utils/campusSubscription.js";
import { CAMPUS_STUDENT_FEATURES, CAMPUS_STUDENT_LIMITS, PROMO_SOURCE } from "../config/plans.js";

export { CAMPUS_STUDENT_FEATURES, CAMPUS_STUDENT_LIMITS };

/**
 * The campus plan a student gets today, or null. A failed lookup also returns
 * null, so the student falls back to their own plan instead of the request failing.
 */
export async function resolveCampusPlan(userId, now = new Date()) {
  let links;
  try {
    links = await StudentInstitution.find({ userId, status: "active" })
      .select("institutionId source")
      .populate("institutionId", "name shortName status campusSubscription")
      .lean();
  } catch (error) {
    logger.error("Campus plan lookup failed", error, { userId: String(userId) }, "CAMPUS");
    return null;
  }

  for (const { institutionId: institution, source } of links) {
    if (!institution) continue;
    const access = campusAccess(institution, now);
    if (access.status !== "active") continue;
    // A college offer has its own limits. Letting the placement cell see progress must not lift
    // them, so these students get campus limits only once the college has a plan of its own.
    if (source === PROMO_SOURCE && (access.trial || access.legacy)) continue;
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
