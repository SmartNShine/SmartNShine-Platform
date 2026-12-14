/**
 * Vision check on proctored screen frames.
 *
 * The browser cannot tell whether the candidate's screen is also being shared to
 * Google Meet / Zoom / Teams, or which other apps are open. The shared-screen
 * frames can show it: a meeting's "You are presenting" bar, the meeting window
 * itself, or chat / AI-assistant windows. This is evidence for review, never
 * proof — a single sighting recommends review; two sightings of a double share flag it.
 *
 * Cost control: frames are checked at the start, on every recheck / away / resume,
 * and one periodic frame in every PERIODIC_EVERY (≈ once a minute), up to
 * MAX_ANALYSES_PER_SESSION per session. Each call uses a low-detail image.
 */
import { analyzeImageWithAI } from "./openai.service.js";

export const PERIODIC_EVERY = 4; // periodic frames arrive every 15 s → about one check a minute
export const MAX_ANALYSES_PER_SESSION = 40;
export const EVENT_COOLDOWN_MS = 45000; // one event of each type per away episode
export const MIN_CONFIDENCE = 0.6;
const BLOCKING_REASONS = new Set(["initial", "recheck"]);

export const SCREEN_ANALYSIS_PROMPT = `You review a screenshot of a job candidate's ENTIRE SCREEN, taken during a proctored online interview on the "SmartNShine" website.
The SmartNShine interview page itself (an AI interviewer, the candidate's camera, a question, a timer) is EXPECTED — never report it as another app.
Report only what is clearly visible. Do not guess.

Look for:
1. meetingPresenting — a video-meeting app is sharing/presenting this screen: e.g. Google Meet "You are presenting" / "Stop presenting", Zoom "You are screen sharing" green bar / "Stop Share", Teams "You're sharing" / red "Stop sharing" bar, Discord "Go Live"/"Screen" streaming, Slack huddle sharing. A browser's own "Sharing this screen / Stop sharing / Hide" bar for THIS interview is EXPECTED and must NOT count.
2. meetingVisible — a video-meeting window or tab (Meet, Zoom, Teams, Webex, Discord, Skype, Slack huddle, WhatsApp call) is open on screen, even if it is not presenting.
3. assistantVisible — a chat or AI-assistant window is visible: ChatGPT, Gemini, Claude, Copilot, Perplexity, WhatsApp/Telegram chat, a messaging app, or notes/documents with interview answers.
4. otherWindows — names of other visible apps/windows besides the interview (max 6, short names).

Respond with JSON only:
{"meetingPresenting": false, "meetingVisible": false, "meetingApp": null, "assistantVisible": false, "assistantApp": null, "otherWindows": [], "confidence": 0.0, "evidence": "one short sentence on what you saw"}
confidence is 0-1 for your strongest positive finding (0 if nothing found).`;

/** Whether this frame gets a vision check. Pure. */
export function shouldAnalyzeFrame({ reason, frameIndex, analyzedCount }) {
  if (analyzedCount >= MAX_ANALYSES_PER_SESSION) return false;
  if (BLOCKING_REASONS.has(reason) || frameIndex === 0) return true;
  if (reason !== "periodic") return true; // left the window, share resumed
  return frameIndex % PERIODIC_EVERY === 0;
}

/** The client waits for these (start and recheck) so it can ask the candidate to close apps. */
export const isBlockingCheck = (reason) => BLOCKING_REASONS.has(reason);

const str = (value, max = 60) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);

/** Normalise the model's JSON. Never throws; unknown → nothing found. Pure. */
export function parseScreenAnalysis(text) {
  let raw = {};
  try {
    const match = String(text || "").match(/\{[\s\S]*\}/);
    raw = match ? JSON.parse(match[0]) : {};
  } catch {
    raw = {};
  }
  const confidence = Number(raw.confidence);
  return {
    meetingPresenting: raw.meetingPresenting === true,
    meetingVisible: raw.meetingVisible === true || raw.meetingPresenting === true,
    meetingApp: str(raw.meetingApp),
    assistantVisible: raw.assistantVisible === true,
    assistantApp: str(raw.assistantApp),
    otherWindows: Array.isArray(raw.otherWindows) ? raw.otherWindows.map((w) => str(w, 40)).filter(Boolean).slice(0, 6) : [],
    confidence: Number.isFinite(confidence) ? Math.max(0, Math.min(1, confidence)) : 0,
    evidence: str(raw.evidence, 200) || "",
  };
}

