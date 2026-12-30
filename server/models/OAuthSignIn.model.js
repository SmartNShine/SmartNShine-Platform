import mongoose from "mongoose";

/**
 * One Google or GitHub sign-in in progress. Short-lived: MongoDB deletes it after
 * `expiresAt`. Every secret a browser holds is stored here only as a hash.
 */
const oauthSignInSchema = new mongoose.Schema({
  provider: {type: String, enum: ["google", "github"], required: true},
  // started → exchanging → finished; deleted when the website collects the result
  status: {
    type: String,
    enum: ["started", "exchanging", "finished"],
    default: "started",
  },
  stateHash: {type: String, required: true, unique: true},
  cookieHash: {type: String, required: true},
  // The website to return to, already checked against the allowed origins.
  clientOrigin: {type: String, required: true},
  // SHA-256 of a secret that stays in the browser tab; needed to collect the result.
  clientChallenge: {type: String, required: true},

  codeHash: {type: String, index: true, sparse: true},
  userId: {type: mongoose.Schema.Types.ObjectId, ref: "User"},
  passwordRemoved: {type: Boolean, default: false},

  expiresAt: {type: Date, required: true},
});

oauthSignInSchema.index({expiresAt: 1}, {expireAfterSeconds: 0});

export default mongoose.model("OAuthSignIn", oauthSignInSchema);
