import mongoose from "mongoose";

export const getJobDescriptionPreview = (text) =>
  text.trimStart().slice(0, 180).replace(/\s+/g, " ").trimEnd();

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  sourceLabel: { type: String, required: true },
  jobDescription: { type: String, required: true },
  jobDescriptionPreview: { type: String, required: true },
  result: {
    match_score: Number,
    eligible: Boolean,
    present_keywords: [String],
    missing_keywords: [String],
    strengths: [String],
    improvements: [String],
  },
});

schema.index({ userId: 1, _id: -1 });

export default mongoose.model("ATSAnalysis", schema);
