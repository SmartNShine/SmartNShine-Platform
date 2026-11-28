/**
 * Simulates the turn cue state machine (beep → silence nudge → 30s warning)
 * without React. Mirrors useInterviewTurnFlow timing rules.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { ANSWER_WARNING_SEC, SILENCE_NUDGE_SEC, THINK_TIME_SEC } from "../constants.js";

function simulateAnswerWindow({
  answerLimitSec = 120,
  energyAtSec = {},
}) {
  const events = [];
  let heardSpeech = false;
  let warningPlayed = false;
  let silenceNudge = false;

  // Prep → beep → record (contract)
  for (let t = THINK_TIME_SEC; t > 0; t -= 1) {
    /* thinking countdown */
  }
  events.push("beep");
  events.push("record-start");

  for (let elapsed = 0; elapsed <= answerLimitSec; elapsed += 1) {
    const remaining = answerLimitSec - elapsed;
    const energy = energyAtSec[elapsed] ?? 0;
    if (energy >= 12) heardSpeech = true;
    if (!heardSpeech && elapsed >= SILENCE_NUDGE_SEC && !silenceNudge) {
      silenceNudge = true;
      events.push(`silence-nudge@${elapsed}`);
    }
    if (heardSpeech && silenceNudge) {
      // UI clears via !silenceNudge path once speech heard before nudge,
      // or stays until next turn; once set it stays for this sim until speech
      // was heard before the threshold. Mirror hook: nudge only sets when !heard.
    }
    if (remaining <= ANSWER_WARNING_SEC && remaining > 0 && !warningPlayed) {
      warningPlayed = true;
      events.push(`warning@${remaining}`);
    }
    if (remaining === 0) {
      events.push("timeout-submit");
      break;
    }
  }

  return { events, silenceNudge, warningPlayed, heardSpeech };
}

test("quiet answer shows silence nudge at 20s then 30s warning once", () => {
  const { events, silenceNudge, warningPlayed } = simulateAnswerWindow({
    answerLimitSec: 90,
    energyAtSec: {}, // always silent
  });
  assert.equal(events[0], "beep");
  assert.equal(events[1], "record-start");
  assert.ok(events.includes("silence-nudge@20"));
  assert.ok(events.includes("warning@30"));
  assert.equal(events.filter((e) => e.startsWith("warning@")).length, 1);
  assert.equal(silenceNudge, true);
  assert.equal(warningPlayed, true);
  assert.equal(events.at(-1), "timeout-submit");
});

test("speech before 20s prevents silence nudge", () => {
  const { events, silenceNudge } = simulateAnswerWindow({
    answerLimitSec: 90,
    energyAtSec: { 5: 20 },
  });
  assert.equal(silenceNudge, false);
  assert.ok(!events.some((e) => e.startsWith("silence-nudge")));
  assert.ok(events.includes("warning@30"));
});

test("prep window stays 10 seconds", () => {
  assert.equal(THINK_TIME_SEC, 10);
});
