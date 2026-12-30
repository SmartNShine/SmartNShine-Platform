// Run with: node client/tests/interview-continuity.mjs
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {build} from "esbuild";
import {chromium} from "playwright";

const bundle = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL("..", import.meta.url)),
    loader: "jsx",
    contents: `
      import React, {useRef, useState} from "react";
      import {createRoot} from "react-dom/client";
      import {useCameraReadiness} from "./src/components/interview/hooks/useCameraReadiness.js";
      import {useProctoringEngine} from "./src/components/interview/hooks/useProctoringEngine.js";
      import {MonitoringCheckStep} from "./src/components/interview/MonitoringCheckStep.jsx";

      const video = document.createElement("canvas");
      video.width = 160;
      video.height = 120;
      const context = video.getContext("2d");
      context.fillStyle = "white";
      context.fillRect(0, 0, 160, 120);
      const makeStream = () => {
        const track = {readyState: "live", enabled: true, muted: false};
        return {getVideoTracks: () => [track]};
      };
      let stream = makeStream();
      Object.defineProperties(video, {
        readyState: {value: 2},
        srcObject: {get: () => stream},
        currentTime: {get: () => performance.now() / 1000},
      });

      const face = (replacement = false) => {
        const points = Array.from({length: 478}, () => ({x: 0.5, y: 0.5}));
        const put = (i, x, y) => { points[i] = {x, y}; };
        put(33, 0.375, 0.4); put(263, 0.625, 0.4);
        put(1, 0.5, 0.55); put(168, 0.5, replacement ? 0.30 : 0.43);
        put(10, 0.5, replacement ? 0.15 : 0.26); put(152, 0.5, replacement ? 0.9 : 0.74);
        put(234, replacement ? 0.20 : 0.28, 0.56); put(454, replacement ? 0.80 : 0.72, 0.56);
        put(61, replacement ? 0.40 : 0.44, 0.64); put(291, replacement ? 0.60 : 0.56, 0.64);
        return points;
      };
      const moderatelyTiltedFace = () => {
        const angle = 20 * Math.PI / 180;
        return face().map(({x,y}) => {
          const dx = (x - 0.5) * 4 / 3;
          const dy = y - 0.5;
          return {x: 0.5 + (dx * Math.cos(angle) - dy * Math.sin(angle)) * 3 / 4,
            y: 0.5 + dx * Math.sin(angle) + dy * Math.cos(angle)};
        });
      };
      window.faces = [moderatelyTiltedFace()];
      window.events = [];
      window.changeFace = (type) => {
        window.faces = type === "missing" ? [] : [face(type === "replacement")];
      };

      function Fixture() {
        const [sessionId, setSessionId] = useState(null);
        const [cameraStream, setCameraStream] = useState(stream);
        const videoRef = useRef(video);
        const continuitySessionRef = useRef(null);
        const readiness = useCameraReadiness({
          videoRef, cameraStream, enabled: !sessionId, requireContinuity: true,
        });
        const engine = useProctoringEngine({
          videoRef, sessionId, isInterviewActive: Boolean(sessionId),
          proctoringLevel: "proctored", continuitySessionRef,
        });
        window.readinessStatus = readiness.continuityStatus;
        window.state = {alert: engine.activeAlert, flagsCount: engine.proctoringState.flagsCount};
        window.replaceCamera = () => { stream = makeStream(); setCameraStream(stream); };
        window.reloadSession = () => {
          continuitySessionRef.current = null;
          setSessionId("resumed-without-baseline");
        };
        const start = () => {
          const baseline = readiness.getContinuityBaseline();
          if (!baseline) return;
          continuitySessionRef.current = {sessionId: "session", baseline};
          setSessionId("session");
        };
        return sessionId ? null : <MonitoringCheckStep proctoringLevel="proctored"
          readiness={readiness} cameraStream={cameraStream} isCameraActive audioInputLevel={20}
          onBegin={start} />;
      }
      createRoot(document.getElementById("root")).render(<Fixture />);
    `,
  },
  bundle: true,
  write: false,
  format: "iife",
  jsx: "automatic",
  define: {"process.env.NODE_ENV": '"development"', "import.meta.env.DEV": "false"},
  alias: {"@": fileURLToPath(new URL("../src", import.meta.url))},
  plugins: [{
    name: "synthetic-camera-and-telemetry",
    setup(build) {
      build.onResolve({filter: /^@\/(lib\/vision\/visionModels|api\/interview\.api)$/}, ({path}) => ({
        path, namespace: "fixture",
      }));
      build.onLoad({filter: /visionModels$/, namespace: "fixture"}, () => ({
        contents: `
          export const getFaceLandmarker = async () => ({detectForVideo: () => ({faceLandmarks: window.faces})});
          export const getObjectDetector = async () => ({detectForVideo: () => ({detections: []})});
        `,
      }));
      build.onLoad({filter: /interview\.api$/, namespace: "fixture"}, () => ({
        contents: `
          export const recordProctoringEvent = async (sessionId, payload) => {
            window.events.push({sessionId, ...payload});
            return {success: true};
          };
          export const sendProctoringHeartbeat = async () => ({
            data: {summary: {
              flagCounts: {identitySwitch: window.events.filter(e => e.eventType === "IDENTITY_SWITCH").length},
              integrityScore: 100, verdict: window.events.length ? "REVIEW_RECOMMENDED" : "VERIFIED_CLEAN"
            }}
          });
        `,
      }));
    },
  }],
});

