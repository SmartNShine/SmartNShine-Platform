import mongoose from "mongoose";

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  sourceResumeId: mongoose.Schema.Types.ObjectId,
  source: mongoose.Schema.Types.Mixed,
  uploadedText: String,
  jobDescription: { type: String, required: true },
  presentKeywords: [String],
  missingKeywords: [String],
  tailoring: mongoose.Schema.Types.Mixed,
  attemptId: String,
  leaseUntil: Date,
  expiresAt: { type: Date, required: true, expires: 0 },
});

export default mongoose.model("ATSScan", schema);
