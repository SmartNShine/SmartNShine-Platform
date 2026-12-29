import mongoose from "mongoose";

/** A campaign link. Only a hash of its token is stored, so a link can be shown just once. */
const promoInvitationSchema = new mongoose.Schema(
  {
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "PromoCampaign", required: true },
    type: { type: String, enum: ["shared", "individual"], required: true },
    tokenHash: { type: String, required: true, unique: true, select: false },
    // Individual invitations work only for this address.
    email: { type: String, lowercase: true, trim: true, default: null },
    expiresAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

// One working link per email, and one working shared link per campaign.
promoInvitationSchema.index(
  { campaignId: 1, type: 1, email: 1 },
  { unique: true, partialFilterExpression: { revokedAt: null } },
);
promoInvitationSchema.index({ campaignId: 1, createdAt: -1 });

export default mongoose.model("PromoInvitation", promoInvitationSchema);