const browser = await chromium.launch({
  headless: true,
  channel: process.env.INTERVIEW_TEST_BROWSER_CHANNEL || undefined,
});
try {
  const page = await browser.newPage();
  await page.clock.install();
  await page.setContent('<div id="root"></div>');
  await page.addScriptTag({content: bundle.outputFiles[0].text});
  const start = page.getByRole("button", {name: "Share screen and start"});
  await page.clock.runFor(1000);
  assert.equal(await start.isDisabled(), true);
  assert.equal(await page.getByRole("button", {name: "Detect face", exact: true}).count(), 1);
  await page.clock.runFor(1700);
  assert.equal(await start.isEnabled(), true);
  assert.equal(await page.evaluate(() => readinessStatus), "ready");
  await page.getByRole("button", {name: "Detect face again", exact: true}).click();
  await page.clock.runFor(600);
  assert.equal(await start.isDisabled(), true);
  await page.clock.runFor(2300);
  assert.equal(await start.isEnabled(), true);

  await page.evaluate(() => replaceCamera());
  await page.clock.runFor(600);
  assert.equal(await start.isDisabled(), true);
  assert.notEqual(await page.evaluate(() => readinessStatus), "ready");
  await page.clock.runFor(2200);
  assert.equal(await start.isEnabled(), true);
  await start.click();
  await page.clock.runFor(1000);

  await page.evaluate(() => changeFace("replacement"));
  await page.clock.runFor(3700);
  await page.evaluate(() => changeFace("missing"));
  await page.clock.runFor(600);
  await page.evaluate(() => changeFace("original"));
  await page.clock.runFor(1500);
  assert.deepEqual(await page.evaluate(() => events), []);
  assert.equal(await page.evaluate(() => state.alert), null);

  await page.evaluate(() => replaceCamera());
  await page.evaluate(() => changeFace("replacement"));
  await page.clock.runFor(7400);
  const [mismatch] = await page.evaluate(() => events);
  assert.equal(mismatch.eventType, "IDENTITY_SWITCH");
  assert.equal(mismatch.meta.rechecked, true);
  assert.equal(mismatch.snapshotData, undefined);
  assert.equal(await page.evaluate(() => state.alert), null);

  await page.evaluate(() => reloadSession());
  await page.clock.runFor(6500);
  const events = await page.evaluate(() => window.events);
  assert.deepEqual(events.map(({eventType}) => eventType), ["IDENTITY_SWITCH", "CONTINUITY_UNVERIFIED"]);
  assert.equal(events[1].meta.reason, "baseline_missing");
  console.log("PASS: setup gate, camera switch, quiet recheck, and missing-baseline recovery");
} finally {
  await browser.close();
}
