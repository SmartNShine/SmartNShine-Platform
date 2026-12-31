import mongoose from "mongoose";

/**
 * One claimed seat. The unique indexes are the last line of defence: whatever the
 * code does, a person cannot claim twice and a seat number cannot be given twice.
 */
const promoRedemptionSchema = new mongoose.Schema(
  {
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "PromoCampaign", required: true },
    invitationId: { type: mongoose.Schema.Types.ObjectId, ref: "PromoInvitation", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    subscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: "Subscription", required: true },
    // Kept here so the record outlives a deleted or renamed account.
    email: { type: String, required: true, lowercase: true },
    name: { type: String, default: "" },
    googleSub: { type: String, required: true, select: false },
    seatNumber: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ["active", "revoked"], default: "active" },
    redeemedAt: { type: Date, default: Date.now },
    revokedAt: { type: Date, default: null },
    // The student's answer about sharing progress with the college. Unset until they answer.
    // The link itself, with the consent, is a StudentInstitution record.
    sharing: { type: String, enum: ["accepted", "declined"] },
    sharingAnsweredAt: { type: Date },
  },
  { timestamps: true },
);

promoRedemptionSchema.index({ campaignId: 1, userId: 1 }, { unique: true });
promoRedemptionSchema.index({ campaignId: 1, email: 1 }, { unique: true });
promoRedemptionSchema.index({ campaignId: 1, googleSub: 1 }, { unique: true });
promoRedemptionSchema.index({ campaignId: 1, seatNumber: 1 }, { unique: true });
promoRedemptionSchema.index({ userId: 1, redeemedAt: -1 });

export default mongoose.model("PromoRedemption", promoRedemptionSchema);
