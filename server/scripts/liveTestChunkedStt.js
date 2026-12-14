/**
 * Live E2E check for Phase 5 chunked Sarvam STT.
 * Builds a long spoken answer via Sarvam TTS, then transcribes it with chunking.
 *
 * Usage: node scripts/liveTestChunkedStt.js
 */
import fs from "fs/promises";
import os from "os";
import path from "path";
import {spawn} from "child_process";
import {fileURLToPath} from "url";
import dotenv from "dotenv";
import * as sarvamService from "../services/sarvam.service.js";
import {
  planChunkWindows,
  probeAudioDurationSec,
  transcribeWithSarvamChunked,
} from "../services/sarvam-stt-chunked.service.js";
import {transcribeAudioWithAI} from "../services/openai.service.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({path: path.join(__dirname, "..", ".env")});

const SHORT_PARAGRAPHS = [
  "Sure. In my last internship I built a REST API with Node and Express for a campus placement portal. We stored candidates in MongoDB, used JWT for auth, and added rate limiting so recruiters could not scrape profiles.",
  "The hardest part was search latency when filters stacked up. I added compound indexes, cached hot queries in Redis with a short TTL, and moved heavy report exports to a background job so the API stayed responsive during peak hours.",
  "If I were redesigning it, I would split read and write models earlier, add structured logging with request IDs, and put contract tests around the auth and application-status endpoints before we scaled to more colleges.",
  "I also practiced explaining trade-offs clearly. For example, Redis helped reads a lot, but we had to accept eventual consistency on cached filter counts and document that for the product team.",
];

const LONG_PARAGRAPHS = [
  ...SHORT_PARAGRAPHS,
  "On the behavioral side, I led a two person team when my mentor was out. I broke the sprint into milestones, unblocked a teammate on aggregation pipelines, and we still shipped the TPO dashboard on time.",
  "Looking ahead I want stronger observability with open telemetry traces, and load tests that simulate hundreds of concurrent students submitting applications during a placement drive.",
  "I also documented API contracts for the mobile team, added idempotency keys on apply endpoints, and kept a rollback plan for every migration that touched candidate profiles.",
];

const wantLong = process.argv.includes("--long");
const PARAGRAPHS = wantLong ? LONG_PARAGRAPHS : SHORT_PARAGRAPHS;

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {windowsHide: true});
    let stderr = "";
    child.stderr.on("data", (c) => {
      stderr += c.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `${command} failed (${code})`));
    });
  });
}

function wordSet(text) {
  return new Set(
    String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 3)
  );
}

function coverage(source, transcript) {
  const src = wordSet(source);
  const out = wordSet(transcript);
  if (!src.size) return 0;
  let hit = 0;
  for (const w of src) if (out.has(w)) hit += 1;
  return hit / src.size;
}

async function concatWavs(buffers, outPath) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "sns-live-stt-"));
  const listPath = path.join(dir, "list.txt");
  const parts = [];
  try {
    for (let i = 0; i < buffers.length; i += 1) {
      const p = path.join(dir, `part-${i}.wav`);
      await fs.writeFile(p, buffers[i]);
      parts.push(p);
    }
    await fs.writeFile(
      listPath,
      parts.map((p) => `file '${p.replace(/\\/g, "/")}'`).join("\n")
    );
    await run("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", outPath]);
  } finally {
    await fs.rm(dir, {recursive: true, force: true}).catch(() => {});
  }
}

async function main() {
  if (!sarvamService.isAvailable()) {
    throw new Error("SARVAM_API_KEY missing — cannot run live STT test");
  }

  console.log("1) Synthesizing long spoken answer with Sarvam TTS…");
  const clips = [];
  for (const [i, text] of PARAGRAPHS.entries()) {
    const buf = await sarvamService.textToSpeech(text, {
      speaker: "shubh",
      target_language_code: "en-IN",
      pace: 0.95,
    });
    clips.push(buf);
    console.log(`   clip ${i + 1}/${PARAGRAPHS.length}: ${(buf.length / 1024).toFixed(1)} KB`);
  }

  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), "sns-live-long-"));
  const longPath = path.join(outDir, "long-answer.wav");
  const shortPath = path.join(outDir, "short-answer.wav");
  await concatWavs(clips, longPath);
  await fs.writeFile(shortPath, clips[0]);

  const longBuf = await fs.readFile(longPath);
  const shortBuf = await fs.readFile(shortPath);
  const longDur = await probeAudioDurationSec(longBuf, ".wav");
  const shortDur = await probeAudioDurationSec(shortBuf, ".wav");
  const sourceText = PARAGRAPHS.join(" ");

  console.log(`2) Durations — short: ${shortDur?.toFixed(1)}s · long: ${longDur?.toFixed(1)}s`);
  if (!longDur || longDur <= 28) {
    throw new Error(`Long clip only ${longDur}s — need >28s to exercise chunking`);
  }

  const planned = planChunkWindows(longDur);
  console.log(`3) Planned ${planned.length} chunks:`, planned.map((w) => `${w.startSec}+${w.durationSec}s`).join(", "));

  console.log("4) Short path (single Sarvam call)…");
  const shortStarted = Date.now();
  const shortResult = await transcribeWithSarvamChunked(shortBuf, {
    filename: "short.wav",
    mimetype: "audio/wav",
    durationSeconds: shortDur,
    language_code: "en-IN",
  });
  const shortMs = Date.now() - shortStarted;

  console.log("5) Long path (chunked Sarvam)…");
  const longStarted = Date.now();
  const longResult = await transcribeWithSarvamChunked(longBuf, {
    filename: "long.wav",
    mimetype: "audio/wav",
    durationSeconds: longDur,
    language_code: "en-IN",
    whisperFallback: process.env.OPENAI_API_KEY
      ? (buffer, opts = {}) =>
          transcribeAudioWithAI(buffer, {
            filename: opts.filename || "chunk.wav",
            mimetype: opts.mimetype || "audio/wav",
          })
      : null,
  });
  const longMs = Date.now() - longStarted;

  const shortCov = coverage(PARAGRAPHS[0], shortResult.text);
  const longCov = coverage(sourceText, longResult.text);

  console.log("\n=== RESULTS ===");
  console.log(`short: provider=${shortResult.provider} chunks=${shortResult.chunkCount} ${shortMs}ms coverage=${(shortCov * 100).toFixed(1)}%`);
  console.log(`short text: ${shortResult.text.slice(0, 180)}…`);
  console.log(`long:  provider=${longResult.provider} chunks=${longResult.chunkCount} ${longMs}ms coverage=${(longCov * 100).toFixed(1)}%`);
  console.log(`long text:  ${longResult.text.slice(0, 280)}…`);
  if (longResult.chunks) {
    console.log("chunk providers:", longResult.chunks.map((c) => `#${c.index}:${c.provider}(${c.chars}c)`).join(" "));
  }

  const ok =
    shortResult.provider === "sarvam" &&
    shortResult.chunkCount === 1 &&
    shortCov >= 0.45 &&
    String(longResult.provider).startsWith("sarvam-chunked") &&
    longResult.chunkCount >= (wantLong ? 4 : 2) &&
    longCov >= 0.45 &&
    longResult.text.split(/\s+/).length > (wantLong ? 80 : 40);

  await fs.rm(outDir, {recursive: true, force: true}).catch(() => {});

  if (!ok) {
    console.error("\nFAILED live chunked STT checks");
    process.exit(1);
  }
  console.log("\nPASSED — long answers chunk through Sarvam and produce a usable transcript");
}

main().catch((err) => {
  console.error("Live test failed:", err.message);
  process.exit(1);
});
