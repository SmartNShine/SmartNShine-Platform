/**
 * Run: node --test src/lib/vision/__tests__/frameQuality.test.js
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  faceCenterFromLandmarks,
  isBlackFrame,
  isFaceFramed,
  meanLuminance,
} from "../frameQuality.js";

function makeImageData(width, height, rgb) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgb[0];
    data[i + 1] = rgb[1];
    data[i + 2] = rgb[2];
    data[i + 3] = 255;
  }
  return { data, width, height };
}

test("meanLuminance is near zero for a black frame", () => {
  const frame = makeImageData(16, 12, [0, 0, 0]);
  assert.ok(meanLuminance(frame) < 1);
  assert.equal(isBlackFrame(frame), true);
});

test("meanLuminance passes a normally lit frame", () => {
  const frame = makeImageData(16, 12, [80, 90, 100]);
  assert.ok(meanLuminance(frame) > 16);
  assert.equal(isBlackFrame(frame), false);
});

test("faceCenterFromLandmarks averages a single face", () => {
  const center = faceCenterFromLandmarks([
    [{ x: 0.4, y: 0.3 }, { x: 0.6, y: 0.5 }],
  ]);
  assert.deepEqual(center, { x: 0.5, y: 0.4 });
  assert.equal(isFaceFramed(center), true);
});

test("faceCenterFromLandmarks is null for zero or multiple faces", () => {
  assert.equal(faceCenterFromLandmarks([]), null);
  assert.equal(faceCenterFromLandmarks([[], []]), null);
});

test("isFaceFramed rejects faces far outside the oval", () => {
  assert.equal(isFaceFramed({ x: 0.05, y: 0.5 }), false);
  assert.equal(isFaceFramed({ x: 0.5, y: 0.95 }), false);
});
