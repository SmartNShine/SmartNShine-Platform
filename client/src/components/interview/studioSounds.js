/**
 * Short studio cues played through Web Audio / pre-recorded clips (speakers).
 * The answer-start beep must run BEFORE MediaRecorder starts so it is not
 * captured into the candidate's answer.
 */

import { studioCueUrl } from "./studioCues.js";

let sharedContext = null;
let prepCueAudio = null;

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
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.025);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(amp);
  amp.connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.03);
}

/** Stop any in-flight prep cue so it never overlaps the answer beep / mic. */
export function stopPrepCue() {
  if (!prepCueAudio) return;
  try {
    prepCueAudio.pause();
    prepCueAudio.currentTime = 0;
  } catch {
    /* ignore */
  }
  prepCueAudio = null;
}

/**
 * Prerecorded female studio line at the start of thinking time.
 * Fail-open: missing audio / autoplay blocks must not stall the turn.
 */
export function playPrepCue() {
  stopPrepCue();
  return new Promise((resolve) => {
    try {
      const audio = new Audio(studioCueUrl("prep_answer"));
      audio.preload = "auto";
      audio.volume = 1;
      prepCueAudio = audio;

      const finish = () => {
        if (prepCueAudio === audio) prepCueAudio = null;
        resolve();
      };

      audio.addEventListener("ended", finish, { once: true });
      audio.addEventListener("error", finish, { once: true });

      const playResult = audio.play();
      if (playResult && typeof playResult.catch === "function") {
        playResult.catch(() => finish());
      }
    } catch {
      resolve();
    }
  });
}

/**
 * Clear, long double-beep: thinking is over, start speaking.
 * Louder and longer so candidates can catch it over headphones / room noise.
 * ~780 ms total.
 */
export function playAnswerBeep() {
  stopPrepCue();
  const ctx = getContext();
  if (!ctx) return Promise.resolve();
  const t0 = ctx.currentTime + 0.02;
  // Two sustained tones with a short gap — easy to hear as "go".
  tone(ctx, { frequency: 880, start: t0, duration: 0.28, gain: 0.32 });
  tone(ctx, { frequency: 1174, start: t0 + 0.36, duration: 0.34, gain: 0.3 });
  return new Promise((resolve) => setTimeout(resolve, 780));
}

/** Soft single tick for the 30 s wrap-up cue. Keep quiet — mic may be open. */
export function playWarningTick() {
  const ctx = getContext();
  if (!ctx) return;
  const t0 = ctx.currentTime + 0.01;
  tone(ctx, { frequency: 660, start: t0, duration: 0.08, gain: 0.05, type: "triangle" });
}
