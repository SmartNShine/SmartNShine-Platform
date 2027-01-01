import Institution from "../models/Institution.model.js";
import Resume from "../models/Resume.model.js";
import StudentInstitution from "../models/StudentInstitution.model.js";
import Subscription from "../models/Subscription.model.js";
import User from "../models/User.model.js";

const DAY = 24 * 60 * 60 * 1000;
const TIMEZONE = "Asia/Kolkata";

/** Students of the demo college were created for demos and never signed up. */
async function demoStudentIds() {
  const colleges = await Institution.find({ name: /\bdemo\b/i }).distinct("_id");
  return colleges.length ? StudentInstitution.find({ institutionId: { $in: colleges } }).distinct("userId") : [];
}

/**
 * How far people get after signing up, grouped by when they signed up: by week for a number of
 * days, by month for all time (`days` null). Each count is people who have ever reached that step,
 * so a deleted resume still counts. Staff and demo students are left out.
 */
export async function userJourney(days = null) {
  const since = days ? new Date(Date.now() - days * DAY) : null;
  const period = days ? "week" : "month";
  const [demo, staff, owners, payers] = await Promise.all([
    demoStudentIds(),
    User.distinct("_id", { role: { $ne: "user" } }),
    Resume.distinct("userId"),
    Subscription.distinct("userId", {
      paymentMethod: "razorpay",
      isManualGrant: { $ne: true },
      paymentId: { $type: "string" },
      amount: { $gt: 0 },
      status: { $nin: ["pending", "failed"] },
    }),
  ]);
  const countIf = (condition) => ({ $sum: { $cond: [condition, 1, 0] } });

  const [periods, starts] = await Promise.all([
    User.aggregate([
      { $match: { role: "user", _id: { $nin: demo }, ...(since && { createdAt: { $gte: since } }) } },
      {
        $group: {
          _id: { $dateTrunc: { date: "$createdAt", unit: period, timezone: TIMEZONE, startOfWeek: "monday" } },
          signedUp: { $sum: 1 },
          savedResume: countIf({ $or: [{ $gt: ["$usage.resumesCreated", 0] }, { $in: ["$_id", owners] }] }),
          downloaded: countIf({ $gt: ["$usage.resumesDownloaded", 0] }),
          paid: countIf({ $in: ["$_id", payers] }),
        },
      },
      { $sort: { _id: -1 } },
    ]),
    Resume.aggregate([
      { $match: { startedFrom: { $in: ["upload", "guided", "checker"] }, userId: { $nin: [...demo, ...staff] }, ...(since && { createdAt: { $gte: since } }) } },
      { $group: { _id: "$startedFrom", count: { $sum: 1 } } },
    ]),
  ]);

  const rows = periods.map(({ _id, ...counts }) => ({ start: _id, ...counts }));
  const total = { signedUp: 0, savedResume: 0, downloaded: 0, paid: 0 };
  for (const row of rows) for (const step of Object.keys(total)) total[step] += row[step];
  const startedFrom = { upload: 0, guided: 0, checker: 0 };
  for (const { _id, count } of starts) startedFrom[_id] = count;
  return { period, total, rows, startedFrom };
}
