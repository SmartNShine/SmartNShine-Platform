import User from "../models/User.model.js";
import { attachCampusPlan } from "./campusEntitlement.service.js";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Everyone who uploaded a resume file since their daily count last started, most uploads first.
 * A count only goes back to zero when its owner next visits, so counts over a day old are left out.
 * `limit` is null when the plan has no daily limit.
 */
export async function uploadsToday() {
  const users = await User.find({
    role: { $ne: "admin" },
    "usage.aiResumeExtractionsToday": { $gt: 0 },
    "usage.lastDailyReset": { $gt: new Date(Date.now() - DAY) },
  }).select("name email role subscription usage");

  const rows = await Promise.all(users.map(async (user) => {
    await attachCampusPlan(user); // students of an active campus can have a higher limit
    const limit = user.getUsageLimit("aiResumeExtractionsPerDay");
    return {
      userId: user._id,
      name: user.name,
      email: user.email,
      tier: user.subscription?.tier || "free",
      uploads: user.usage.aiResumeExtractionsToday,
      limit: Number.isFinite(limit) ? limit : null,
      atLimit: user.hasReachedLimit("aiResumeExtractionsPerDay"),
    };
  }));
  return rows.sort((a, b) => b.uploads - a.uploads);
}

export const uploadSummary = (rows) => ({
  uploads: rows.reduce((total, row) => total + row.uploads, 0),
  people: rows.length,
  atLimit: rows.filter((row) => row.atLimit).length,
});
