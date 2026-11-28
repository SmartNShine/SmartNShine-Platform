/**
 * Short studio cues played through Web Audio (speakers), not TTS.
 * The answer-start beep must run BEFORE MediaRecorder starts so it is not
 * captured into the candidate's answer.
 */

let sharedContext = null;

function getContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!sharedContext || sharedContext.state === "closed") {
    sharedContext = new AudioContextClass();
  }
  if (sharedContext.state === "suspended") {
    void sharedContext.resume().catch(() => {});
  }
  return sharedContext;
}

function tone(ctx, { frequency, start, duration, gain = 0.12, type = "sine" }) {
  const oscillator = ctx.createOscillator();
  const amp = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.02);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(amp);
  amp.connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

/** Clear double-beep: thinking is over, start speaking. ~320 ms. */
export function playAnswerBeep() {
  const ctx = getContext();
  if (!ctx) return Promise.resolve();
  const t0 = ctx.currentTime + 0.02;
  tone(ctx, { frequency: 880, start: t0, duration: 0.1, gain: 0.14 });
  tone(ctx, { frequency: 1174, start: t0 + 0.14, duration: 0.12, gain: 0.12 });
  return new Promise((resolve) => setTimeout(resolve, 340));
}

/** Soft single tick for the 30 s wrap-up cue. Keep quiet — mic may be open. */
export function playWarningTick() {
  const ctx = getContext();
  if (!ctx) return;
  const t0 = ctx.currentTime + 0.01;
  tone(ctx, { frequency: 660, start: t0, duration: 0.08, gain: 0.05, type: "triangle" });
}
