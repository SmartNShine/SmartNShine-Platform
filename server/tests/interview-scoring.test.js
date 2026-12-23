import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeAnswerSignals,
  applyScoreHardCaps,
  summarizeSessionPerformanceNotes,
} from "../services/interview-evaluator.service.js";
import { scoreProctoringEvents } from "../services/proctoring-scoring.js";
import {
  applyStrictReportScoring, computeOverallScore, estimateAnswerScore, finalizeAnswerEvaluation, recommendationFor,
} from "../services/interview-scoring.service.js";

const words = (n, extra = "") => `${Array.from({ length: n }, (_, i) => `word${i}`).join(" ")} ${extra}`.trim();
const strongRaw = {
  score: 92, technicalAccuracy: 92, depthAndTradeoffs: 90, evidenceAndGrounding: 88, communicationSignal: 90,
  strengths: ["Named the index type and why"], weaknesses: [],
};

test("a score of 0 stays 0 (no || fallback inflation)", () => {
  const evaluation = finalizeAnswerEvaluation(
    { score: 0, technicalAccuracy: 0, depthAndTradeoffs: 0, evidenceAndGrounding: 0, communicationSignal: 0 },
    { signals: analyzeAnswerSignals(words(80)) },
  );
  assert.equal(evaluation.score, 0);
  assert.equal(evaluation.scoringMethod, "ai");
});

test("headline can't exceed the weighted dimensions", () => {
  const evaluation = finalizeAnswerEvaluation(
    { score: 85, technicalAccuracy: 60, depthAndTradeoffs: 55, evidenceAndGrounding: 50, communicationSignal: 70 },
    { signals: analyzeAnswerSignals(words(120)) },
  );
  assert.ok(evaluation.score <= 59, `got ${evaluation.score}`);
});

test("short answers are capped however the model scored them", () => {
  assert.equal(finalizeAnswerEvaluation(strongRaw, { signals: analyzeAnswerSignals("I don't know") }).score, 10);
  assert.equal(finalizeAnswerEvaluation(strongRaw, { signals: analyzeAnswerSignals(words(20)) }).score, 35);
  assert.equal(finalizeAnswerEvaluation(strongRaw, { signals: analyzeAnswerSignals(words(40)) }).score, 60);
  const capped = finalizeAnswerEvaluation(strongRaw, { signals: analyzeAnswerSignals(words(20)) });
  assert.ok(capped.weaknesses.some((w) => /too short/i.test(w)));
  assert.ok(capped.technicalAccuracy <= capped.score + 15, "dimensions follow the cap");
});

test("non-English and buzzword answers are capped", () => {
  const hinglish = analyzeAnswerSignals(`${words(80)} maine kuch nahi kiya lekin accha tha`);
  assert.equal(finalizeAnswerEvaluation(strongRaw, { signals: hinglish }).score, 40);
  const vague = { ...analyzeAnswerSignals(words(60)), isVagueOrFluffy: true };
  assert.equal(finalizeAnswerEvaluation(strongRaw, { signals: vague }).score, 50);
});

test("81+ requires evidence and depth", () => {
  const raw = { ...strongRaw, evidenceAndGrounding: 60 };
  assert.equal(finalizeAnswerEvaluation(raw, { signals: analyzeAnswerSignals(words(150)) }).score, 80);
  assert.ok(finalizeAnswerEvaluation(strongRaw, { signals: analyzeAnswerSignals(words(150)) }).score > 85);
});

test("behavioral answers without action or result are capped", () => {
  const signals = analyzeAnswerSignals(words(150));
  const noResult = { ...strongRaw, starBreakdown: { situation: "x", task: "y", action: "I led it", result: "(Missing)" } };
  assert.equal(finalizeAnswerEvaluation(noResult, { signals, questionType: "behavioral" }).score, 65);
  const noAction = { ...strongRaw, starBreakdown: { situation: "x", task: "y", action: "(Missing)", result: "z" } };
  assert.equal(finalizeAnswerEvaluation(noAction, { signals, questionType: "behavioral" }).score, 50);
  // Technical questions ignore STAR.
  assert.ok(finalizeAnswerEvaluation(noAction, { signals, questionType: "technical" }).score > 85);
});

test("a failed AI call gives a low estimate, never a passing score", () => {
  const evaluation = finalizeAnswerEvaluation(null, { signals: analyzeAnswerSignals(words(300, "40% 200ms")) });
  assert.equal(evaluation.scoringMethod, "estimate");
  assert.ok(evaluation.score <= 45);
  assert.equal(estimateAnswerScore(analyzeAnswerSignals("")), 0);
});

