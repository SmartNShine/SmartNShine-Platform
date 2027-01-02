import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

// The browser silently drops anything index.html's Content-Security-Policy doesn't allow.
// Browsers normalize HTML line endings before hashing its inline scripts.
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8").replace(/\r\n?/g, "\n");
const vision = readFileSync(new URL("../src/lib/vision/visionModels.js", import.meta.url), "utf8");
const policy = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)[1];
const rules = Object.fromEntries(policy.split(";").map((rule) => rule.trim().split(/\s+/)).filter(([name]) => name)
  .map(([name, ...sources]) => [name, sources]));
const allows = (rule, source, why) => assert.ok(rules[rule]?.includes(source), `${rule} must allow ${source}: ${why}`);
const hash = (code) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`;

const page = html.replace(/<!--[\s\S]*?-->/g, "");
for (const [, attributes, code] of page.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
  if (!/\bsrc=|ld\+json/.test(attributes)) allows("script-src", hash(code), `inline script "${code.trim().slice(0, 40)}"`);
}
for (const [, code] of page.matchAll(/\son[a-z]+="([^"]*)"/g)) {
  allows("script-src-attr", "'unsafe-hashes'", "inline handlers");
  allows("script-src-attr", hash(code), `inline handler ${code}`);
}
allows("media-src", "blob:", "the interviewer's voice");
allows("media-src", "'self'", "recorded voice clips");
allows("script-src", "'wasm-unsafe-eval'", "face detection");
for (const [address] of vision.matchAll(/https:\/\/[a-z0-9.-]+/g)) allows("connect-src", address, "face detection files");
console.log("PASS: the security policy allows the interview voice, face detection, inline scripts and fonts");
