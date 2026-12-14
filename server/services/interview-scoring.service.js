/**
 * Strict interview scoring (scoring v2).
 *
 * The AI proposes scores; this module decides them. Every rule here only ever
 * lowers a score, so a generous model answer cannot inflate the result:
 *   - per answer: headline = the lower of the model's score and its own weighted
 *     dimensions, then hard caps (too short, non-English, buzzwords, missing STAR parts)
 *   - overall: weighted mean of every answered AND skipped question (skips count 0),
 *     never the model's own overall number
 *   - integrity: a flagged session is capped and cannot be recommended
 *   - recommendation: fixed thresholds; the model can only make it stricter
 */

export const SCORING_VERSION = "strict-v1";

/** Shared calibration text for every prompt that produces a score. */
export const SCORE_CALIBRATION = `SCORING CALIBRATION (STRICT — follow exactly):
- 90-100 Exceptional: correct, complete, specific trade-offs and edge cases, concrete evidence (numbers, named systems, real outcomes). Rare — fewer than 1 in 20 answers.
- 75-89 Strong: correct and specific with a real example; only small gaps.
- 60-74 Adequate: mostly correct but generic, shallow on the "why", or no concrete example.
- 40-59 Weak: partly correct, vague, textbook phrasing, or important parts of the question left unanswered.
- 20-39 Poor: mostly incorrect, off-topic, or buzzwords without substance.
- 0-19 No real answer: "I don't know", a few words, a refusal, or unrelated talk.
RULES:
- Start at 50 and move only on evidence actually present in the answer.
- Never reward length, confidence, politeness or enthusiasm by themselves.
- Never give credit for what the candidate might know but did not say.
- A factual error in a core claim caps the score at 55.
- The headline "score" must not exceed the average of the dimension scores.
- Judge against the stated experience level: a senior candidate needs senior depth for a high score.`;

const ANSWER_WEIGHTS = {
  technicalAccuracy: 0.35,
  depthAndTradeoffs: 0.25,
  evidenceAndGrounding: 0.25,
  communicationSignal: 0.15,
};

// [maximum score, reason] — checked in order, all that apply are recorded.
const LENGTH_CAPS = [
  [8, 10, "Answer was only a few words"],
  [25, 35, "Answer was too short to show real understanding"],
  [50, 60, "Answer was brief and left parts of the question unexplored"],
];
const NON_ENGLISH_CAP = 40;
const VAGUE_CAP = 50;
const NO_EVIDENCE_CAP = 80; // 81+ needs concrete evidence and depth
const STAR_ACTION_MISSING_CAP = 50;
const STAR_RESULT_MISSING_CAP = 65;
const MAX_ESTIMATE = 45;

const PEOPLE_TYPES = new Set(["behavioral", "situational"]);

/** 0–100 integer, or null when the value is not a number. */
export function toScore(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.max(0, Math.min(100, Math.round(number)));
}

const isMissing = (text) => !text || /\bmissing\b|\bnot (?:mentioned|provided|stated)\b|^\s*none\s*$/i.test(String(text));

function weightedDimensions(dims) {
  let total = 0;
  let weight = 0;
  for (const [key, w] of Object.entries(ANSWER_WEIGHTS)) {
    if (dims[key] === null) continue;
    total += dims[key] * w;
    weight += w;
  }
  return weight ? Math.round(total / weight) : null;
}

/**
 * Conservative score when the AI evaluation failed. It is never a passing grade:
 * a missing evaluation must not look like a good answer.
 */
export function estimateAnswerScore(signals = {}) {
  const words = signals.wordCount || 0;
  if (words < 8) return Math.min(words, 5);
  let score = 20;
  if (words >= 25) score += 8;
  if (words >= 60) score += 8;
  if (words >= 120) score += 5;
  if (signals.hasConcreteMetrics) score += 4;
  if (signals.isVagueOrFluffy) score -= 10;
  if (signals.isNonEnglishAnswer) score = Math.min(score, 25);
  return Math.max(0, Math.min(MAX_ESTIMATE, score));
}

/**
 * Turn a raw AI evaluation into the stored evaluation, applying the strict rules.
 *
 * @param {object|null} raw   the model's `evaluation` object (null when the call failed)
 * @param {object} context
 * @param {object} context.signals       analyzeAnswerSignals() output
 * @param {string} [context.questionType]
 */
