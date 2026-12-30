import AdminLog from "../models/AdminLog.model.js";
import PromoCampaign from "../models/PromoCampaign.model.js";
import PromoRedemption from "../models/PromoRedemption.model.js";
import { PROMO_LIMIT_FIELDS } from "../config/plans.js";
import {
  campaignStats, createCampaign, createSharedLink, getCampaign, inviteEmails, listInvitations, listRedemptions,
  revokeAllAccess, revokeInvitation, setCampaignStatus, toCsv, updateCampaign,
} from "../services/promoAdmin.service.js";
import { extendPromoAccess, PromoError, revokePromoAccess } from "../services/promoCampaign.service.js";
import { linkedCollege } from "../services/promoSharing.service.js";
import logger from "../utils/logger.js";
import { normalizeIp } from "../utils/clientIp.js";
import mongoose from "mongoose";

/** Admin side of college campaigns, mounted behind the admin check in admin.routes.js. */

const endpoint = (handler, status = 200) => async (req, res) => {
  try {
    const result = await handler(req, res);
    if (!res.headersSent) res.status(status).json({ success: true, ...result });
  } catch (error) {
    if (error instanceof PromoError) {
      return res.status(error.status).json({ success: false, code: error.code, message: error.message });
    }
    logger.error("College campaign admin request failed", error, { route: req.route?.path }, "PROMO");
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};

/** Audit trail. Links and tokens are never written here. */
const audit = (req, campaign, description, metadata) => AdminLog.create({
  adminId: req.adminUser._id,
  action: "promo_campaign",
  targetType: "campaign",
  targetId: campaign._id ?? campaign,
  description,
  metadata,
  ipAddress: normalizeIp(req.ip),
});

const limitFields = () => Object.entries(PROMO_LIMIT_FIELDS).map(([key, field]) => ({
  key, label: field.label, per: field.per, default: field.default, max: field.plan === Infinity ? null : field.plan,
}));

export const list = endpoint(async () => ({
  campaigns: await PromoCampaign.find().sort({ createdAt: -1 }).lean(),
  limitFields: limitFields(),
}));

export const detail = endpoint(async (req) => {
  const campaign = await getCampaign(req.params.id);
  const [stats, college] = await Promise.all([campaignStats(campaign), linkedCollege(campaign)]);
  return { campaign, stats, college, limitFields: limitFields() };
});

export const create = endpoint(async (req) => {
  const campaign = await createCampaign(req.body, req.adminUser._id);
  await audit(req, campaign, `Created college campaign "${campaign.name}"`);
  return { campaign };
}, 201);

export const update = endpoint(async (req) => {
  const campaign = await updateCampaign(req.params.id, req.body);
  await audit(req, campaign, `Edited college campaign "${campaign.name}"`, { fields: Object.keys(req.body ?? {}) });
  return { campaign };
});

export const changeStatus = endpoint(async (req) => {
  const campaign = await setCampaignStatus(req.params.id, req.body?.status);
  await audit(req, campaign, `Set college campaign "${campaign.name}" to ${campaign.status}`);
  return { campaign };
});

export const sharedLink = endpoint(async (req) => {
  const { invitation, link } = await createSharedLink(req.params.id, req.body, req.adminUser._id);
  await audit(req, invitation.campaignId, "Created a new shared invitation link", { invitationId: invitation._id });
  return { link, expiresAt: invitation.expiresAt };
}, 201);

export const invite = endpoint(async (req) => {
  const result = await inviteEmails(req.params.id, req.body, req.adminUser._id);
  await audit(req, new mongoose.Types.ObjectId(req.params.id), `Created ${result.links.length} individual invitations`);
  return result;
}, 201);

export const invitations = endpoint(async (req) => {
  const campaign = await getCampaign(req.params.id);
  return listInvitations(campaign._id, req.query);
});

export const removeInvitation = endpoint(async (req) => {
  const campaign = await getCampaign(req.params.id);
  const invitation = await revokeInvitation(campaign._id, req.params.invitationId);
  await audit(req, campaign, `Revoked a ${invitation.type} invitation`, { invitationId: invitation._id });
  return {};
});

export const redemptions = endpoint(async (req) => {
  const campaign = await getCampaign(req.params.id);
  return listRedemptions(campaign._id, req.query);
});

export const exportRedemptions = endpoint(async (req, res) => {
  const campaign = await getCampaign(req.params.id);
  const { rows } = await listRedemptions(campaign._id, {}, { all: true });
  await audit(req, campaign, `Exported ${rows.length} redemptions of "${campaign.name}"`);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${campaign.slug}-redemptions.csv"`);
  res.send(toCsv(
    ["Seat", "Name", "Email", "Claimed at", "Plan ends at", "Status", "Shares progress"],
    rows.reverse().map((row) => [
      row.seatNumber, row.name, row.email, row.redeemedAt, row.planEndsAt, row.state,
      { accepted: "Yes", declined: "No" }[row.sharing] ?? "Not answered",
    ]),
  ));
});

const ownedRedemption = async (req) => {
  const campaign = await getCampaign(req.params.id);
  const { redemptionId } = req.params;
  const found = mongoose.isValidObjectId(redemptionId) &&
    await PromoRedemption.exists({ _id: redemptionId, campaignId: campaign._id });
  if (!found) throw new PromoError("not_found", { status: 404, message: "Redemption not found." });
  return { campaign, redemptionId };
};

export const removeAccess = endpoint(async (req) => {
  const { campaign, redemptionId } = await ownedRedemption(req);
  const redemption = await revokePromoAccess(redemptionId);
  if (!redemption) throw new PromoError("already_revoked", { status: 409, message: "This plan was already removed." });
  await audit(req, campaign, `Removed the college plan of ${redemption.email}`, { redemptionId });
  return {};
});

export const extendAccess = endpoint(async (req) => {
  const days = Number(req.body?.days);
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw new PromoError("invalid_input", { status: 400, message: "Days must be a whole number from 1 to 365." });
  }
  const { campaign, redemptionId } = await ownedRedemption(req);
  const subscription = await extendPromoAccess(redemptionId, days);
  if (!subscription) throw new PromoError("already_revoked", { status: 409, message: "This plan was removed, so it can't be extended." });
  await audit(req, campaign, `Extended a college plan by ${days} days`, { redemptionId });
  return { endDate: subscription.endDate };
});

/** Needs the campaign's link name typed out, so it can't happen by a stray click or call. */
export const removeAllAccess = endpoint(async (req) => {
  const campaign = await getCampaign(req.params.id);
  if (req.body?.confirm !== campaign.slug) {
    throw new PromoError("not_confirmed", { status: 400, message: `Type "${campaign.slug}" to confirm.` });
  }
  const revoked = await revokeAllAccess(campaign._id);
  await audit(req, campaign, `Removed the college plan of all ${revoked} students in "${campaign.name}"`);
  return { revoked };
});