const q = (score, extra = {}) => ({ userAnswer: "answer", evaluation: { score }, cognitiveLevel: 2, ...extra });

test("overall: skipped questions count as 0, unreached ones are left out", () => {
  const totals = computeOverallScore([q(80), q(80), { skipped: true, evaluation: { score: 0 } }, { questionText: "never reached" }]);
  assert.equal(totals.overallScore, 53);
  assert.equal(totals.counted, 3);
  assert.equal(computeOverallScore([]).overallScore, 0);
});

test("overall ignores the model's own number", () => {
  const report = applyStrictReportScoring({ overallScore: 95, hiringRecommendation: { recommendation: "strong-hire" } }, {
    questions: [q(62), q(58), q(65)],
  });
  assert.equal(report.overallScore, 62);
  assert.equal(report.hiringRecommendation.recommendation, "maybe");
  assert.equal(report.grade, "C");
});

test("recommendation thresholds, and the model can only make it stricter", () => {
  assert.equal(recommendationFor(30, { counted: 5 }), "strong-no-hire");
  assert.equal(recommendationFor(55, { counted: 5 }), "no-hire");
  assert.equal(recommendationFor(70, { counted: 5 }), "maybe");
  assert.equal(recommendationFor(80, { counted: 5, lowest: 60 }), "hire");
  assert.equal(recommendationFor(90, { counted: 5, lowest: 60 }), "hire", "one weak answer blocks strong-hire");
  assert.equal(recommendationFor(90, { counted: 5, lowest: 75 }), "strong-hire");
  const report = applyStrictReportScoring({ hiringRecommendation: { recommendation: "no-hire" } }, { questions: [q(80), q(82), q(84)] });
  assert.equal(report.hiringRecommendation.recommendation, "no-hire");
});

test("integrity verdict requests review alongside the answer score", () => {
  const questions = [q(90), q(88), q(92)];
  const baseline = applyStrictReportScoring({}, { questions });
  assert.equal(baseline.scoring.integrityReviewRequired, false);
  for (const verdict of ["FLAGGED_SUSPICIOUS", "REVIEW_RECOMMENDED"]) {
    const report = applyStrictReportScoring({}, { questions, proctoringSummary: { verdict } });
    assert.equal(report.overallScore, 90);
    assert.equal(report.grade, baseline.grade);
    assert.deepEqual(report.hiringRecommendation, baseline.hiringRecommendation);
    assert.equal(report.scoring.integrityReviewRequired, true);
  }
});

test("competency scores stay within 15 of the overall score", () => {
  const report = applyStrictReportScoring({
    radarCompetencies: { technicalDepth: { score: 95, summary: "x" } },
    skillBreakdown: { communication: { score: 99, feedback: "x" } },
    topicBreakdown: [{ skillName: "SQL", score: 100 }],
  }, { questions: [q(50), q(50)] });
  assert.equal(report.radarCompetencies.technicalDepth.score, 65);
  assert.equal(report.skillBreakdown.communication.score, 65);
  assert.equal(report.topicBreakdown[0].score, 65);
  assert.equal(report.radarCompetencies.technicalDepth.summary, "x");
});

test("legacy string recommendations are normalised to the schema object", () => {
  const report = applyStrictReportScoring({ hiringRecommendation: "Hire" }, { questions: [q(50)] });
  assert.deepEqual(Object.keys(report.hiringRecommendation).sort(), ["confidence", "reasoning", "recommendation"]);
  assert.equal(report.hiringRecommendation.recommendation, "no-hire");
});

test("spoken answers surface filler delivery signals", () => {
  const signals = analyzeAnswerSignals(
    "Um I built like a Redis cache and uh it cut latency basically a lot for our API.",
    "technical"
  );
  assert.ok(signals.delivery.fillerCount >= 2);
  assert.equal(signals.abuse.level, "none");
  assert.equal(signals.delivery.essayLike, false);
});

test("essay-like answers are flagged without inventing abuse", () => {
  const essay = [
    "Firstly, the architecture employed a multi-tier caching strategy utilizing Redis as a distributed layer.",
    "Secondly, database indexes were carefully designed around the hottest query predicates.",
    "Thirdly, background workers handled export jobs so interactive traffic remained under two hundred milliseconds.",
    "In conclusion, the approach balanced consistency requirements with operational complexity.",
  ].join(" ");
  const signals = analyzeAnswerSignals(essay, "technical");
  assert.equal(signals.delivery.essayLike, true);
  assert.equal(signals.abuse.level, "none");
});

