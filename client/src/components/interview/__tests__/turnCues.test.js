/**
 * Pure timing checks for think → beep → answer cues.
 * Run: node --test src/components/interview/__tests__/turnCues.test.js
 */
import test from "node:test";
import assert from "node:assert/strict";
import { ANSWER_WARNING_SEC, SILENCE_NUDGE_SEC, THINK_TIME_SEC } from "../constants.js";

test("prep window is 10 seconds before the answer beep", () => {
  assert.equal(THINK_TIME_SEC, 10);
});

test("silence nudge fires after 20s without speech energy", () => {
  assert.equal(SILENCE_NUDGE_SEC, 20);
  const elapsedSec = 20;
  const heardSpeech = false;
  const shouldNudge = !heardSpeech && elapsedSec >= SILENCE_NUDGE_SEC;
  assert.equal(shouldNudge, true);
});

test("silence nudge clears once speech energy is heard", () => {
  const heardSpeech = true;
  const elapsedSec = 25;
  const shouldNudge = !heardSpeech && elapsedSec >= SILENCE_NUDGE_SEC;
  assert.equal(shouldNudge, false);
});

test("30s warning is a one-shot edge when remaining crosses the threshold", () => {
  assert.equal(ANSWER_WARNING_SEC, 30);
  let warningPlayed = false;
  const crossings = [];
  for (const secLeft of [45, 31, 30, 29, 10]) {
    if (secLeft <= ANSWER_WARNING_SEC && !warningPlayed) {
      warningPlayed = true;
      crossings.push(secLeft);
    }
  }
  assert.deepEqual(crossings, [30]);
});

test("answer beep must happen before recording starts (ordering contract)", () => {
  const events = [];
  const playAnswerBeep = async () => { events.push("beep"); };
  const startRecording = async () => { events.push("record"); return true; };

  // Mirrors beginAnswer ordering in useInterviewTurnFlow
  const beginAnswer = async () => {
    await playAnswerBeep();
    await startRecording();
  };

  return beginAnswer().then(() => {
    assert.deepEqual(events, ["beep", "record"]);
  });
});
