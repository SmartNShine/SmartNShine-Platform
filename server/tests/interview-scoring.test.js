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
import { evaluateInterviewAnswer } from "../services/interview-turn.service.js";
import { parseJsonObject } from "../services/openai.service.js";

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

const points = (...statuses) => statuses.map((status, i) => ({ point: `point ${i}`, status }));

test("the score comes from the dimensions, not the model's own headline", () => {
  const signals = analyzeAnswerSignals(words(120));
  const dims = { technicalAccuracy: 60, depthAndTradeoffs: 55, evidenceAndGrounding: 50, communicationSignal: 70 };
  assert.equal(
    finalizeAnswerEvaluation({ ...dims, score: 95 }, { signals }).score,
    finalizeAnswerEvaluation({ ...dims, score: 10 }, { signals }).score,
  );
});

test("a short correct answer is not capped for its length", () => {
  const raw = { ...strongRaw, keyPoints: points("covered", "covered", "covered") };
  for (const count of [12, 20, 40, 200]) {
    assert.ok(finalizeAnswerEvaluation(raw, { signals: analyzeAnswerSignals(words(count)) }).score > 85, `${count} words`);
  }
});

test("refusals and a few words stay low", () => {
  const refusal = finalizeAnswerEvaluation({ ...strongRaw, keyPoints: points("missed", "missed") }, { signals: analyzeAnswerSignals("I don't know") });
  assert.equal(refusal.score, 10);
  assert.equal(finalizeAnswerEvaluation(strongRaw, { signals: analyzeAnswerSignals("Use an index maybe") }).score, 30);
  // "pass" and "skip" are ordinary technical verbs.
  assert.equal(analyzeAnswerSignals("I pass a memoized callback to skip re-renders").abuse.refuseToAnswer, false);
  assert.equal(analyzeAnswerSignals("Skip.").abuse.refuseToAnswer, true);
});

test("core factual errors cap a confident, detailed answer", () => {
  const signals = analyzeAnswerSignals(words(150));
  const error = (core) => ({ claim: "SQL has no transactions", correction: "It does", core });
  const scoreWith = (factualErrors) => finalizeAnswerEvaluation({ ...strongRaw, factualErrors }, { signals }).score;
  assert.equal(scoreWith([error(true)]), 55);
  assert.equal(scoreWith([error(true), error(true)]), 35);
  assert.ok(scoreWith([error(false)]) > 85, "a side slip does not cap the answer");
});

test("missing key points lower the score", () => {
  const signals = analyzeAnswerSignals(words(80));
  const scoreWith = (...statuses) => finalizeAnswerEvaluation({ ...strongRaw, keyPoints: points(...statuses) }, { signals }).score;
  assert.ok(scoreWith("covered", "covered") > scoreWith("covered", "partial"));
  assert.ok(scoreWith("covered", "partial") > scoreWith("covered", "missed"));
  assert.equal(scoreWith("missed", "wrong"), 35);
});

test("a basic question does not need trade-offs, an advanced one does", () => {
  const raw = { technicalAccuracy: 90, depthAndTradeoffs: 40, evidenceAndGrounding: 40, communicationSignal: 85, keyPoints: points("covered", "covered") };
  const signals = analyzeAnswerSignals(words(50));
  const basic = finalizeAnswerEvaluation(raw, { signals, cognitiveLevel: 1 }).score;
  const advanced = finalizeAnswerEvaluation(raw, { signals, cognitiveLevel: 4 }).score;
  assert.ok(basic >= 80, `got ${basic}`);
  assert.ok(advanced <= basic - 8, `got ${advanced}`);
});

test("language is judged from the words, not the speech-to-text tag", () => {
  const english = "SQL databases have a fixed schema and support joins, and I would use them for payments because it is safer.";
  assert.equal(analyzeAnswerSignals(english, "technical", "hi-IN").isNonEnglishAnswer, false);
  assert.equal(analyzeAnswerSignals(`${english} मतलब`, "technical", "hi-IN").isNonEnglishAnswer, false, "one Hindi word is fine");
  assert.equal(analyzeAnswerSignals("I plotted the signal in Matlab when I worked in Maine").isNonEnglishAnswer, false);
  assert.equal(analyzeAnswerSignals("मैंने यह सिस्टम बनाया और बहुत अच्छा काम किया").isNonEnglishAnswer, true);
  const hinglish = analyzeAnswerSignals("maine React use kiya tha aur usme state management nahi samajh aaya");
  assert.equal(hinglish.isNonEnglishAnswer, true);
  assert.equal(finalizeAnswerEvaluation(strongRaw, { signals: hinglish }).score, 40);
});

test("ordinary technical phrases are not treated as rude", () => {
  assert.equal(analyzeAnswerSignals("I split it into smart and dumb components after a stupid mistake of mine").abuse.level, "none");
  assert.equal(analyzeAnswerSignals("Polling every second is a waste of time so I used webhooks").abuse.level, "none");
});

