import test from "node:test";
import assert from "node:assert/strict";
import {
  EVENT_COOLDOWN_MS, MAX_ANALYSES_PER_SESSION, PERIODIC_EVERY,
  eventsForAnalysis, filterCooldown, isBlockingCheck, parseScreenAnalysis, shouldAnalyzeFrame,
} from "../services/screen-analysis.service.js";
import { isKnownEventType } from "../services/proctoring-events.js";
import { scoreProctoringEvents } from "../services/proctoring-scoring.js";

test("which frames get a vision check", () => {
  assert.equal(shouldAnalyzeFrame({ reason: "initial", frameIndex: 0, analyzedCount: 0 }), true);
  assert.equal(shouldAnalyzeFrame({ reason: "periodic", frameIndex: 0, analyzedCount: 0 }), true);
  assert.equal(shouldAnalyzeFrame({ reason: "periodic", frameIndex: 1, analyzedCount: 1 }), false);
  assert.equal(shouldAnalyzeFrame({ reason: "periodic", frameIndex: PERIODIC_EVERY, analyzedCount: 1 }), true);
  assert.equal(shouldAnalyzeFrame({ reason: "window_blur", frameIndex: 3, analyzedCount: 1 }), true);
  assert.equal(shouldAnalyzeFrame({ reason: "recheck", frameIndex: 3, analyzedCount: MAX_ANALYSES_PER_SESSION }), false);
  assert.equal(isBlockingCheck("initial"), true);
  assert.equal(isBlockingCheck("periodic"), false);
});

test("model output is parsed defensively", () => {
  assert.equal(parseScreenAnalysis("not json").confidence, 0);
  assert.equal(parseScreenAnalysis('{"meetingPresenting":"yes"}').meetingPresenting, false, "only literal true counts");
  const parsed = parseScreenAnalysis('Sure: {"meetingPresenting":true,"meetingApp":"Google Meet","confidence":1.7,"otherWindows":["Meet",5,"VS Code"]}');
  assert.equal(parsed.meetingPresenting, true);
  assert.equal(parsed.meetingVisible, true);
  assert.equal(parsed.confidence, 1);
  assert.deepEqual(parsed.otherWindows, ["Meet", "VS Code"]);
});

test("double share and other apps become events and candidate issues", () => {
  const share = eventsForAnalysis(parseScreenAnalysis('{"meetingPresenting":true,"meetingApp":"Zoom","confidence":0.9}'), { frameId: "f1" });
  assert.equal(share.events[0].eventType, "DOUBLE_SCREEN_SHARE");
  assert.equal(share.events[0].meta.screenFrameId, "f1");
  assert.match(share.issues[0], /Zoom/);

  const apps = eventsForAnalysis(parseScreenAnalysis('{"assistantVisible":true,"assistantApp":"ChatGPT","confidence":0.8}'));
  assert.equal(apps.events[0].eventType, "OTHER_APP_VISIBLE");
  assert.match(apps.issues[0], /ChatGPT/);

  const unsure = eventsForAnalysis(parseScreenAnalysis('{"meetingPresenting":true,"confidence":0.4}'));
  assert.deepEqual(unsure, { issues: [], events: [] }, "low confidence is ignored");

  for (const { eventType } of [...share.events, ...apps.events]) assert.ok(isKnownEventType(eventType));
});

test("one event per type per cooldown", () => {
  const state = { lastEventAt: {} };
  const event = [{ eventType: "OTHER_APP_VISIBLE" }];
  assert.equal(filterCooldown(event, state, 1000).length, 1);
  assert.equal(filterCooldown(event, state, 2000).length, 0);
  assert.equal(filterCooldown(event, state, 1000 + EVENT_COOLDOWN_MS).length, 1);
});

test("double share: one sighting needs review, two flag the session (proctored)", () => {
  const ev = { eventType: "DOUBLE_SCREEN_SHARE", confidence: 0.6 };
  assert.equal(scoreProctoringEvents([ev], { level: "proctored" }).verdict, "REVIEW_RECOMMENDED");
  assert.equal(scoreProctoringEvents([ev, ev], { level: "proctored" }).verdict, "FLAGGED_SUSPICIOUS");
  assert.equal(scoreProctoringEvents([{ eventType: "OTHER_APP_VISIBLE", confidence: 0.6 }], { level: "proctored" }).verdict, "REVIEW_RECOMMENDED");
});
