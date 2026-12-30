import mongoose from "mongoose";

export const PROMO_EVENTS = ["auth_started", "auth_failed", "auth_succeeded", "otp_sent", "otp_failed", "claim_refused", "claimed", "sharing_started", "sharing_stopped"];

/** Audit trail of a campaign, and the source of its dashboard numbers. Never holds tokens or codes. */
const promoEventSchema = new mongoose.Schema(
  {
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "PromoCampaign", required: true },
    invitationId: { type: mongoose.Schema.Types.ObjectId, ref: "PromoInvitation" },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    type: { type: String, enum: PROMO_EVENTS, required: true },
    reason: { type: String },
    // The address is hashed, and only its domain is readable: enough to see "they used Gmail".
    emailHash: { type: String },
    emailDomain: { type: String },
    ipHash: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

promoEventSchema.index({ campaignId: 1, type: 1, createdAt: -1 });
promoEventSchema.index({ emailHash: 1, type: 1, createdAt: -1 });

export default mongoose.model("PromoEvent", promoEventSchema);
