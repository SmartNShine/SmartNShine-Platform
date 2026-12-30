import { getCareerEvaluationWeights } from "./career-context.service.js";
/**
 * Interview scoring.
 *
 * The AI judges the answer (key points covered, factual errors, dimensions); this
 * module turns that into the score, so the same judgement always gives the same number:
 *   - per answer: weighted dimensions for that kind of question. Correctness and
 *     coverage of the key points count most; length is never scored.
 *   - caps: core factual errors, nothing relevant said, missing STAR parts, not in English
 *   - overall: weighted mean of every answered AND skipped main question (skips count 0);
 *     a question's score is the mean of its answer and its follow-ups,
 *     never the model's own overall number
 *   - competencies: averages of the per-question dimensions, not a separate guess
 *   - integrity: the session verdict is independent of answer scores
 *   - recommendation: fixed thresholds; the model can only make it stricter
 */

import { TURN_DECISIONS } from "./interview-difficulty.service.js";

export const SCORING_VERSION = "evidence-v3";

/** Shared calibration text for every prompt that produces a score. */
export const SCORE_CALIBRATION = `SCORING CALIBRATION:
- 90-100 Exceptional: covers everything AND adds precise detail or insight beyond what the question needed at this level. Uncommon.
- 75-89 Strong: correct and covers the main points. Most fully correct answers, short or long, belong here.
- 60-74 Adequate: mostly correct, but a main point is missing or stays generic.
- 40-59 Weak: partly correct, vague, or important parts of the question unanswered.
- 20-39 Poor: mostly incorrect, off-topic, or buzzwords without substance.
- 0-19 No real answer: "I don't know", a refusal, or unrelated talk.
RULES:
- Correctness comes first. A short answer that is correct and covers the point is a STRONG answer; a long or confident answer that is wrong is a POOR one.
- Never reward or penalize length, confidence, politeness or accent.
- Never give credit for what the candidate might know but did not say.
- Judge against the stated experience level and what THIS question asked. Do not expect senior trade-offs, scale or metrics from a fresher, or from a basic question that did not ask for them.`;

// Share of each dimension in the answer score. "completeness" comes from the key points.
const ANSWER_WEIGHTS = {
  // Fundamentals and implementation: is it right, and is it all there?
  basic: { technicalAccuracy: 0.45, completeness: 0.25, depthAndTradeoffs: 0.1, evidenceAndGrounding: 0.05, communicationSignal: 0.15 },
  // Trade-offs, design, failure modes: the reasoning is part of the question.
  advanced: { technicalAccuracy: 0.3, completeness: 0.2, depthAndTradeoffs: 0.25, evidenceAndGrounding: 0.1, communicationSignal: 0.15 },
  // Behavioral, situational and resume questions: the story and personal ownership.
  story: { technicalAccuracy: 0.25, completeness: 0.15, depthAndTradeoffs: 0.25, evidenceAndGrounding: 0.2, communicationSignal: 0.15 },
};

const FEW_WORDS = 8;
const FEW_WORDS_CAP = 30;
const REFUSAL_CAP = 10;
const CORE_ERROR_CAP = 55;
const MANY_CORE_ERRORS_CAP = 35;
const NOTHING_COVERED_CAP = 35;
const NON_ENGLISH_CAP = 40;
const VAGUE_CAP = 50;
const STAR_ACTION_MISSING_CAP = 50;
const STAR_RESULT_MISSING_CAP = 65;
const MAX_ESTIMATE = 45;
const KEY_POINT_CREDIT = { covered: 1, partial: 0.5, missed: 0, wrong: 0 };

const PEOPLE_TYPES = new Set(["behavioral", "situational"]);

/** 0–100 integer, or null when the value is not a number. */
export function toScore(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.max(0, Math.min(100, Math.round(number)));
}

const isMissing = (text) => !text || /\bmissing\b|\bnot (?:mentioned|provided|stated)\b|^\s*none\s*$/i.test(String(text));

