import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import { build } from "esbuild";

const fixture = { resolver: 0, face: 0, object: 0, closed: 0 };
globalThis.visionModelFixture = fixture;
const bundle = await build({
  entryPoints: [fileURLToPath(new URL("../src/lib/vision/visionModels.js", import.meta.url))],
  bundle: true,
  write: false,
  format: "esm",
  plugins: [{
    name: "mock-mediapipe",
    setup(builder) {
      builder.onResolve({ filter: /^@mediapipe\/tasks-vision$/ }, () => ({ path: "vision", namespace: "fixture" }));
      builder.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
        contents: `
          const fixture = globalThis.visionModelFixture;
          export const FilesetResolver = {
            forVisionTasks: async () => { fixture.resolver++; return {}; },
          };
          const createModel = (kind) => async () => {
            fixture[kind]++;
            await Promise.resolve();
            return { close: () => { fixture.closed++; } };
          };
          export const FaceLandmarker = { createFromOptions: createModel("face") };
          export const ObjectDetector = { createFromOptions: createModel("object") };
        `,
      }));
    },
  }],
});
const models = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`);
const [face, duplicateFace, object, duplicateObject, preloaded] = await Promise.all([
  models.getFaceLandmarker(),
  models.getFaceLandmarker(),
  models.getObjectDetector(),
  models.getObjectDetector(),
  models.preloadVisionModels(),
]);
assert.equal(face, duplicateFace);
assert.equal(object, duplicateObject);
assert.equal(face, preloaded.faceLandmarker);
assert.equal(object, preloaded.objectDetector);
assert.deepEqual(fixture, { resolver: 1, face: 1, object: 1, closed: 0 });
models.cleanupVisionModels();
await Promise.resolve();
assert.equal(fixture.closed, 2);
console.log("PASS: concurrent vision initialization reuses one instance of each model");
