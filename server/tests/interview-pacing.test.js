import assert from "node:assert/strict";
import test from "node:test";
import { estimateQuestionCount } from "../services/interview-difficulty.service.js";
import { isInterviewFinished, nextTurnOptions, questionProgress } from "../services/interview-pacing.service.js";

const START = Date.parse("2026-01-01T10:00:00Z");
const topics = (count) => Array.from({ length: count }, (_, index) => ({ category: `Topic ${index + 1}` }));

/** Turns as [kind, seconds]: "main" or "follow". The last one is the answer being submitted now. */
function sessionAfter(turns, extra = {}) {
  let clock = START + 60_000; // greeting and introduction
  const questions = turns.map(([kind, seconds], index) => {
    const startedAt = new Date(clock);
    clock += seconds * 1000;
    const isLast = index === turns.length - 1;
    return {
      questionNumber: index + 1, isFollowUp: kind === "follow", startedAt,
      ...(isLast ? {} : { userAnswer: "answer", answeredAt: new Date(clock) }),
    };
  });
  return {
    now: clock,
    session: { mode: "live", startedAt: new Date(START), durationMinutes: 10, totalQuestions: 3, syllabus: topics(8), questions, ...extra },
  };
}
const optionsAfter = (turns, { skipped, ...extra } = {}) => {
  const { session, now } = sessionAfter(turns, extra);
  const { next, followUp } = nextTurnOptions(session, { now, skipped });
  return { next, followUp };
};

test("follow-ups don't use up main questions", () => {
  const turns = [["main", 65], ["follow", 50], ["follow", 25]];
  assert.deepEqual(optionsAfter(turns), { next: true, followUp: true });
  const { session } = sessionAfter(turns);
  assert.deepEqual(questionProgress(session), { answered: 1, done: 1, total: 3 });
  assert.equal(isInterviewFinished(session), false);
});

test("at most three follow-ups per main question", () => {
  assert.equal(optionsAfter([["main", 40], ["follow", 30], ["follow", 30], ["follow", 30]]).followUp, false);
  assert.equal(optionsAfter([["main", 40], ["follow", 30], ["follow", 30], ["follow", 30], ["main", 40]]).followUp, true);
});

test("follow-ups stop when the remaining main questions need the time", () => {
  assert.deepEqual(optionsAfter([["main", 150], ["follow", 120]]), { next: true, followUp: false });
});

test("time left after the last planned question opens another topic", () => {
  const quick = [["main", 40], ["main", 40], ["main", 40]];
  assert.deepEqual(optionsAfter(quick), { next: true, followUp: true });
  assert.equal(optionsAfter(quick, { skipped: true }).next, false, "skipping doesn't bring more questions");
  assert.equal(optionsAfter(quick, { syllabus: topics(3) }).next, false, "no topic left");
  assert.equal(optionsAfter([["main", 170], ["main", 170], ["main", 170]]).next, false, "no time left");
});

test("a 10-minute interview reaches all planned topics and uses its time, at any pace", () => {
  for (const seconds of [30, 60, 90, 120]) {
    const turns = [["main", seconds]];
    let options = optionsAfter(turns);
    // The most talkative interviewer: follows up whenever it may.
    while (options.next) {
      turns.push([options.followUp ? "follow" : "main", seconds]);
      options = optionsAfter(turns, { totalQuestions: Math.max(3, turns.filter(([kind]) => kind === "main").length) });
    }
    const main = turns.filter(([kind]) => kind === "main").length;
    const minutes = 1 + (turns.length * seconds) / 60;
    assert.ok(main >= 3, `${seconds}s answers: ${main} main questions`);
    assert.ok(minutes >= 7 && minutes <= 10.5, `${seconds}s answers: ${minutes} minutes`);
  }
});

test("quick candidates get more follow-ups per question, slow ones fewer", () => {
  const aim = (turns) => { const { session, now } = sessionAfter(turns); return nextTurnOptions(session, { now }).followUpsToAim; };
  assert.equal(aim([["main", 40]]), 2);
  assert.equal(aim([["main", 150]]), 0, "no spare time");
  assert.equal(aim([["main", 60], ["main", 60], ["main", 60]]), 3, "the last planned question gets the time that is left");
});

test("sessions from before this rule finish by their question count", () => {
  const { session } = sessionAfter([["main", 40], ["follow", 40], ["main", 40]], { durationMinutes: undefined });
  assert.deepEqual(nextTurnOptions(session), { next: false, followUp: false, followUpsToAim: 0 });
  session.questions[2].userAnswer = "answer";
  assert.equal(isInterviewFinished(session), true);
  assert.equal(questionProgress(session).answered, 3);
});

test("planned questions leave room for follow-ups", () => {
  assert.deepEqual([10, 15, 20, 30].map((minutes) => estimateQuestionCount(minutes)), [3, 5, 7, 11]);
  assert.deepEqual([10, 20].map((minutes) => estimateQuestionCount(minutes, "text")), [5, 10]);
});
