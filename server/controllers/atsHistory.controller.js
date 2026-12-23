import { isObjectIdOrHexString } from "mongoose";
import ATSAnalysis, { getJobDescriptionPreview } from "../models/ATSAnalysis.model.js";
import ATSScan from "../models/ATSScan.model.js";

const pageSize = 15;
const legacySourceLabel = (scan) => scan.sourceResumeId ? "Saved resume" : "Uploaded resume";
const recordInfo = (record, sourceLabel = record.sourceLabel) => ({
  id: String(record._id),
  createdAt: record._id.getTimestamp(),
  sourceLabel,
});

export async function listATSAnalyses(req, res) {
  const { before } = req.query;
  if (before !== undefined && (typeof before !== "string" || !isObjectIdOrHexString(before))) {
    return res.status(400).json({ error: "Invalid analysis history cursor." });
  }

  const userId = req.user._id || req.user.userId;
  const filter = { userId, ...(before && { _id: { $lt: before } }) };
  try {
    const [reports, snapshots] = await Promise.all([
      ATSAnalysis.find(filter).select("sourceLabel jobDescriptionPreview result.match_score")
        .sort({ _id: -1 }).limit(pageSize + 1).lean(),
      ATSScan.find({ ...filter, expiresAt: { $gt: new Date() } })
        .select("sourceResumeId jobDescription").sort({ _id: -1 }).limit(pageSize + 1).lean(),
    ]);
    // Archived reports reuse their snapshot ID so recent scans appear only once.
    const entries = new Map(snapshots.map((scan) => [String(scan._id), {
      ...recordInfo(scan, legacySourceLabel(scan)),
      jobDescriptionPreview: getJobDescriptionPreview(scan.jobDescription),
      partial: true,
    }]));
    for (const report of reports) {
      entries.set(String(report._id), {
        ...recordInfo(report),
        jobDescriptionPreview: report.jobDescriptionPreview,
        matchScore: report.result?.match_score,
      });
    }
    const ordered = [...entries.values()].sort((a, b) => b.id.localeCompare(a.id));
    const analyses = ordered.slice(0, pageSize);
    res.set("Cache-Control", "private, no-store");
    return res.json({ analyses, nextCursor: ordered.length > pageSize ? analyses.at(-1).id : null });
  } catch (error) {
    console.error("Unable to list ATS analyses", error.name);
    return res.status(503).json({ error: "Analysis history is temporarily unavailable. Try again shortly." });
  }
}

export async function getATSAnalysis(req, res) {
  const { id } = req.params;
  if (!isObjectIdOrHexString(id)) return res.status(400).json({ error: "Invalid analysis ID." });

  const filter = { _id: id, userId: req.user._id || req.user.userId };
  try {
    res.set("Cache-Control", "private, no-store");
    const report = await ATSAnalysis.findOne(filter).select("sourceLabel jobDescription result").lean();
    if (report) {
      return res.json({ ...recordInfo(report), jobDescription: report.jobDescription, result: report.result });
    }
    const scan = await ATSScan.findOne({ ...filter, expiresAt: { $gt: new Date() } })
      .select("sourceResumeId jobDescription presentKeywords missingKeywords").lean();
    if (!scan) return res.status(404).json({ error: "This analysis is no longer available." });

    return res.json({
      ...recordInfo(scan, legacySourceLabel(scan)),
      jobDescription: scan.jobDescription,
      result: { present_keywords: scan.presentKeywords, missing_keywords: scan.missingKeywords },
      partial: true,
    });
  } catch (error) {
    console.error("Unable to load ATS analysis", error.name);
    return res.status(503).json({ error: "This analysis is temporarily unavailable. Try again shortly." });
  }
}
