import Institution from "../models/Institution.model.js";
import InterviewSession from "../models/InterviewSession.model.js";
import PromoCampaign from "../models/PromoCampaign.model.js";
import PromoRedemption from "../models/PromoRedemption.model.js";
import ReadinessSnapshot from "../models/ReadinessSnapshot.model.js";
import Resume from "../models/Resume.model.js";
import StudentInstitution from "../models/StudentInstitution.model.js";
import TPO from "../models/TPO.model.js";
import User from "../models/User.model.js";
import { PROMO_SOURCE } from "../config/plans.js";
import { campusAccess } from "../utils/campusSubscription.js";
import {
  assertFreeSeats, countInstitutionStudentSeats, getEffectiveStudentLimit, SeatError, SEAT_STATUSES,
  withStudentSeatTransaction,
} from "../utils/institutionStudentLimit.js";
import { isInstitutionAccessBlocked } from "../utils/institutionStatus.js";
import { resolveCampusPlan } from "./campusEntitlement.service.js";
import { PromoError, recordPromoEvent } from "./promoCampaign.service.js";

/**
 * Connects a college offer to that college's placement dashboard. Claiming never shares
 * anything: the student is asked afterwards, can say no and keep the plan, and can stop later.
 */

const YEARS_AHEAD = 5;
// Starts with a letter or digit, so it can't turn into a formula in the college's spreadsheet.
const ROLL_NUMBER_RE = /^[A-Za-z0-9][A-Za-z0-9 /_.-]{0,29}$/;

const indiaYear = new Intl.DateTimeFormat("en", { timeZone: "Asia/Kolkata", year: "numeric" });
const passingYears = (now) => Array.from({ length: YEARS_AHEAD + 1 }, (_, i) => Number(indiaYear.format(now)) + i);

const invalid = (message) => new PromoError("invalid_input", { status: 400, message });
const unavailable = () =>
  new PromoError("sharing_unavailable", { status: 404, message: "There's no college to share your progress with." });

const isSharing = (link) => link?.status === "active" && link.consentGiven;
/** The college took the student off its list. Their consent still stands, so only the college can undo it. */
const isRemoved = (link) => link?.status === "deactivated" && link.consentGiven;

const planLives = ({ status, subscriptionId: plan }, now) => status === "active" &&
  (plan?.status === "pending" || (plan?.status === "active" && plan.endDate > now));

/** The claim to show the student, and where sharing stands with its college. Null when there is nothing to ask. */
async function sharingRecord(userId, now) {
  const claims = (await PromoRedemption.find({ userId }).sort({ redeemedAt: -1 })
    .populate("campaignId", "institutionId").populate("subscriptionId", "status endDate").lean())
    .filter((claim) => claim.campaignId?.institutionId);
  if (!claims.length) return null;

  const ids = claims.map((claim) => claim.campaignId.institutionId);
  const [institutions, links] = await Promise.all([
    Institution.find({ _id: { $in: ids } }).select("name shortName status departments").lean(),
    StudentInstitution.find({ userId, institutionId: { $in: ids } }).lean(),
  ]);
  const options = claims.map((redemption) => {
    const at = String(redemption.campaignId.institutionId);
    return {
      redemption,
      institution: institutions.find(({ _id }) => String(_id) === at),
      link: links.find(({ institutionId }) => String(institutionId) === at),
    };
  }).filter(({ institution }) => institution);

  // Checked first, so a student can always stop: after the plan or the college's access ended,
  // and after a newer claim with another college.
  const on = options.find(({ link }) => isSharing(link));
  if (on) return { ...on, state: "on" };

  const live = options.find(({ redemption, institution }) =>
    planLives(redemption, now) && !isInstitutionAccessBlocked(institution.status));
  if (!live) return null;
  if (isRemoved(live.link)) return { ...live, state: "removed" };
  return { ...live, state: live.redemption.sharing === "declined" ? "off" : "ask" };
}

const activeBranches = (institution) => (institution.departments ?? []).filter(({ isActive }) => isActive !== false);

/** What the student's sharing card needs. `state` is ask, on, off or removed. */
export async function sharingStatus(userId, now = new Date()) {
  const record = await sharingRecord(userId, now);
  if (!record) return null;
  const { state, institution } = record;
  return {
    state,
    institutionName: institution.name,
    shortName: institution.shortName || institution.name,
    // Stopping also ends a plan the student gets through the college, so the card says so first.
    ...(state === "on" && {
      collegePlan: String((await resolveCampusPlan(userId, now))?.institutionId) === String(institution._id),
    }),
    ...(["ask", "off"].includes(state) && {
      branches: activeBranches(institution).map(({ _id, name }) => ({ id: _id, name })),
      years: passingYears(now),
    }),
  };
}

function readDetails({ branchId, passingYear, rollNumber } = {}, now) {
  const year = Number(passingYear);
  if (!passingYears(now).includes(year)) throw invalid("Choose the year you finish college.");
  const roll = String(rollNumber ?? "").trim();
  if (roll && !ROLL_NUMBER_RE.test(roll)) {
    throw invalid("Your roll number can use letters, numbers, spaces, dots, dashes and slashes, up to 30 characters.");
  }
  return { branchId: branchId ? String(branchId) : null, year, roll };
}

