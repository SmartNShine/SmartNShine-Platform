// Studio (non-interviewer) cues played during the think → answer handoff.
// Voice: Sarvam female "anushka" (priya) — clear, professional. Regenerate with:
//   cd server && npm run interview:studio-cues -- --force

export const STUDIO_CUE_VOICE = "anushka";
export const STUDIO_CUE_BASE_URL = "/audio/interview/cues";

export const STUDIO_CUES = {
  // Commas / ellipsis give Bulbul a calmer, more natural delivery.
  prep_answer:
    "Take a moment to prepare your answer. You'll hear a beep… then your microphone will open automatically.",
};

// Bump when regenerating clips so browsers don't keep a stale MP3.
export const STUDIO_CUE_VERSION = "anushka-2";

export const studioCueUrl = (cueId) =>
  `${STUDIO_CUE_BASE_URL}/${cueId}.mp3?v=${STUDIO_CUE_VERSION}`;
