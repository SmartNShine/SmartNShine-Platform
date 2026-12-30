// Run with: node client/tests/interview-tab-switch.mjs
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {build} from "esbuild";
import {chromium} from "playwright";
import {scoreProctoringEvents} from "../../server/services/proctoring-scoring.js";

const bundle = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL("..", import.meta.url)),
    loader: "jsx",
    contents: `
      import React from "react";
      import {createRoot} from "react-dom/client";
      import {useEnvironmentGuard} from "./src/components/interview/hooks/useEnvironmentGuard.js";

      let now = 1000000;
      Date.now = () => now;
      let hidden = false;
      Object.defineProperty(document, "hidden", {get: () => hidden});
      window.events = [];
      window.wait = (ms) => { now += ms; };
      window.blurWindow = () => window.dispatchEvent(new Event("blur"));
      window.focusWindow = () => window.dispatchEvent(new Event("focus"));
      window.setHidden = (value) => { hidden = value; document.dispatchEvent(new Event("visibilitychange")); };

      const log = (event) => window.events.push(event);
      function App() {
        useEnvironmentGuard({active: true, level: "practice", cameraStream: null, getMicStream: () => null, logViolation: log});
        return <p>ready</p>;
      }
      createRoot(document.getElementById("root")).render(<App />);
    `,
  },
  bundle: true, write: false, format: "iife", jsx: "automatic", define: {"process.env.NODE_ENV": '"production"'},
});

const browser = await chromium.launch({
  channel: process.env.INTERVIEW_TEST_BROWSER_CHANNEL || undefined,
});
try {
  const page = await browser.newPage();
  await page.setContent('<div id="root"></div>');
  await page.addScriptTag({content: bundle.outputFiles[0].text});
  await page.getByText("ready").waitFor();
  const record = (action) => page.evaluate((source) => {
    window.events.length = 0;
    new Function(source)();
    return window.events.filter(({eventType}) => ["TAB_SWITCH", "WINDOW_BLUR"].includes(eventType));
  }, action);

  const blurFirst = await record("blurWindow(); wait(100); setHidden(true); wait(12000); setHidden(false); focusWindow();");
  assert.deepEqual(blurFirst.map(({eventType, durationMs}) => [eventType, durationMs]), [["TAB_SWITCH", 12100]], "one tab switch is logged once");

  const hiddenFirst = await record("setHidden(true); blurWindow(); wait(5000); setHidden(false); focusWindow();");
  assert.deepEqual(hiddenFirst.map(({eventType}) => eventType), ["TAB_SWITCH"]);

  const otherApp = await record("blurWindow(); wait(5000); focusWindow();");
  assert.deepEqual(otherApp.map(({eventType}) => eventType), ["WINDOW_BLUR"], "another window beside the interview is still logged");

  const switchTab = (ms) => record(`blurWindow(); setHidden(true); wait(${ms}); setHidden(false); focusWindow();`);
  const three = [...await switchTab(12000), ...await switchTab(2000), ...await switchTab(2000)];
  assert.equal(three.length, 3);
  const {integrityScore, verdict} = scoreProctoringEvents(three);
  assert.deepEqual({integrityScore, verdict}, {integrityScore: 79, verdict: "REVIEW_RECOMMENDED"});
  console.log("Interview tab switch checks passed");
} finally {
  await browser.close();
}
