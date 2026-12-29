import mongoose from "mongoose";

/**
 * One student's trip from the offer page to Google and back. Short-lived: MongoDB
 * deletes it after `expiresAt`. Everything a browser holds is stored here as a hash.
 */
const promoAuthTransactionSchema = new mongoose.Schema({
  campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "PromoCampaign", required: true },
  invitationId: { type: mongoose.Schema.Types.ObjectId, ref: "PromoInvitation", required: true },
  // started → exchanging → verified → claimed, or failed
  status: { type: String, enum: ["started", "exchanging", "verified", "claimed", "failed"], default: "started" },

  stateHash: { type: String, required: true, unique: true },
  cookieHash: { type: String, required: true },
  nonce: { type: String, required: true },
  codeVerifier: { type: String, required: true },
  // SHA-256 of a secret that stays in the student's tab; the result can only be collected with it.
  clientChallenge: { type: String, required: true },
  sessionHash: { type: String, index: true, sparse: true },

  identity: {
    sub: String,
    email: String,
    name: String,
    picture: String,
  },
  otp: {
    codeHash: String,
    expiresAt: Date,
    attempts: { type: Number, default: 0 },
    sentCount: { type: Number, default: 0 },
    lastSentAt: Date,
    verifiedAt: Date,
  },
  redemptionId: { type: mongoose.Schema.Types.ObjectId, ref: "PromoRedemption" },
  createdAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
});

promoAuthTransactionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("PromoAuthTransaction", promoAuthTransactionSchema);
