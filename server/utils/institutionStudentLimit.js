import Institution from "../models/Institution.model.js";
import StudentInstitution from "../models/StudentInstitution.model.js";
import { campusAccessError } from "./campusSubscription.js";

export const SEAT_STATUSES = ["pending", "active"];

export function parseStudentLimit(value) {
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    value = Number(value);
  }
  return Number.isInteger(value) && value >= 1 && value <= 500000 ? value : null;
}

export function getEffectiveStudentLimit(institution) {
  const limit = institution?.studentLimit;
  return typeof limit === "number" ? parseStudentLimit(limit) : null;
}

export function countInstitutionStudentSeats(institutionId, session = null) {
  return StudentInstitution.countDocuments({
    institutionId,
    status: { $in: SEAT_STATUSES },
  }).session(session);
}

export class SeatError extends Error {
  constructor(status, message, seatUsage) {
    super(message);
    this.status = status;
    this.seatUsage = seatUsage;
  }
}

export function assertStudentCapacity(institution, used, additional, feature) {
  if (!institution) throw new SeatError(404, "Institution not found.");
  const denied = campusAccessError(institution, feature);
  if (denied) throw new SeatError(403, denied.message);
  assertFreeSeats(institution, used, additional);
}

/** Only the seat count. College offers use it alone, so students can agree before the campus trial starts. */
export function assertFreeSeats(institution, used, additional) {
  const limit = getEffectiveStudentLimit(institution);
  if (limit === null) {
    throw new SeatError(403, "Student seat limit is not configured. Contact SmartNShine.", { used, limit });
  }
  if (used + additional > limit) {
    throw new SeatError(
      403,
      `Student seat limit reached (${used} of ${limit} in use). Contact SmartNShine to increase capacity.`,
      { used, limit },
    );
  }
}

// Every admission and admin limit change writes the same campus document first.
// MongoDB retries conflicting transactions with a fresh snapshot. A count alone
// would allow two different student links to claim the last seat concurrently.
export function withStudentSeatTransaction(institutionId, work) {
  return Institution.db.transaction(async (session) => {
    const institution = await Institution.findByIdAndUpdate(
      institutionId,
      { $inc: { studentSeatVersion: 1 } },
      { session, new: true, timestamps: false },
    ).lean();
    if (!institution) throw new SeatError(404, "Institution not found.");
    const used = await countInstitutionStudentSeats(institutionId, session);
    return work({ institution, used, session });
  });
}
