import InterviewSession from "../models/InterviewSession.model.js";
import User from "../models/User.model.js";
import { isStateConflict, STATES, transitionTo } from "./interview-state.service.js";
import { campusPlanOf } from "./campusEntitlement.service.js";

import { FREE_INTERVIEW_MINUTES, PRO_INTERVIEWS_PER_MONTH, PROMO_SOURCE, promoCap } from "../config/plans.js";
import { getProPeriod } from "../utils/planPeriod.js";

export { FREE_INTERVIEW_MINUTES, PRO_INTERVIEWS_PER_MONTH };

const hasUnlimitedInterviewAccess = (user) =>
  user.role === "admin" || user.role === "tpo" || user.isTpo;

export async function getInterviewAccess(user, { transaction = null, now = new Date() } = {}) {
  if (hasUnlimitedInterviewAccess(user)) return { tier: "unlimited", canStart: true };

  const userId = user._id;
  const active = await InterviewSession.exists({
    userId,
    status: { $in: [STATES.IN_PROGRESS, STATES.PAUSED] },
  }).session(transaction);
  if (active) {
    return {
      canStart: false,
      code: "INTERVIEW_ALREADY_ACTIVE",
      message: "You have an unfinished interview.",
      activeSessionId: active._id,
    };
  }

  const period = getProPeriod(user, now);
  const campus = campusPlanOf(user);
  // A college promotion caps interviews below the Pro plan's own limit.
  const monthlyLimit = Math.min(PRO_INTERVIEWS_PER_MONTH, promoCap(user.subscription, "interviewsPerMonth") ?? Infinity);
  if (period && !(campus?.limits.interviewsPerMonth > monthlyLimit)) {
    const used = await InterviewSession.countDocuments({
      userId,
      accessTier: "pro",
      startedAt: { $gte: period.startsAt, $lt: period.resetsAt },
    }).session(transaction);
    const remainingInterviews = Math.max(0, monthlyLimit - used);
    const collegeOffer = user.subscription.source === PROMO_SOURCE;
    return {
      tier: "pro",
      collegeOffer,
      canStart: remainingInterviews > 0,
      monthlyLimit,
      remainingInterviews,
      resetsAt: period.resetsAt,
      ...(remainingInterviews === 0 && {
        code: "PRO_INTERVIEW_LIMIT_REACHED",
        message: collegeOffer
          ? `You've used all ${monthlyLimit} AI interviews your college offer includes.`
          : `You've used all ${monthlyLimit} AI interviews in this subscription month.`,
      }),
    };
  }

  if (campus) {
    // Campus interviews reset on the first of each calendar month (UTC).
    const startsAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const resetsAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const used = await InterviewSession.countDocuments({
      userId,
      accessTier: "campus",
      startedAt: { $gte: startsAt, $lt: resetsAt },
    }).session(transaction);
    const monthlyLimit = campus.limits.interviewsPerMonth;
    const remainingInterviews = Math.max(0, monthlyLimit - used);
    return {
      tier: "campus",
      campusKind: campus.kind,
      institutionName: campus.institutionName,
      canStart: remainingInterviews > 0,
      monthlyLimit,
      remainingInterviews,
      resetsAt,
      ...(remainingInterviews === 0 && {
        code: "CAMPUS_INTERVIEW_LIMIT_REACHED",
        message: `You've used all ${monthlyLimit} AI interviews your campus plan includes this month.`,
      }),
    };
  }

  const [usage] = await InterviewSession.aggregate([
    { $match: { userId, accessTier: "free", status: { $in: [STATES.COMPLETED, STATES.ABANDONED] } } },
    { $group: { _id: null, seconds: { $sum: "$totalDurationSeconds" } } },
  ]).session(transaction);
  const remainingSeconds = Math.max(0, FREE_INTERVIEW_MINUTES * 60 - (usage?.seconds ?? 0));
  return {
    tier: "free",
    canStart: remainingSeconds > 0,
    remainingSeconds,
    ...(remainingSeconds === 0 && {
      code: "FREE_INTERVIEW_ACCESS_EXHAUSTED",
      message: "You've used your 30 free minutes of AI Interview Simulation.",
      upgradeUrl: "/pricing",
    }),
  };
}

export function sendInterviewAccessDenied(res, access) {
  const status = access.code === "INTERVIEW_ALREADY_ACTIVE" ? 409 : 403;
  return res.status(status).json({
    success: false,
    error: access.message,
    code: access.code,
    access,
  });
}

export async function startInterviewWithAccess(user, sessionId, openingQuestion) {
  const start = async (account, transaction = null) => {
    const session = await InterviewSession.findOne({ _id: sessionId, userId: account._id }).session(transaction);
    if (!session) return {};
    if (session.status !== STATES.CREATED) return { session, started: false };

    const now = new Date();
    const access = await getInterviewAccess(account, { transaction, now });
    if (!access.canStart) return { access };

    if (access.tier !== "unlimited") session.accessTier = access.tier;
    session.addQuestion(openingQuestion);
    await transitionTo(session, STATES.IN_PROGRESS, "User started session", { now });
    return { session, started: true };
  };

  if (hasUnlimitedInterviewAccess(user)) {
    try {
      return await start(user);
    } catch (error) {
      if (!isStateConflict(error)) throw error;
      const session = await InterviewSession.findOne({ _id: sessionId, userId: user._id });
      return { session, started: false };
    }
  }

  const outcome = await InterviewSession.db.transaction(async (transaction) => {
    // Write the account before reading usage, so simultaneous starts retry against fresh usage.
    const account = await User.findOneAndUpdate(
      { _id: user._id },
      { $inc: { interviewAccessVersion: 1 } },
      { session: transaction, new: true, timestamps: false },
    );
    if (account) account.$locals.campusPlan = campusPlanOf(user);
    return account ? start(account, transaction) : {};
  });
  outcome.session?.$session(null);
  return outcome;
}