export function finalizeAnswerEvaluation(raw, { signals = {}, questionType = "technical" } = {}) {
  const dims = {
    technicalAccuracy: toScore(raw?.technicalAccuracy),
    depthAndTradeoffs: toScore(raw?.depthAndTradeoffs),
    evidenceAndGrounding: toScore(raw?.evidenceAndGrounding),
    communicationSignal: toScore(raw?.communicationSignal ?? raw?.clarity),
  };
  const modelScore = toScore(raw?.score);
  const composite = weightedDimensions(dims);
  const caps = [];

  let score;
  let scoringMethod = "ai";
  if (modelScore === null && composite === null) {
    scoringMethod = "estimate";
    score = estimateAnswerScore(signals);
    caps.push("Automatic scoring was unavailable; this is a conservative estimate");
  } else {
    score = Math.min(modelScore ?? composite, composite ?? modelScore);
  }

  const cap = (limit, reason) => {
    if (score > limit) {
      score = limit;
      caps.push(reason);
    }
  };

  const words = signals.wordCount ?? 0;
  const lengthCap = LENGTH_CAPS.find(([maxWords]) => words < maxWords);
  if (lengthCap) cap(lengthCap[1], lengthCap[2]);
  if (signals.isNonEnglishAnswer) cap(NON_ENGLISH_CAP, "Answer was not in English");
  if (signals.isVagueOrFluffy) cap(VAGUE_CAP, "Answer relied on buzzwords without substance");

  if (PEOPLE_TYPES.has(questionType) && raw?.starBreakdown) {
    if (isMissing(raw.starBreakdown.action)) cap(STAR_ACTION_MISSING_CAP, "Did not describe what they personally did");
    else if (isMissing(raw.starBreakdown.result)) cap(STAR_RESULT_MISSING_CAP, "Did not state the result or outcome");
  }

  const hasEvidence = (dims.evidenceAndGrounding ?? 0) >= 75 && (dims.depthAndTradeoffs ?? 0) >= 75;
  if (!hasEvidence) cap(NO_EVIDENCE_CAP, "Lacked the concrete evidence and trade-offs a top score needs");

  // Dimensions can't sit far above the headline they produced.
  const ceiling = Math.min(100, score + 15);
  const dim = (key) => Math.min(dims[key] ?? score, ceiling);
  const clarity = dim("communicationSignal");

  return {
    score,
    relevance: clarity,
    technicalAccuracy: dim("technicalAccuracy"),
    clarity,
    confidence: Math.min(clarity, score + 10),
    roleFit: dim("technicalAccuracy"),
    depthAndTradeoffs: dim("depthAndTradeoffs"),
    evidenceAndGrounding: dim("evidenceAndGrounding"),
    strengths: Array.isArray(raw?.strengths) ? raw.strengths : [],
    weaknesses: [...(Array.isArray(raw?.weaknesses) ? raw.weaknesses : []), ...caps.filter((c) => !c.startsWith("Automatic"))],
    missingKeywords: Array.isArray(raw?.missingKeywords) ? raw.missingKeywords : [],
    suggestedAnswer: raw?.suggestedAnswer || "",
    improvementTips: Array.isArray(raw?.improvementTips) ? raw.improvementTips : [],
    feedback: scoringMethod === "estimate"
      ? "Automatic scoring was unavailable for this answer, so it received a conservative estimate based on its length and detail."
      : raw?.feedback || "",
    starBreakdown: raw?.starBreakdown || null,
    scoringMethod,
    scoreCaps: caps,
  };
}

/** Harder questions weigh a little more (cognitive level 1–5 → 0.9–1.3). */
const questionWeight = (q) => Math.max(0.9, Math.min(1.3, 1 + 0.1 * ((q.cognitiveLevel || 2) - 2)));

/**
 * Overall score from the stored per-question evaluations.
 * Counts every answered or skipped question; skipped and unscored answers are 0.
 * A question that was shown but never reached (the interview ended on it) is left out.
 */
export function computeOverallScore(questions = []) {
  let total = 0;
  let weight = 0;
  let answered = 0;
  let skipped = 0;
  let lowest = null;
  for (const q of questions) {
    const hasAnswer = Boolean(q.userAnswer || q.transcribedText);
    if (!hasAnswer && !q.skipped) continue;
    const score = q.skipped ? 0 : toScore(q.evaluation?.score) ?? 0;
    if (q.skipped) skipped++;
    else answered++;
    const w = questionWeight(q);
    total += score * w;
    weight += w;
    lowest = lowest === null ? score : Math.min(lowest, score);
  }
  return {
    overallScore: weight ? Math.round(total / weight) : 0,
    answered,
    skipped,
    counted: answered + skipped,
    lowest: lowest ?? 0,
  };
}

