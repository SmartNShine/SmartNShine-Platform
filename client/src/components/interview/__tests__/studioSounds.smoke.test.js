/**
 * Smoke-test studio cue helpers with a stub AudioContext.
 * Run: node --test src/components/interview/__tests__/studioSounds.smoke.test.js
 */
import test from "node:test";
import assert from "node:assert/strict";

function installStubAudio() {
  const oscillators = [];
  class GainNode {
    constructor() {
      this.gain = {
        setValueAtTime() {},
        exponentialRampToValueAtTime() {},
      };
    }
    connect() { return this; }
  }
  class OscillatorNode {
    constructor() {
      this.type = "sine";
      this.frequency = { value: 0 };
      oscillators.push(this);
    }
    connect() { return this; }
    start() {}
    stop() {}
  }
  class AudioContext {
    constructor() {
      this.state = "running";
      this.currentTime = 1;
      this.destination = {};
    }
    createOscillator() { return new OscillatorNode(); }
    createGain() { return new GainNode(); }
    resume() { return Promise.resolve(); }
  }
  globalThis.window = globalThis;
  globalThis.AudioContext = AudioContext;
  globalThis.webkitAudioContext = AudioContext;
  return oscillators;
}

test("playAnswerBeep schedules a long loud double tone without throwing", async () => {
  const oscillators = installStubAudio();
  const { playAnswerBeep } = await import(`../studioSounds.js?t=${Date.now()}`);
  await playAnswerBeep();
  assert.ok(oscillators.length >= 2, "expected two oscillators for the double beep");
  assert.equal(oscillators[0].frequency.value, 880);
  assert.equal(oscillators[1].frequency.value, 1174);
});

test("playWarningTick schedules a quiet single tone", async () => {
  const oscillators = installStubAudio();
  // Fresh module instance so it picks up the new AudioContext stub
  const mod = await import(`../studioSounds.js?warn=${Date.now()}`);
  mod.playWarningTick();
  assert.ok(oscillators.length >= 1);
  assert.equal(oscillators[0].frequency.value, 660);
});
