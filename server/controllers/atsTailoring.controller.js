import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import mongoose from "mongoose";
import ATSScan from "../models/ATSScan.model.js";
import Resume from "../models/Resume.model.js";
import User from "../models/User.model.js";
import { tailorResume } from "../services/aiRouter.service.js";
import { getATSProviderBillingError } from "../utils/atsProviderErrors.js";
import {
  buildTailoredResume,
  collectTailoringEvidence,
  parseScannedResume,
  snapshotResume,
} from "../services/resumeTailoring.service.js";

const leaseMs = 2 * 60 * 1000;
const tailoringVersion = 6;
const missingScan = (res) => res.status(404).json({
  error: "This scan is unavailable or has expired. Run a new scan to tailor your resume.",
});
const jsonValue = (value) => JSON.parse(JSON.stringify(value));
const sendTailoring = (req, res, tailoring) => res.json({
  ...tailoring,
  ...(req.tailoringSource && {
    sourceResumeId: String(req.tailoringSource._id),
    sourceUpdatedAt: req.tailoringSource.updatedAt ?? null,
  }),
});

export async function loadTailoringScan(req, res, next) {
  const { scanId } = req.body || {};
  if (typeof scanId !== "string" || !mongoose.isObjectIdOrHexString(scanId)) {
    return res.status(400).json({ error: "Choose a completed ATS scan." });
  }
  try {
    const userId = req.user._id || req.user.userId;
    const scan = await ATSScan.findOne({ _id: scanId, userId, expiresAt: { $gt: new Date() } }).lean();
    if (!scan) return missingScan(res);
    if (scan.sourceResumeId) {
      const source = await Resume.findOne({ _id: scan.sourceResumeId, userId }).lean();
      if (!source) return missingScan(res);
      if (!isDeepStrictEqual(jsonValue(snapshotResume(source)), jsonValue(scan.source || {}))) {
        return res.status(409).json({ error: "The saved resume changed after this scan. Run a new scan to tailor the latest version." });
      }
      req.tailoringSource = source;
    }
    if (scan.tailoring?.version === tailoringVersion) return sendTailoring(req, res, scan.tailoring);
    req.atsScan = scan;
    return next();
  } catch (error) {
    console.error("Unable to load ATS tailoring scan", error.name);
    return res.status(503).json({ error: "The saved scan is temporarily unavailable. Try again shortly." });
  }
}

export async function tailorScannedResume(req, res) {
  const scan = req.atsScan;
  const attemptId = randomUUID();
  const now = new Date();
  const filter = { _id: scan._id, userId: scan.userId };
  const attempt = { ...filter, attemptId };
  let claimed = false;

  try {
    const source = scan.source || parseScannedResume(scan.uploadedText || "");
    if (!source) {
      return res.status(422).json({
        error: "We couldn't reliably separate the sections in this file. Import and review it in Resume Studio, then scan the saved resume.",
      });
    }
    const evidence = collectTailoringEvidence(source).slice(0, 200);
    if (!evidence.length) {
      return res.status(422).json({ error: "Add experience, projects, or skills to the source resume and run a new scan." });
    }

    claimed = Boolean(await ATSScan.findOneAndUpdate({
      ...filter,
      expiresAt: { $gt: now },
      "tailoring.version": { $ne: tailoringVersion },
      $or: [{ leaseUntil: { $exists: false } }, { leaseUntil: { $lte: now } }],
    }, { $set: { attemptId, leaseUntil: new Date(now.getTime() + leaseMs) } }));
    if (!claimed) {
      const current = await ATSScan.findOne({ ...filter, expiresAt: { $gt: new Date() } }).select("tailoring").lean();
      if (!current) return missingScan(res);
      if (current.tailoring?.version === tailoringVersion) return sendTailoring(req, res, current.tailoring);
      return res.status(409).json({ error: "Resume edits are already being generated for this scan. Try again shortly." });
    }

    const input = evidence.map(({ id, label, text, path, editable }) =>
      ({ id, section: path[0], label: label.slice(0, 160), text: text.slice(0, 900), editable }));
    const result = await tailorResume(input, scan.jobDescription, req.user, { evidenceOnly: true });
    const { resumeData, review } = buildTailoredResume(
      source, scan.jobDescription, evidence, result.data, scan.missingKeywords, scan.presentKeywords,
    );
    const original = jsonValue(source);
    const tailoring = {
      ...(scan.sourceResumeId
        ? { resumePatch: Object.fromEntries(Object.entries(resumeData).filter(([key, value]) =>
          key !== "resumeTitle" && !isDeepStrictEqual(value, original[key]))) }
        : { resumeData }),
      review,
      version: tailoringVersion,
    };
    const stored = await ATSScan.updateOne({ ...attempt, expiresAt: { $gt: new Date() } }, {
      $set: { tailoring }, $unset: { attemptId: "", leaseUntil: "" },
    });
    if (!stored.modifiedCount) return missingScan(res);
    claimed = false;

    try {
      await User.updateOne({ _id: scan.userId }, {
        $inc: { "usage.aiGenerationsUsed": 1, "usage.aiGenerationsThisMonth": 1 },
      });
    } catch (error) {
      console.error("Unable to update tailoring usage counter", error.name);
    }
    return sendTailoring(req, res, tailoring);
  } catch (error) {
    console.error("ATS resume tailoring failed", error.name);
    const billingError = getATSProviderBillingError(error, req.user.role);
    if (billingError) return res.status(503).json(billingError);

    const rateLimited = error.status === 429;
    return res.status(rateLimited ? 429 : 502).json({
      error: rateLimited ? "The AI service is busy. Try again shortly." : "Tailoring couldn't finish. Your scan is still available so you can try again.",
    });
  } finally {
    if (claimed) {
      try {
        await ATSScan.updateOne(attempt, { $unset: { attemptId: "", leaseUntil: "" } });
      } catch (error) {
        console.error("Unable to release ATS tailoring attempt", error.name);
      }
    }
  }
}
