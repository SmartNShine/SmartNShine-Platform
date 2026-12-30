import mongoose from "mongoose";
import { PROMO_DEFAULT_LIMITS } from "../config/plans.js";
import { promoLimitsSchema } from "./promoLimits.schema.js";

export const CAMPAIGN_STATUSES = ["draft", "active", "paused", "expired"];
export const VERIFICATION_METHODS = ["none", "email_otp"];
/** What happens when a student who already has a plan claims the offer. */
export const EXISTING_PLAN_POLICIES = ["keep_existing", "start_after_existing"];

const promoCampaignSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // Part of every link already sent out, so it never changes.
    slug: { type: String, required: true, unique: true, immutable: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/, maxlength: 60 },
    institutionName: { type: String, required: true, trim: true, maxlength: 160 },
    // Used in running text, like "the first 100 verified SGGS students".
    institutionShortName: { type: String, trim: true, maxlength: 40, default: "" },
    logoUrl: { type: String, trim: true, maxlength: 500, default: "" },
    // The college's placement portal. Students who agree to share appear in its dashboard.
    institutionId: { type: mongoose.Schema.Types.ObjectId, ref: "Institution", default: null, index: true },
    // Matched exactly: "sggs.ac.in" does not allow "mail.sggs.ac.in".
    allowedDomains: { type: [String], required: true, validate: (domains) => domains.length > 0 },

    // The existing plan this campaign gives. The one-time pass is tied to a single resume, so only Pro fits.
    tier: { type: String, enum: ["pro"], default: "pro" },
    plan: { type: String, enum: ["monthly"], default: "monthly" },
    durationDays: { type: Number, required: true, min: 1, max: 1095 },
    limits: { type: promoLimitsSchema, default: () => ({ ...PROMO_DEFAULT_LIMITS }) },

    maxRedemptions: { type: Number, required: true, min: 1, max: 100000 },
    // Changed only inside the redemption transaction, together with the redemption itself.
    redeemedCount: { type: Number, default: 0, min: 0 },

    startsAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    status: { type: String, enum: CAMPAIGN_STATUSES, default: "draft", index: true },
    additionalVerification: { type: String, enum: VERIFICATION_METHODS, default: "none" },
    existingPlanPolicy: { type: String, enum: EXISTING_PLAN_POLICIES, default: "keep_existing" },
    // When on, the shared link works only for emails that have an individual invitation.
    invitedEmailsOnly: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

export default mongoose.model("PromoCampaign", promoCampaignSchema);
