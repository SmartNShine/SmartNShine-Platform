import mongoose from "mongoose";
import Institution from "../models/Institution.model.js";
import PromoAuthTransaction from "../models/PromoAuthTransaction.model.js";
import PromoCampaign, {
  CAMPAIGN_STATUSES, EXISTING_PLAN_POLICIES, VERIFICATION_METHODS,
} from "../models/PromoCampaign.model.js";
import PromoEvent from "../models/PromoEvent.model.js";
import PromoInvitation from "../models/PromoInvitation.model.js";
import PromoRedemption from "../models/PromoRedemption.model.js";
import { PROMO_LIMIT_FIELDS } from "../config/plans.js";
import {
  applyLimitsToClaimed, hashToken, invitationLink, PromoError, randomToken, revokePromoAccess,
} from "./promoCampaign.service.js";

/** What an admin can do with college campaigns. Callers must already have checked the admin role. */

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DOMAIN_RE = /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const EMAIL_RE = /^[^\s@,;"'<>()]+@[^\s@,;"'<>()]+\.[a-z]{2,}$/;
const PUBLIC_MAIL = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "yahoo.com", "yahoo.in",
  "icloud.com", "proton.me", "protonmail.com", "rediffmail.com", "zoho.com",
]);
export const MAX_IMPORT = 5000;

const invalid = (message) => new PromoError("invalid_input", { status: 400, message });
const notFound = (what) => new PromoError("not_found", { status: 404, message: `${what} not found.` });

const wholeNumber = (value, label, min, max) => {
  const number = typeof value === "string" && value.trim() ? Number(value) : value;
  if (!Number.isInteger(number) || number < min || number > max) {
    throw invalid(`${label} must be a whole number from ${min} to ${max}.`);
  }
  return number;
};
const text = (value, label, max) => {
  if (typeof value !== "string" || !value.trim()) throw invalid(`${label} is required.`);
  if (value.trim().length > max) throw invalid(`${label} can be at most ${max} characters.`);
  return value.trim();
};
const date = (value, label) => {
  if (value === null || value === "") return null;
  const parsed = new Date(value);
  if (typeof value !== "string" || Number.isNaN(parsed.getTime())) throw invalid(`${label} isn't a valid date.`);
  return parsed;
};
const oneOf = (value, label, options) => {
  if (!options.includes(value)) throw invalid(`${label} must be one of: ${options.join(", ")}.`);
  return value;
};

function domains(value) {
  const list = (Array.isArray(value) ? value : String(value ?? "").split(/[\s,;]+/))
    .map((item) => String(item).trim().toLowerCase().replace(/^@/, "")).filter(Boolean);
  if (!list.length) throw invalid("Add at least one college email domain.");
  if (list.length > 20) throw invalid("A campaign can have at most 20 domains.");
  for (const domain of list) {
    if (!DOMAIN_RE.test(domain)) throw invalid(`"${domain}" isn't a valid domain. Use something like sggs.ac.in.`);
    if (PUBLIC_MAIL.has(domain)) throw invalid(`${domain} is open to everyone, so it can't be a college domain.`);
  }
  return [...new Set(list)];
}

function logo(value) {
  if (!value) return "";
  let url;
  try { url = new URL(value); } catch { throw invalid("The logo must be a full https:// address."); }
  if (url.protocol !== "https:" || value.length > 500) throw invalid("The logo must be a full https:// address.");
  return url.href;
}

function limits(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid("Limits are missing.");
  const result = {};
  for (const [key, { label, plan }] of Object.entries(PROMO_LIMIT_FIELDS)) {
    if (!(key in value)) continue;
    const max = plan === Infinity ? 100000 : plan;
    result[key] = value[key] === null || value[key] === "" ? null : wholeNumber(value[key], label, 0, max);
  }
  return result;
}

const READERS = {
  name: (value) => text(value, "Campaign name", 120),
  institutionName: (value) => text(value, "Institution name", 160),
  institutionShortName: (value) => (value ? text(value, "Short name", 40) : ""),
  logoUrl: logo,
  allowedDomains: domains,
  durationDays: (value) => wholeNumber(value, "Plan length in days", 1, 1095),
  maxRedemptions: (value) => wholeNumber(value, "Number of seats", 1, 100000),
  startsAt: (value) => date(value, "Start date"),
  expiresAt: (value) => date(value, "End date"),
  additionalVerification: (value) => oneOf(value, "Extra verification", VERIFICATION_METHODS),
  existingPlanPolicy: (value) => oneOf(value, "Existing plan rule", EXISTING_PLAN_POLICIES),
  invitedEmailsOnly: (value) => {
    if (typeof value !== "boolean") throw invalid("Invited emails only must be on or off.");
    return value;
  },
  institutionId: (value) => {
    if (value === null || value === "") return null;
    if (!mongoose.isObjectIdOrHexString(value)) throw invalid("Choose a college from the list.");
    return String(value);
  },
};