function weightedDimensions(dims, weights) {
  let total = 0;
  let weight = 0;
  for (const [key, w] of Object.entries(weights)) {
    if (dims[key] === null) continue;
    total += dims[key] * w;
    weight += w;
  }
  return weight ? Math.round(total / weight) : null;
}

function weightsFor(questionType, cognitiveLevel) {
  if (PEOPLE_TYPES.has(questionType) || questionType === "resume-based") return ANSWER_WEIGHTS.story;
  return (Number(cognitiveLevel) || 2) >= 3 ? ANSWER_WEIGHTS.advanced : ANSWER_WEIGHTS.basic;
}

const cleanText = (value, max = 300) => (typeof value === "string" ? value.trim().slice(0, max) : "");

function normalizeKeyPoints(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => ({ point: cleanText(item?.point), status: String(item?.status || "").toLowerCase() }))
    .filter((item) => item.point && item.status in KEY_POINT_CREDIT)
    .slice(0, 6);
}

function normalizeFactualErrors(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => ({ claim: cleanText(item?.claim), correction: cleanText(item?.correction), core: item?.core === true }))
    .filter((item) => item.claim)
    .slice(0, 5);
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
 * Turn a raw AI evaluation into the stored evaluation.
 *
 * @param {object|null} raw   the model's evaluation object (null when the call failed)
 * @param {object} context
 * @param {object} context.signals       analyzeAnswerSignals() output
 * @param {string} [context.questionType]
 * @param {number} [context.cognitiveLevel]
 */
