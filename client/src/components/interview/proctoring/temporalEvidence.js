// v3: phone sensitivity restored (2026-11-23).
export const DETECTOR_VERSION = "temporal-vision-3";
export const CONTINUITY_DETECTOR_VERSION = "face-continuity-1";
const CLEAR_FACE_GRACE_MS = 15000;

const RULES = {
  // EfficientDet-Lite0 scores a hand-held phone ~0.4–0.6 and flickers between
  // frames, so require ~1 s of mostly-present detections at a moderate floor.
  PHONE_DETECTED: { duration: 1000, frames: 4, ratio: 0.5, floor: 0.45 },
  MULTIPLE_FACES: { duration: 2000, frames: 8, ratio: 0.8, floor: 0.7 },
  FACE_ABSENT: { duration: 4000, frames: 16, ratio: 0.8, floor: 0.7 },
  IDENTITY_SWITCH: { duration: 3000, frames: 10, ratio: 0.85, floor: 0.7 },
  GAZE_DEVIATION: { duration: 4000, frames: 16, ratio: 0.8, floor: 0.6 },
};

// Raw samples stay here; callers only surface the stabilized state/events.
export class TemporalEvidence {
  constructor() {
    this.buffers = new Map();
    this.lastEmitted = new Map();
    this.active = new Map();
  }

  observe(eventType, { present, confidence = 0, faceCount = null, now, meta = {} }) {
    const rule = RULES[eventType];
    if (!rule) return null;
    let samples = this.buffers.get(eventType) || [];
    // Inference gaps must not turn a few disconnected frames into sustained evidence.
    if (samples.length && now - samples.at(-1).now > 1000) {
      samples = [];
      this.active.set(eventType, false);
    }
    samples = samples.filter((sample) => now - sample.now <= 5000);
    samples.push({ now, present: present && confidence >= rule.floor, confidence });
    this.buffers.set(eventType, samples);
    const hits = samples.filter((sample) => sample.present);
    const durationMs = hits.length ? now - hits[0].now : 0;
    const stabilized = Boolean(present && confidence >= rule.floor && hits.length >= rule.frames && hits.length / samples.length >= rule.ratio && durationMs >= rule.duration);
    const recentlySeen = hits.some((sample) => now - sample.now < 1000);
    // One missed frame must not flicker an already-stabilized warning.
    this.active.set(eventType, stabilized || (this.isActive(eventType) && recentlySeen && hits.length / samples.length >= 0.4));
    if (!stabilized || now - (this.lastEmitted.get(eventType) ?? -Infinity) < 15000) return null;
    this.lastEmitted.set(eventType, now);
    return {
      eventType, confidence: hits.reduce((sum, sample) => sum + sample.confidence, 0) / hits.length,
      durationMs, evidenceCount: hits.length, faceCount, detectorVersion: DETECTOR_VERSION,
      meta: { ...meta, sampleCount: samples.length, positiveRatio: hits.length / samples.length },
    };
  }

  isActive(eventType) { return this.active.get(eventType) === true; }
}

// Translation/scale-invariant geometry, kept in memory only. This is a conservative
// continuity signal for human review, not biometric identity verification.
export function faceGeometryStatus(points, aspectRatio = 1) {
  if (!points?.[454] || !points[33] || !points[263] || !points[1]) return "waiting";
  const dx = (points[263].x - points[33].x) * aspectRatio;
  const dy = points[263].y - points[33].y;
  const width = Math.hypot(dx, dy);
  if (!Number.isFinite(width)) return "waiting";
  if (width / aspectRatio < 0.06) return "too-far";
  // Ordinary head roll is acceptable; distances are rotation-invariant.
  if (Math.abs(dy) / width > 0.57) return "head-tilted";
  // Measure the nose along the eye axis so a tilted head does not look like yaw.
  const noseX = (points[1].x - (points[33].x + points[263].x) / 2) * aspectRatio;
  const noseY = points[1].y - (points[33].y + points[263].y) / 2;
  const noseOffset = Math.abs(noseX * dx + noseY * dy) / (width * width);
  if (!Number.isFinite(noseOffset)) return "waiting";
  if (noseOffset > 0.3) return "face-turned";
  return "clear";
}