/** The student agreed: put them on the college's list, with the consent recorded. Safe to repeat. */
export async function startSharing(userId, details, now = new Date()) {
  const { branchId, year, roll } = readDetails(details, now);
  const record = await sharingRecord(userId, now);
  if (!record) throw unavailable();
  if (record.state === "on") return sharingStatus(userId, now);
  const { redemption } = record;

  try {
    await withStudentSeatTransaction(record.institution._id, async ({ institution, used, session }) => {
      const link = await StudentInstitution.findOne({ userId, institutionId: institution._id }).session(session)
        ?? new StudentInstitution({ userId, institutionId: institution._id });
      if (!link.isNew && isSharing(link)) return;
      if (isRemoved(link)) {
        throw new PromoError("removed_by_college", {
          status: 409, message: "Your college took you off its list. Ask the placement cell to add you again.",
        });
      }
      assertFreeSeats(institution, used, !link.isNew && SEAT_STATUSES.includes(link.status) ? 0 : 1);

      const campus = Institution.hydrate(institution);
      const branch = branchId && activeBranches(campus).find(({ _id }) => String(_id) === branchId);
      if (branchId && !branch) throw invalid("Choose your branch from the list.");
      let batch = campus.batches.find(({ endYear, isActive }) => endYear === year && isActive !== false);
      if (!batch) {
        // Named the way the college's own CSV import names a batch.
        campus.batches.push({ name: `${year - 4}-${year}`, startYear: year - 4, endYear: year });
        batch = campus.batches[campus.batches.length - 1];
        await campus.save({ session });
      }

      link.set({
        status: "active", source: PROMO_SOURCE,
        consentGiven: true, consentGivenAt: now, linkedAt: now,
        departmentId: branch?._id ?? link.departmentId, batchId: batch._id,
        inviteToken: undefined, inviteTokenExpires: undefined, deactivatedAt: undefined, deactivatedReason: undefined,
      });
      if (roll) link.rollNumber = roll;
      await link.save({ session });
      await PromoRedemption.updateOne(
        { _id: redemption._id }, { $set: { sharing: "accepted", sharingAnsweredAt: now } }, { session },
      );
    });
  } catch (error) {
    if (!(error instanceof SeatError)) throw error;
    throw new PromoError("college_full", {
      status: 409, message: "Your college's list is full right now, so nothing was shared. Your plan isn't affected.",
    });
  }
  await recordPromoEvent("sharing_started", { campaignId: redemption.campaignId._id, userId });
  return sharingStatus(userId, now);
}

/** The student said no, or changed their mind. They disappear from the college's list at once. */
export async function stopSharing(userId, now = new Date()) {
  const record = await sharingRecord(userId, now);
  if (!record) throw unavailable();
  const { institution, redemption, state } = record;
  if (state === "removed") return sharingStatus(userId, now);

  await StudentInstitution.db.transaction(async (session) => {
    const where = { userId, institutionId: institution._id };
    if (state === "on") {
      await StudentInstitution.deleteOne(where, { session });
      // Scores worked out for the college. Resumes and interviews are the student's own and stay.
      await ReadinessSnapshot.deleteMany(where, { session });
    }
    await PromoRedemption.updateOne(
      { _id: redemption._id }, { $set: { sharing: "declined", sharingAnsweredAt: now } }, { session },
    );
  });
  if (state === "on") await recordPromoEvent("sharing_stopped", { campaignId: redemption.campaignId._id, userId });
  return sharingStatus(userId, now);
}

/* ---------- For the college and the admin ---------- */

/** Totals only. What students did is counted only for those who agreed to share. */
export async function sharingStats(campaign) {
  const claims = await PromoRedemption.find({ campaignId: campaign._id }).select("userId sharing").lean();
  const sharing = await StudentInstitution.distinct("userId", {
    institutionId: campaign.institutionId, userId: { $in: claims.map(({ userId }) => userId) },
    status: "active", consentGiven: true,
  });
  const agreed = new Set(sharing.map(String));
  const others = claims.filter(({ userId }) => !agreed.has(String(userId)));
  const [withResume, withInterview] = await Promise.all([
    Resume.distinct("userId", { userId: { $in: sharing } }),
    InterviewSession.distinct("userId", { userId: { $in: sharing }, status: "completed" }),
  ]);
  return {
    seats: campaign.maxRedemptions,
    claimed: claims.length,
    sharing: sharing.length,
    declined: others.filter((claim) => claim.sharing === "declined").length,
    unanswered: others.filter((claim) => !claim.sharing).length,
    withResume: withResume.length,
    withInterview: withInterview.length,
  };
}

/** The offer a placement cell sees on its overview: the latest one that has opened. */
export async function collegeOffer(institutionId) {
  const campaign = await PromoCampaign.findOne({ institutionId, status: { $ne: "draft" } }).sort({ createdAt: -1 }).lean();
  return campaign && { name: campaign.name, ...(await sharingStats(campaign)) };
}

/** The college behind a campaign, for the admin: officer access, room for students, and who shares. */
export async function linkedCollege(campaign) {
  if (!campaign.institutionId) return null;
  const institution = await Institution.findById(campaign.institutionId).lean();
  if (!institution) return { missing: true };
  const { status, trial = false, legacy = false } = campusAccess(institution);
  const active = { institutionId: institution._id, status: { $ne: "disabled" } };
  const [used, officers, legacyOfficers, sharing] = await Promise.all([
    countInstitutionStudentSeats(institution._id),
    TPO.countDocuments(active),
    User.countDocuments({ ...active, role: "tpo" }),
    sharingStats(campaign),
  ]);
  return {
    _id: institution._id,
    name: institution.name,
    officers: officers + legacyOfficers,
    // "legacy" means nobody set a plan, so officers have full access with no end date.
    access: { status, trial, legacy, paymentStatus: institution.campusSubscription?.paymentStatus ?? null, endDate: institution.campusSubscription?.endDate ?? null },
    studentSeats: { used, limit: getEffectiveStudentLimit(institution) },
    sharing,
  };
}