const RECOMMENDATIONS = ["strong-no-hire", "no-hire", "maybe", "hire", "strong-hire"];

export function recommendationFor(score, { lowest = 0, counted = 0 } = {}) {
  if (counted === 0 || score < 40) return "strong-no-hire";
  if (score < 60) return "no-hire";
  if (score < 75) return "maybe";
  if (score >= 88 && lowest >= 70 && counted >= 3) return "strong-hire";
  return "hire";
}

const stricter = (a, b) => (RECOMMENDATIONS.indexOf(a) <= RECOMMENDATIONS.indexOf(b) ? a : b);

export function gradeFor(score) {
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 55) return "C";
  return "D";
}

export function performanceLevelFor(score) {
  if (score >= 85) return "Excellent";
  if (score >= 70) return "Good";
  if (score >= 55) return "Average";
  return "Needs Improvement";
}

function capCompetencies(value, ceiling) {
  if (Array.isArray(value)) return value.map((item) => capCompetencies(item, ceiling));
  if (!value || typeof value !== "object") return value;
  const out = { ...value };
  if ("score" in out) out.score = Math.min(toScore(out.score) ?? 0, ceiling);
  for (const [key, item] of Object.entries(out)) {
    if (item && typeof item === "object" && "score" in item) out[key] = capCompetencies(item, ceiling);
  }
  return out;
}

/**
 * Make the final report follow the strict rules. Mutates nothing; returns a new report.
 *
 * @param {object} report       AI report (or fallback)
 * @param {object} context
 * @param {object[]} context.questions          session.questions
 * @param {object} [context.proctoringSummary]  session.proctoringSummary
 */
export function applyStrictReportScoring(report = {}, { questions = [], proctoringSummary } = {}) {
  const totals = computeOverallScore(questions);
  let overallScore = totals.overallScore;
  const notes = [];

  const verdict = proctoringSummary?.verdict;
  let ceiling = "strong-hire";
  if (verdict === "FLAGGED_SUSPICIOUS") {
    if (overallScore > 40) {
      overallScore = 40;
      notes.push("Score capped at 40 because the integrity check flagged this interview");
    }
    ceiling = "no-hire";
  } else if (verdict === "REVIEW_RECOMMENDED") {
    ceiling = "maybe";
    notes.push("Recommendation limited until the integrity review is complete");
  }
  if (totals.counted && totals.skipped / totals.counted > 0.3) {
    notes.push(`${totals.skipped} of ${totals.counted} questions were skipped and scored 0`);
  }

  const aiRec = report.hiringRecommendation;
  const aiValue = typeof aiRec === "string" ? aiRec.toLowerCase() : aiRec?.recommendation;
  let recommendation = recommendationFor(overallScore, totals);
  if (RECOMMENDATIONS.includes(aiValue)) recommendation = stricter(recommendation, aiValue);
  recommendation = stricter(recommendation, ceiling);

  const competencyCeiling = Math.min(100, overallScore + 15);
  return {
    ...report,
    overallScore,
    grade: gradeFor(overallScore),
    performanceLevel: performanceLevelFor(overallScore),
    radarCompetencies: capCompetencies(report.radarCompetencies || {}, competencyCeiling),
    skillBreakdown: capCompetencies(report.skillBreakdown || {}, competencyCeiling),
    topicBreakdown: capCompetencies(report.topicBreakdown || [], competencyCeiling),
    hiringRecommendation: {
      recommendation,
      confidence: Math.min(100, Math.max(0, toScore(aiRec?.confidence) ?? 60)),
      reasoning: [aiRec?.reasoning, ...notes].filter(Boolean).join(" "),
    },
    scoring: {
      version: SCORING_VERSION,
      answeredCount: totals.answered,
      skippedCount: totals.skipped,
      notes,
    },
  };
}

export default {
  SCORE_CALIBRATION,
  SCORING_VERSION,
  finalizeAnswerEvaluation,
  estimateAnswerScore,
  computeOverallScore,
  recommendationFor,
  applyStrictReportScoring,
  gradeFor,
  performanceLevelFor,
};
