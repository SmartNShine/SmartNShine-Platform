/**
 * Lightweight frame quality helpers for the Monitoring pre-check.
 * Operates on a small canvas drawn from the live <video> — no ML required
 * for black/dead-feed detection.
 */

/** Mean luma (0–255) of ImageData. */
export function meanLuminance(imageData) {
  const { data, width, height } = imageData;
  if (!width || !height) return 0;
  let sum = 0;
  const pixels = width * height;
  // Sample every 4th pixel for speed; still representative on 160×120 frames.
  for (let i = 0; i < data.length; i += 16) {
    sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  return sum / (pixels / 4);
}

/**
 * Covered lens / dead virtual cam / stream that never painted.
 * Threshold is intentionally low so dim rooms still pass.
 */
export function isBlackFrame(imageData, { threshold = 16 } = {}) {
  return meanLuminance(imageData) < threshold;
}

/** Preserve the camera aspect ratio for both calibration and live face analysis. */
export function faceAnalysisSize(video) {
  const width = video?.videoWidth || 320;
  const height = video?.videoHeight || 240;
  const scale = Math.min(1, 320 / width);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Rough face center from MediaPipe landmarks (normalized 0–1 coords).
 * Returns null when there isn't exactly one face.
 */
export function faceCenterFromLandmarks(faces) {
  if (!faces || faces.length !== 1) return null;
  const points = faces[0];
  if (!points?.length) return null;
  let x = 0;
  let y = 0;
  for (const point of points) {
    x += point.x;
    y += point.y;
  }
  return { x: x / points.length, y: y / points.length };
}

/** Soft framing: face roughly inside the guide oval. */
export function isFaceFramed(center) {
  if (!center) return false;
  return center.x >= 0.28 && center.x <= 0.72 && center.y >= 0.18 && center.y <= 0.78;
}