export function faceDescriptor(points, aspectRatio = 1) {
  if (faceGeometryStatus(points, aspectRatio) !== "clear") return null;
  const distance = (a, b) => Math.hypot((points[a].x - points[b].x) * aspectRatio, points[a].y - points[b].y);
  const width = distance(33, 263);
  const descriptor = [[234, 454], [10, 152], [168, 1], [1, 152], [61, 291]].map(([a, b]) => distance(a, b) / width);
  return descriptor.every(Number.isFinite) ? descriptor : null;
}

export class CandidateContinuity {
  constructor(baseline = null) { this.baseline = baseline; this.calibration = []; this.lastSampleAt = null; }

  observe(descriptor, now) {
    if (!descriptor) {
      if (!this.baseline) this.calibration = [];
      return { changed: false, confidence: 0 };
    }
    if (!this.baseline) {
      if (this.lastSampleAt !== null && now - this.lastSampleAt > 1000) this.calibration = [];
      this.lastSampleAt = now;
      this.calibration.push({ descriptor, now });
      if (this.calibration.length >= 10 && now - this.calibration[0].now >= 2000) {
        this.baseline = descriptor.map((_, index) => {
          const values = this.calibration.map((sample) => sample.descriptor[index]).sort((a, b) => a - b);
          return values[Math.floor(values.length / 2)];
        });
        this.calibration = [];
      }
      return { changed: false, confidence: 0 };
    }
    const difference = descriptor.reduce((sum, value, index) => sum + Math.abs(value - this.baseline[index]) / Math.max(0.1, this.baseline[index]), 0) / descriptor.length;
    return { changed: difference > 0.22, confidence: Math.min(0.9, difference * 3), difference };
  }
}

/** Review-only pilot. Each suspicious observation needs a fresh confirmation window. */
export class ContinuityReview {
  constructor(baseline, now) {
    this.candidate = new CandidateContinuity(baseline);
    this.evidence = null;
    this.firstMismatch = null;
    this.lastClearAt = now;
    this.reportedMismatch = false;
    this.reportedGap = false;
  }

  checkCoverage(now) {
    const hasBaseline = Boolean(this.candidate.baseline);
    if (this.reportedGap || (hasBaseline && now - this.lastClearAt < CLEAR_FACE_GRACE_MS)) return null;
    this.reportedGap = true;
    return {
      eventType: "CONTINUITY_UNVERIFIED",
      durationMs: hasBaseline ? now - this.lastClearAt : 0,
      detectorVersion: CONTINUITY_DETECTOR_VERSION,
      meta: { reason: hasBaseline ? "clear_face_gap" : "baseline_missing" },
    };
  }

  observe(descriptor, now) {
    if (!this.candidate.baseline) return null;
    const consecutive = now - this.lastClearAt <= 1000;
    if (descriptor) this.lastClearAt = now;
    if (this.reportedMismatch) return null;
    const comparison = this.candidate.observe(descriptor, now);
    if (!consecutive || !comparison.changed || comparison.confidence < 0.7) {
      this.firstMismatch = null;
      this.evidence = null;
      if (!comparison.changed || comparison.confidence < 0.7) return null;
    }
    this.evidence ??= new TemporalEvidence();
    const event = this.evidence.observe("IDENTITY_SWITCH", {
      present: true, confidence: comparison.confidence, faceCount: 1, now,
    });
    if (!event) return null;
    if (!this.firstMismatch) {
      this.firstMismatch = event;
      this.evidence = null;
      return null;
    }
    this.reportedMismatch = true;
    return {
      ...event,
      durationMs: event.durationMs + this.firstMismatch.durationMs,
      evidenceCount: event.evidenceCount + this.firstMismatch.evidenceCount,
      detectorVersion: CONTINUITY_DETECTOR_VERSION,
      meta: { rechecked: true, signal: "face-geometry-continuity" },
    };
  }
}