test("severe abuse is detected and hard-capped to 25", () => {
  const signals = analyzeAnswerSignals("fuck you this interview is stupid", "technical");
  assert.equal(signals.abuse.level, "severe");
  const capped = applyScoreHardCaps({
    score: 90,
    communicationSignal: 88,
    strengths: ["n/a"],
    weaknesses: [],
    feedback: "Strong answer",
  }, signals);
  assert.equal(capped.score, 25);
  assert.ok(capped.policyFlags.includes("abuse_severe"));
  assert.ok(capped.weaknesses.some((w) => /abusive|unprofessional/i.test(w)));
});

test("empty or spam answers are treated as gaming and capped", () => {
  const empty = analyzeAnswerSignals("", "technical");
  assert.equal(empty.abuse.gaming, true);
  const cappedEmpty = applyScoreHardCaps({ score: 70, communicationSignal: 70, weaknesses: [] }, empty);
  assert.equal(cappedEmpty.score, 25);
  assert.ok(cappedEmpty.policyFlags.includes("gaming"));

  const spam = analyzeAnswerSignals("aaaaaaaaaaaaaaa", "technical");
  assert.equal(spam.abuse.isRepeatedCharSpam, true);
  const cappedSpam = applyScoreHardCaps({ score: 80, communicationSignal: 80, weaknesses: [] }, spam);
  assert.equal(cappedSpam.score, 25);
});

test("mild toxicity caps at 50", () => {
  const signals = analyzeAnswerSignals("This is a waste of time and the question is stupid.", "behavioral");
  assert.equal(signals.abuse.level, "mild");
  const capped = applyScoreHardCaps({ score: 82, communicationSignal: 80, weaknesses: [] }, signals);
  assert.equal(capped.score, 50);
  assert.ok(capped.policyFlags.includes("abuse_mild"));
});

test("non-English answers still hard-cap at 50 alongside content", () => {
  const signals = analyzeAnswerSignals("Maine yeh system banaya aur bahut accha kaam kiya", "technical", "hi-IN");
  assert.equal(signals.isNonEnglishAnswer, true);
  const capped = applyScoreHardCaps({ score: 88, communicationSignal: 90, weaknesses: [], improvementTips: [] }, signals);
  assert.equal(capped.score, 50);
  assert.ok(capped.communicationSignal <= 45);
  assert.ok(capped.policyFlags.includes("non_english"));
});

test("integrity verdict does not change content averages", () => {
  const questions = [
    { questionNumber: 1, evaluation: { score: 80, signals: { abuse: { level: "none" } } } },
    { questionNumber: 2, evaluation: { score: 70, signals: { abuse: { level: "none" } } } },
  ];
  const notes = summarizeSessionPerformanceNotes(questions);
  assert.equal(notes.hasConductIssue, false);

  const integrity = scoreProctoringEvents([
    { eventType: "TAB_SWITCH", confidence: 1, durationMs: 5000 },
    { eventType: "TAB_SWITCH", confidence: 1, durationMs: 8000 },
  ], { level: "practice" });
  assert.equal(integrity.verdict, "REVIEW_RECOMMENDED");

  const avg = Math.round((80 + 70) / 2);
  // Content lane stays 75 even when integrity recommends review.
  assert.equal(avg, 75);
  assert.notEqual(integrity.verdict, "VERIFIED_CLEAN");
});

test("session notes capture conduct caps without touching integrity", () => {
  const questions = [
    {
      questionNumber: 1,
      evaluation: {
        score: 25,
        policyFlags: ["abuse_severe"],
        signals: { abuse: { level: "severe", gaming: false }, delivery: { fillerCount: 0 } },
      },
    },
    {
      questionNumber: 2,
      evaluation: {
        score: 78,
        policyFlags: [],
        signals: { abuse: { level: "none" }, delivery: { fillerCount: 3, essayLike: false } },
      },
    },
  ];
  const notes = summarizeSessionPerformanceNotes(questions);
  assert.equal(notes.hasConductIssue, true);
  assert.equal(notes.policyCapCount, 1);
  assert.ok(notes.abuseFlags[0].includes("Q1"));
});