export function finalizeAnswerEvaluation(raw, { signals = {}, questionType = "technical", cognitiveLevel = 2, role = "", careerContext = {} } = {}) {
  const keyPoints = normalizeKeyPoints(raw?.keyPoints);
  const factualErrors = normalizeFactualErrors(raw?.factualErrors);
  const completeness = keyPoints.length
    ? Math.round((keyPoints.reduce((sum, item) => sum + KEY_POINT_CREDIT[item.status], 0) / keyPoints.length) * 100)
    : null;
  const dims = {
    technicalAccuracy: toScore(raw?.technicalAccuracy),
    completeness,
    depthAndTradeoffs: toScore(raw?.depthAndTradeoffs),
    evidenceAndGrounding: toScore(raw?.evidenceAndGrounding),
    communicationSignal: toScore(raw?.communicationSignal ?? raw?.clarity),
  };
  const caps = [];

  let scoringMethod = "ai";
  let score = weightedDimensions(dims, role ? getCareerEvaluationWeights({ ...careerContext, role, questionType, cognitiveLevel }) : weightsFor(questionType, cognitiveLevel)) ?? toScore(raw?.score);
  if (score === null) {
    scoringMethod = "estimate";
    score = estimateAnswerScore(signals);
    caps.push("Automatic scoring was unavailable; this is a conservative estimate");
  }

  const cap = (limit, reason) => {
    if (score > limit) {
      score = limit;
      caps.push(reason);
    }
  };

  const saidNothingRelevant = !completeness;
  if (signals.abuse?.refuseToAnswer && saidNothingRelevant) cap(REFUSAL_CAP, "Did not attempt an answer");
  if ((signals.wordCount ?? 0) < FEW_WORDS) cap(FEW_WORDS_CAP, "Answer was only a few words");
  if (completeness === 0) cap(NOTHING_COVERED_CAP, "Did not cover any of the main points of the question");
  const coreErrors = factualErrors.filter((item) => item.core).length;
  if (coreErrors >= 2) cap(MANY_CORE_ERRORS_CAP, "Several core statements were incorrect");
  else if (coreErrors === 1) cap(CORE_ERROR_CAP, "A core statement was incorrect");
  if (raw?.hasVagueClaim === true && (completeness ?? 0) < 50) cap(VAGUE_CAP, "Answer relied on general statements without substance");
  if (signals.isNonEnglishAnswer) cap(NON_ENGLISH_CAP, "Answer was not in English");

  if (PEOPLE_TYPES.has(questionType) && raw?.starBreakdown) {
    if (isMissing(raw.starBreakdown.action)) cap(STAR_ACTION_MISSING_CAP, "Did not describe what they personally did");
    // A hypothetical scenario has no result to report.
    else if (questionType === "behavioral" && isMissing(raw.starBreakdown.result)) cap(STAR_RESULT_MISSING_CAP, "Did not state the result or outcome");
  }

  const dim = (key) => dims[key] ?? score;
  const clarity = dim("communicationSignal");

  return {
    score,
    relevance: toScore(raw?.relevance) ?? completeness ?? score,
    technicalAccuracy: dim("technicalAccuracy"),
    clarity,
    // Kept for older admin views; candidates see the measured dimensions instead.
    confidence: Math.min(clarity, score + 10),
    roleFit: score,
    depthAndTradeoffs: dim("depthAndTradeoffs"),
    evidenceAndGrounding: dim("evidenceAndGrounding"),
    keyPoints,
    factualErrors,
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

const wasCounted = (q) => q.skipped || Boolean(q.userAnswer || q.transcribedText);

/**
 * Turns grouped by main question, so a question with three follow-ups weighs the same
 * as one with none. Left out: questions never reached, and the second half of an answer
 * finished over two turns (both halves carry the same grade).
 */
function questionThreads(questions) {
  const threads = [];
  let previous = null;
  for (const q of questions) {
    const finishesPrevious = q.isFollowUp && previous?.turnDecision === TURN_DECISIONS.CONTINUE_ANSWER;
    previous = q;
    if (!wasCounted(q) || finishesPrevious) continue;
    if (q.isFollowUp && threads.length) threads.at(-1).push(q);
    else threads.push([q]);
  }
  return threads;
}

/**
 * Overall score from the stored per-question evaluations.
 * Counts every answered or skipped main question; skipped and unscored answers are 0.
 */
export function computeOverallScore(questions = []) {
  let total = 0;
  let weight = 0;
  let answered = 0;
  let skipped = 0;
  let lowest = null;
  for (const thread of questionThreads(questions)) {
    const [main] = thread;
    const score = thread.reduce((sum, q) => sum + (q.skipped ? 0 : toScore(q.evaluation?.score) ?? 0), 0) / thread.length;
    if (main.skipped) skipped++;
    else answered++;
    const w = questionWeight(main);
    total += score * w;
    weight += w;
    lowest = lowest === null ? score : Math.min(lowest, score);
  }
  return {
    overallScore: weight ? Math.round(total / weight) : 0,
    answered,
    skipped,
    counted: answered + skipped,
    lowest: Math.round(lowest ?? 0),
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

/** Weighted average of one evaluation field; skipped questions count 0, like the overall score. */
function averageDimension(questions, read) {
  let total = 0;
  let weight = 0;
  for (const thread of questionThreads(questions)) {
    const values = thread.map((q) => (q.skipped ? 0 : toScore(read(q.evaluation || {})))).filter((value) => value !== null);
    if (!values.length) continue;
    const w = questionWeight(thread[0]);
    total += (values.reduce((sum, value) => sum + value, 0) / values.length) * w;
    weight += w;
  }
  return weight ? Math.round(total / weight) : null;
}

/**
 * Report competencies measured from the stored answers.
 * A field is null when no question has that dimension (older sessions).
 */
export function computeCompetencies(questions = []) {
  // Only trust averages when at least one answer was scored on dimensions.
  const hasDimensions = questions.some((q) => !q.skipped && toScore(q.evaluation?.depthAndTradeoffs) !== null);
  if (!hasDimensions) return { radarCompetencies: {}, skillBreakdown: {} };
  const technical = averageDimension(questions, (e) => e.technicalAccuracy);
  const depth = averageDimension(questions, (e) => e.depthAndTradeoffs);
  const evidence = averageDimension(questions, (e) => e.evidenceAndGrounding);
  const communication = averageDimension(questions, (e) => e.communicationSignal ?? e.clarity);
  const people = questions.filter((q) => PEOPLE_TYPES.has(q.questionType));
  const structure = averageDimension(people, (e) => e.depthAndTradeoffs) ?? Math.round((technical + depth) / 2);
  return {
    radarCompetencies: {
      technicalDepth: technical,
      architecturalTradeoffs: depth,
      evidenceAndGrounding: evidence,
      starProblemSolving: structure,
      communicationSignal: communication,
    },
    skillBreakdown: { communication, technicalKnowledge: technical, problemSolving: structure },
  };
}

const topicLabel = (category) => String(category || "General").replace(/^(JD|Resume|Target Skill):\s*/i, "").replace(/\s*\(\d+\)$/, "");

/** One row per topic asked, scored from its own questions. */
export function computeTopicScores(questions = []) {
  const groups = new Map();
  for (const q of questions) {
    if (!wasCounted(q)) continue;
    const name = topicLabel(q.category);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(q);
  }
  return [...groups].map(([skillName, items]) => ({
    skillName,
    score: computeOverallScore(items).overallScore,
    questionsAsked: items.length,
  }));
}

/** AI-written text with code-measured scores; AI-only scores stay near the overall score. */
function mergeCompetencies(written = {}, measured = {}, ceiling = 100) {
  const out = {};
  for (const key of new Set([...Object.keys(written || {}), ...Object.keys(measured)])) {
    const item = written?.[key] && typeof written[key] === "object" ? written[key] : {};
    const own = toScore(item.score);
    const score = measured[key] ?? (own === null ? null : Math.min(own, ceiling));
    if (score !== null) out[key] = { ...item, score };
  }
  return out;
}

/**
 * Put the measured scores into the written report. Mutates nothing; returns a new report.
 *
 * @param {object} report       AI report (or fallback)
 * @param {object} context
 * @param {object[]} context.questions          session.questions
 * @param {object} [context.proctoringSummary]  session.proctoringSummary
 */
export function applyStrictReportScoring(report = {}, { questions = [], proctoringSummary } = {}) {
  const totals = computeOverallScore(questions);
  const overallScore = totals.overallScore;
  const notes = [];

  const verdict = proctoringSummary?.verdict;
  const integrityReviewRequired = verdict === "FLAGGED_SUSPICIOUS" || verdict === "REVIEW_RECOMMENDED";
  if (totals.counted && totals.skipped / totals.counted > 0.3) {
    notes.push(`${totals.skipped} of ${totals.counted} questions were skipped and scored 0`);
  }

  const aiRec = report.hiringRecommendation;
  const aiValue = typeof aiRec === "string" ? aiRec.toLowerCase() : aiRec?.recommendation;
  let recommendation = recommendationFor(overallScore, totals);
  if (RECOMMENDATIONS.includes(aiValue)) recommendation = stricter(recommendation, aiValue);

  const aiOnlyCeiling = Math.min(100, overallScore + 15);
  const measured = computeCompetencies(questions);
  const writtenTopics = Array.isArray(report.topicBreakdown) ? report.topicBreakdown : [];
  const topicBreakdown = computeTopicScores(questions).map((topic) => {
    const feedback = writtenTopics.find((item) => topicLabel(item?.skillName).toLowerCase() === topic.skillName.toLowerCase())?.feedback;
    return feedback ? { ...topic, feedback } : topic;
  });
  return {
    ...report,
    overallScore,
    grade: gradeFor(overallScore),
    performanceLevel: performanceLevelFor(overallScore),
    radarCompetencies: mergeCompetencies(report.radarCompetencies, measured.radarCompetencies, aiOnlyCeiling),
    skillBreakdown: mergeCompetencies(report.skillBreakdown, measured.skillBreakdown, aiOnlyCeiling),
    topicBreakdown,
    hiringRecommendation: {
      recommendation,
      confidence: Math.min(100, Math.max(0, toScore(aiRec?.confidence) ?? 60)),
      reasoning: [aiRec?.reasoning, ...notes].filter(Boolean).join(" "),
    },
    scoring: {
      version: SCORING_VERSION,
      integrityReviewRequired,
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
  computeCompetencies,
  computeTopicScores,
  recommendationFor,
  applyStrictReportScoring,
  gradeFor,
  performanceLevelFor,
};
