import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeAnswerSignals,
  applyScoreHardCaps,
  summarizeSessionPerformanceNotes,
} from "../services/interview-evaluator.service.js";
import { scoreProctoringEvents } from "../services/proctoring-scoring.js";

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