const readFields = (body) => Object.fromEntries(
  Object.entries(READERS).filter(([key]) => body?.[key] !== undefined).map(([key, read]) => [key, read(body[key])]),
);

const checkDates = ({ startsAt, expiresAt }) => {
  if (startsAt && expiresAt && expiresAt <= startsAt) throw invalid("The end date must be after the start date.");
};

/** Students agreed to share with one named college, so the campaign can't be pointed at another. */
async function checkCollege(next, campaign, db = null) {
  if (next === undefined || String(next) === String(campaign?.institutionId ?? null)) return;
  if (next && !(await Institution.exists({ _id: next }).session(db))) throw invalid("That college doesn't exist any more. Choose another.");
  // A college that was deleted can be replaced: its links don't carry over, so students are asked again.
  if (!campaign?.institutionId || !(await Institution.exists({ _id: campaign.institutionId }).session(db))) return;
  if (await PromoRedemption.exists({ campaignId: campaign._id, sharing: "accepted" }).session(db)) {
    throw invalid("Students already share their progress with this college, so it can't be changed.");
  }
}

/** A campaign that still needs this college: any that hasn't ended, drafts and paused ones included. */
export const openCampaignFor = (institutionId) => PromoCampaign.findOne({
  institutionId,
  status: { $ne: "expired" },
  $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
}).select("name").lean();

export async function getCampaign(id) {
  const campaign = mongoose.isValidObjectId(id) && await PromoCampaign.findById(id);
  if (!campaign) throw notFound("Campaign");
  return campaign;
}