/**
 * Candidate-facing issues plus proctoring events for one analysis. Pure.
 * @returns {{ issues: string[], events: object[] }}
 */
export function eventsForAnalysis(analysis, { timestampSeconds = 0, frameId, reason } = {}) {
  const issues = [];
  const events = [];
  if (analysis.confidence < MIN_CONFIDENCE) return { issues, events };
  const base = {
    timestampSeconds,
    confidence: analysis.confidence,
    detectorVersion: "screen-vision-v1",
  };
  const meta = (extra) => ({ ...extra, ...(frameId ? { screenFrameId: String(frameId) } : {}), frameReason: reason || "periodic" });

  if (analysis.meetingPresenting) {
    const app = analysis.meetingApp || "a meeting app";
    issues.push(`Your screen looks like it is also being shared in ${app}. Stop that share.`);
    events.push({
      ...base,
      eventType: "DOUBLE_SCREEN_SHARE",
      severity: "high",
      details: `Screen also appears to be shared in ${app}. ${analysis.evidence}`.trim(),
      meta: meta({ app }),
    });
  } else if (analysis.meetingVisible || analysis.assistantVisible) {
    const apps = [analysis.meetingVisible && (analysis.meetingApp || "a meeting app"), analysis.assistantVisible && (analysis.assistantApp || "a chat or AI app")]
      .filter(Boolean);
    issues.push(`Close ${apps.join(" and ")} before you continue.`);
    events.push({
      ...base,
      eventType: "OTHER_APP_VISIBLE",
      severity: "medium",
      details: `Visible on screen: ${apps.join(", ")}. ${analysis.evidence}`.trim(),
      meta: meta({ apps: apps.join(", ") }),
    });
  }
  return { issues, events };
}

// Pre-start checks (monitoring screen, before a session exists): per-user budget per hour.
export const PRECHECKS_PER_HOUR = 15;
const precheckTimesByUser = new Map();
/** Records a pre-start check if the user is under budget. Returns false when over. */
export function takePrecheckBudget(userId, now = Date.now()) {
  const key = String(userId);
  const recent = (precheckTimesByUser.get(key) || []).filter((at) => now - at < 60 * 60 * 1000);
  if (recent.length >= PRECHECKS_PER_HOUR) {
    precheckTimesByUser.set(key, recent);
    return false;
  }
  recent.push(now);
  precheckTimesByUser.set(key, recent);
  if (precheckTimesByUser.size > 5000) precheckTimesByUser.delete(precheckTimesByUser.keys().next().value);
  return true;
}

// Per-session counters (one process; a soft cap like the frame rate limit).
const stateBySession = new Map();
export function sessionAnalysisState(sessionId) {
  const key = String(sessionId);
  if (!stateBySession.has(key)) {
    stateBySession.set(key, { analyzed: 0, lastEventAt: {} });
    if (stateBySession.size > 5000) stateBySession.delete(stateBySession.keys().next().value);
  }
  return stateBySession.get(key);
}

/** Drop events of a type already logged within the cooldown (the same away episode). */
export function filterCooldown(events, state, now = Date.now()) {
  return events.filter((event) => {
    const last = state.lastEventAt[event.eventType];
    if (last !== undefined && now - last < EVENT_COOLDOWN_MS) return false;
    state.lastEventAt[event.eventType] = now;
    return true;
  });
}

/** Run the vision model on one frame. Throws on API failure; callers treat that as "not checked". */
export async function analyzeScreenFrame(buffer, ext) {
  const mime = ext === "jpg" ? "image/jpeg" : "image/webp";
  const { text } = await analyzeImageWithAI(
    SCREEN_ANALYSIS_PROMPT,
    "Here is the candidate's shared screen. Report what you see as JSON.",
    `data:${mime};base64,${buffer.toString("base64")}`,
  );
  return parseScreenAnalysis(text);
}