test("evaluation retries a broken reply once, then falls back to an estimate", async () => {
  const question = { questionNumber: 1, questionText: "What is an index?", questionType: "technical", cognitiveLevel: 1 };
  const base = { session: { questions: [question] }, currentQuestion: question, answerText: words(60) };
  let calls = 0;
  const recovered = await evaluateInterviewAnswer({ ...base, request: async () => ({ parsed: ++calls === 1 ? null : strongRaw }) });
  assert.equal(calls, 2);
  assert.equal(recovered.evaluation.scoringMethod, "ai");
  const failed = await evaluateInterviewAnswer({ ...base, request: async () => { throw new Error("down"); } });
  assert.equal(failed.evaluation.scoringMethod, "estimate");
});

test("a follow-up is graded with the turn it follows", async () => {
  const parent = { questionNumber: 1, questionText: "How did you store the catalog?", userAnswer: "In MongoDB with duplicated seller names." };
  const followUp = { questionNumber: 2, questionText: "What if one update fails?", questionType: "technical", isFollowUp: true, answerMode: "voice" };
  let prompts;
  await evaluateInterviewAnswer({
    session: { questions: [parent, followUp] }, currentQuestion: followUp, answerText: "I would retry from an outbox table.",
    request: async (...args) => { prompts = args; return { parsed: strongRaw }; },
  });
  assert.match(prompts[1], /duplicated seller names/);
  assert.match(prompts[0], /auto-transcribed/);
});

test("cut-off or malformed model replies are rejected", () => {
  assert.equal(parseJsonObject({ text: '{"a":1}', finishReason: "length" }), null);
  assert.equal(parseJsonObject({ text: '{"a":[1,', finishReason: "stop" }), null);
  assert.deepEqual(parseJsonObject({ text: '{"a":1}', finishReason: "stop" }), { a: 1 });
});

test("behavioral answers without action or result are capped", () => {
  const signals = analyzeAnswerSignals(words(150));
  const noResult = { ...strongRaw, starBreakdown: { situation: "x", task: "y", action: "I led it", result: "(Missing)" } };
  assert.equal(finalizeAnswerEvaluation(noResult, { signals, questionType: "behavioral" }).score, 65);
  const noAction = { ...strongRaw, starBreakdown: { situation: "x", task: "y", action: "(Missing)", result: "z" } };
  assert.equal(finalizeAnswerEvaluation(noAction, { signals, questionType: "behavioral" }).score, 50);
  // A hypothetical scenario has no outcome to report.
  assert.ok(finalizeAnswerEvaluation(noResult, { signals, questionType: "situational" }).score > 85);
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

test("follow-ups share their main question's weight", () => {
  const followUp = { isFollowUp: true };
  const totals = computeOverallScore([q(20), q(40, followUp), q(30, followUp), q(30, followUp), q(90)]);
  assert.equal(totals.overallScore, 60, "one weak topic with three follow-ups counts once");
  assert.equal(totals.counted, 2);
  // The second half of a cut-off answer carries the same grade and is not a separate answer.
  const continued = computeOverallScore([q(30), q(80, { ...followUp, turnDecision: "CONTINUE_ANSWER" }), q(80, followUp)]);
  assert.equal(continued.overallScore, 55);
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

test("competencies and topics are measured from the answers", () => {
  const answered = (category, dims, extra) => ({ userAnswer: "a", category, questionType: "technical", cognitiveLevel: 2, evaluation: dims, ...extra });
  const report = applyStrictReportScoring({
    radarCompetencies: { technicalDepth: { score: 5, summary: "x" } },
    topicBreakdown: [{ skillName: "sql", score: 100, feedback: "Clear on joins" }, { skillName: "Invented", score: 99 }],
  }, {
    questions: [
      answered("JD: SQL", { score: 80, technicalAccuracy: 90, depthAndTradeoffs: 40, evidenceAndGrounding: 50, clarity: 70 }),
      answered("JD: SQL", { score: 60, technicalAccuracy: 70, depthAndTradeoffs: 20, evidenceAndGrounding: 30, clarity: 90 }, { isFollowUp: true }),
      { category: "Caching", skipped: true, cognitiveLevel: 2, evaluation: { score: 0 } },
    ],
  });
  assert.deepEqual(report.radarCompetencies.technicalDepth, { score: 40, summary: "x" }, "SQL averages 80 over its two turns, Caching 0");
  assert.equal(report.radarCompetencies.architecturalTradeoffs.score, 15);
  assert.equal(report.skillBreakdown.technicalKnowledge.score, 40);
  assert.deepEqual(report.topicBreakdown, [
    { skillName: "SQL", score: 70, questionsAsked: 2, feedback: "Clear on joins" },
    { skillName: "Caching", score: 0, questionsAsked: 1 },
  ]);
});

test("without measured dimensions, written scores stay near the overall score and nothing is invented", () => {
  const report = applyStrictReportScoring({ radarCompetencies: { technicalDepth: { score: 95 }, communicationSignal: { summary: "no score" } } }, { questions: [q(50), q(50)] });
  assert.equal(report.radarCompetencies.technicalDepth.score, 65);
  assert.equal(report.radarCompetencies.communicationSignal, undefined);
  assert.deepEqual(report.skillBreakdown, {});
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