export async function createCampaign(body, adminId) {
  for (const key of ["name", "institutionName", "allowedDomains", "durationDays", "maxRedemptions"]) {
    if (body?.[key] === undefined) READERS[key](undefined);
  }
  const slug = String(body.slug ?? "").trim().toLowerCase();
  if (!SLUG_RE.test(slug) || slug.length > 60) {
    throw invalid("The link name can use small letters, numbers and single dashes, like sggs.");
  }
  // These are fixed API paths under /api/offers.
  if (["auth", "code", "claim", "sharing"].includes(slug)) throw invalid("That link name is reserved. Choose another.");
  const fields = readFields(body);
  checkDates(fields);
  await checkCollege(fields.institutionId);
  try {
    return await PromoCampaign.create({
      ...fields, slug, createdBy: adminId, ...(body.limits ? { limits: limits(body.limits) } : {}),
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new PromoError("slug_taken", { status: 409, message: `Another campaign already uses the link name "${slug}".` });
    }
    throw error;
  }
}

/** Edit a campaign. Plans already given keep their terms, unless `applyLimitsToClaimed` is true. */
export async function updateCampaign(id, body) {
  const fields = readFields(body);
  const newLimits = body?.limits ? limits(body.limits) : null;
  return mongoose.connection.transaction(async (db) => {
    const campaign = mongoose.isValidObjectId(id) && await PromoCampaign.findById(id).session(db);
    if (!campaign) throw notFound("Campaign");
    if (fields.maxRedemptions < campaign.redeemedCount) {
      throw invalid(`${campaign.redeemedCount} seats are already claimed, so the total can't go below that.`);
    }
    await checkCollege(fields.institutionId, campaign, db);
    campaign.set(fields);
    if (newLimits) campaign.limits.set(newLimits);
    checkDates(campaign);
    // A claim happening right now updates this same document, so one of the two retries.
    await campaign.save({ session: db });
    if (newLimits && body.applyLimitsToClaimed === true) await applyLimitsToClaimed(campaign, db);
    return campaign;
  });
}

export async function setCampaignStatus(id, status) {
  oneOf(status, "Status", CAMPAIGN_STATUSES);
  const campaign = await getCampaign(id);
  if (status === "draft" && campaign.redeemedCount > 0) throw invalid("Students have already claimed, so this can't be a draft again.");
  if (status === "active") {
    if (campaign.expiresAt && campaign.expiresAt <= new Date()) throw invalid("The end date has passed. Change it first.");
    // The unique indexes protect against double claims, so never open a campaign without them.
    await Promise.all([PromoCampaign, PromoInvitation, PromoRedemption, PromoAuthTransaction].map((model) => model.createIndexes()));
  }
  campaign.status = status;
  await campaign.save();
  return campaign;
}

/* ---------- Invitations ---------- */

/** Make a new shared link. The previous one stops working at once. The link is returned only here. */
export async function createSharedLink(id, { expiresAt } = {}, adminId) {
  const campaign = await getCampaign(id);
  const expiry = expiresAt === undefined ? null : date(expiresAt, "Link expiry");
  if (expiry && expiry <= new Date()) throw invalid("The link expiry must be in the future.");
  const token = randomToken();
  const invitation = await mongoose.connection.transaction(async (db) => {
    await PromoInvitation.updateMany(
      { campaignId: campaign._id, type: "shared", revokedAt: null }, { $set: { revokedAt: new Date() } }, { session: db },
    );
    const [created] = await PromoInvitation.create([{
      campaignId: campaign._id, type: "shared", tokenHash: hashToken(token), expiresAt: expiry, createdBy: adminId,
    }], { session: db });
    return created;
  });
  return { invitation, link: invitationLink(campaign.slug, token) };
}

/** Pull addresses out of a pasted list or a CSV with other columns, and say what was skipped. */
export function readEmails(input, allowedDomains) {
  const cells = String(input ?? "").replace(/^\uFEFF/, "").split(/[\s,;]+/)
    .map((cell) => cell.trim().replace(/^["'<(]+|[>"')]+$/g, "").toLowerCase())
    .filter((cell) => cell.includes("@"));
  const emails = new Set();
  const skipped = new Set();
  for (const cell of cells) {
    const valid = EMAIL_RE.test(cell) && allowedDomains.includes(cell.split("@").at(-1));
    (valid ? emails : skipped).add(cell);
  }
  return { emails: [...emails], skipped: [...skipped] };
}

/** Create one private link per email. Links are returned only here, for the admin to send. */
export async function inviteEmails(id, { emails: input, expiresAt, replace = false } = {}, adminId) {
  const campaign = await getCampaign(id);
  const expiry = expiresAt === undefined ? null : date(expiresAt, "Link expiry");
  if (expiry && expiry <= new Date()) throw invalid("The link expiry must be in the future.");
  const { emails, skipped } = readEmails(Array.isArray(input) ? input.join("\n") : input, campaign.allowedDomains);
  if (!emails.length) {
    throw invalid(`No ${campaign.allowedDomains.map((domain) => `@${domain}`).join(" or ")} addresses were found.`);
  }
  if (emails.length > MAX_IMPORT) throw invalid(`Import at most ${MAX_IMPORT} emails at a time.`);

  const links = await mongoose.connection.transaction(async (db) => {
    const now = new Date();
    const existing = { campaignId: campaign._id, type: "individual", email: { $in: emails }, revokedAt: null };
    let fresh = emails;
    if (replace) {
      await PromoInvitation.updateMany(existing, { $set: { revokedAt: now } }, { session: db });
    } else {
      const invited = new Set(await PromoInvitation.find(existing).session(db).distinct("email"));
      fresh = emails.filter((email) => !invited.has(email));
    }
    const created = fresh.map((email) => ({ email, token: randomToken() }));
    await PromoInvitation.insertMany(created.map(({ email, token }) => ({
      campaignId: campaign._id, type: "individual", email, tokenHash: hashToken(token), expiresAt: expiry, createdBy: adminId,
    })), { session: db });
    return created.map(({ email, token }) => ({ email, link: invitationLink(campaign.slug, token) }));
  });
  return { links, alreadyInvited: emails.length - links.length, skipped: skipped.slice(0, 50), skippedCount: skipped.length };
}

export async function revokeInvitation(id, invitationId) {
  const invitation = mongoose.isValidObjectId(invitationId) && await PromoInvitation.findOneAndUpdate(
    { _id: invitationId, campaignId: id, revokedAt: null }, { $set: { revokedAt: new Date() } }, { new: true },
  );
  if (!invitation) throw notFound("Working invitation");
  return invitation;
}

/* ---------- Reading ---------- */

const pageOf = (query, size = 25) => {
  const page = Math.max(1, Number.parseInt(query?.page, 10) || 1);
  return { page, size, skip: (page - 1) * size };
};
const contains = (value) => new RegExp(String(value).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

export async function listInvitations(id, query = {}) {
  const { page, size, skip } = pageOf(query);
  const filter = { campaignId: id };
  if (query.search) filter.email = contains(query.search);
  const [rows, total] = await Promise.all([
    PromoInvitation.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(size).lean(),
    PromoInvitation.countDocuments(filter),
  ]);
  const claimed = new Set((await PromoRedemption.distinct("email", {
    campaignId: id, email: { $in: rows.map((row) => row.email).filter(Boolean) },
  })));
  const now = new Date();
  return {
    rows: rows.map(({ _id, type, email, expiresAt, revokedAt, createdAt }) => ({
      _id, type, email, expiresAt, createdAt,
      state: revokedAt ? "revoked" : claimed.has(email) ? "claimed" : expiresAt && expiresAt <= now ? "expired" : "working",
    })),
    total, page, pages: Math.max(1, Math.ceil(total / size)),
  };
}

const redemptionRow = (now) => (row) => {
  const plan = row.subscriptionId;
  const running = plan?.status === "active" && plan.endDate > now;
  return {
    _id: row._id, seatNumber: row.seatNumber, name: row.name, email: row.email, userId: row.userId,
    redeemedAt: row.redeemedAt, planEndsAt: plan?.endDate ?? null, sharing: row.sharing ?? null,
    state: row.status === "revoked" ? "revoked" : plan?.status === "pending" ? "waiting" : running ? "active" : "ended",
  };
};

export async function listRedemptions(id, query = {}, { all = false } = {}) {
  const { page, size, skip } = pageOf(query);
  const filter = { campaignId: id };
  if (query.search) filter.$or = [{ email: contains(query.search) }, { name: contains(query.search) }];
  const find = PromoRedemption.find(filter).sort({ seatNumber: -1 }).populate("subscriptionId", "status endDate").lean();
  const [rows, total] = await Promise.all([
    all ? find : find.skip(skip).limit(size), PromoRedemption.countDocuments(filter),
  ]);
  return { rows: rows.map(redemptionRow(new Date())), total, page, pages: Math.max(1, Math.ceil(total / size)) };
}

export async function campaignStats(campaign) {
  const campaignId = campaign._id;
  const now = new Date();
  const lapsed = { campaignId, revokedAt: null, expiresAt: { $lte: now } };
  const [events, reasons, working, revoked, expired, revokedPlans, ends] = await Promise.all([
    PromoEvent.aggregate([{ $match: { campaignId } }, { $group: { _id: "$type", count: { $sum: 1 } } }]),
    PromoEvent.aggregate([
      { $match: { campaignId, type: { $in: ["auth_failed", "claim_refused"] } } },
      { $group: { _id: "$reason", count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 8 },
    ]),
    PromoInvitation.countDocuments({ campaignId, revokedAt: null, $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }),
    PromoInvitation.countDocuments({ campaignId, revokedAt: { $ne: null } }),
    PromoInvitation.countDocuments(lapsed),
    PromoRedemption.countDocuments({ campaignId, status: "revoked" }),
    PromoRedemption.aggregate([
      { $match: { campaignId, status: "active" } },
      { $lookup: { from: "subscriptions", localField: "subscriptionId", foreignField: "_id", as: "plan" } },
      { $unwind: "$plan" }, { $match: { "plan.endDate": { $gt: now } } },
      { $group: { _id: null, first: { $min: "$plan.endDate" }, last: { $max: "$plan.endDate" }, count: { $sum: 1 } } },
    ]),
  ]);
  const count = Object.fromEntries(events.map(({ _id, count: n }) => [_id, n]));
  const started = count.auth_started ?? 0;
  return {
    seats: campaign.maxRedemptions,
    claimed: campaign.redeemedCount,
    left: Math.max(0, campaign.maxRedemptions - campaign.redeemedCount),
    signIns: { started, succeeded: count.auth_succeeded ?? 0, failed: count.auth_failed ?? 0 },
    conversion: started ? campaign.redeemedCount / started : null,
    refusals: reasons.map(({ _id, count: n }) => ({ reason: _id || "unknown", count: n })),
    invitations: { working, revoked, expired },
    plans: { running: ends[0]?.count ?? 0, revoked: revokedPlans, firstEndsAt: ends[0]?.first ?? null, lastEndsAt: ends[0]?.last ?? null },
  };
}

/* ---------- Plans already given ---------- */

/** End the plan of every student who claimed. Only ever called on an explicit admin request. */
export async function revokeAllAccess(id) {
  const campaign = await getCampaign(id);
  const ids = await PromoRedemption.find({ campaignId: campaign._id, status: "active" }).distinct("_id");
  let revoked = 0;
  for (const redemptionId of ids) {
    if (await revokePromoAccess(redemptionId, { reason: "Campaign access removed by admin" })) revoked += 1;
  }
  return revoked;
}

/** A spreadsheet runs cells that start with these characters, and names come from students. */
const csvCell = (value) => {
  const cell = value instanceof Date ? value.toISOString() : String(value ?? "");
  return `"${(/^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell).replace(/"/g, '""')}"`;
};
export const toCsv = (header, rows) => [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
