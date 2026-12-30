import test from "node:test";
import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
import {
  CHUNK_SEC,
  OVERLAP_SEC,
  SARVAM_SYNC_MAX_SEC,
  joinOverlappingTranscripts,
  mergeTwoTranscripts,
  extractAudioChunk,
  planChunkWindows,
  resolveFfmpegPath,
  transcribeWithSarvamChunked,
} from "../services/sarvam-stt-chunked.service.js";

test("short audio stays as a single window under the Sarvam sync cap", () => {
  const windows = planChunkWindows(20);
  assert.equal(windows.length, 1);
  assert.deepEqual(windows[0], {index: 0, startSec: 0, durationSec: 20});
});

test("long audio is split into ≤25s windows with 1s overlap steps", () => {
  const windows = planChunkWindows(90);
  assert.ok(windows.length >= 4);
  assert.equal(windows[0].startSec, 0);
  assert.equal(windows[0].durationSec, CHUNK_SEC);

  for (let i = 1; i < windows.length; i += 1) {
    const prev = windows[i - 1];
    const cur = windows[i];
    assert.ok(cur.durationSec <= CHUNK_SEC + 0.001);
    // Next window starts before previous ends (overlap)
    assert.ok(cur.startSec < prev.startSec + prev.durationSec);
    assert.ok(
      Math.abs(cur.startSec - (prev.startSec + (CHUNK_SEC - OVERLAP_SEC))) < 0.05
      || i === windows.length - 1
    );
  }

  const last = windows.at(-1);
  assert.ok(last.startSec + last.durationSec >= 90 - 0.05);
});

test("2–3 minute answers fit within a small number of parallel chunks", () => {
  assert.ok(planChunkWindows(120).length <= 6);
  assert.ok(planChunkWindows(180).length <= 8);
  assert.ok(SARVAM_SYNC_MAX_SEC > CHUNK_SEC - OVERLAP_SEC);
});

test("mergeTwoTranscripts drops duplicated overlap words", () => {
  const merged = mergeTwoTranscripts(
    "I built a REST API with Express and JWT",
    "with Express and JWT for our campus project"
  );
  assert.equal(merged, "I built a REST API with Express and JWT for our campus project");
});

test("joinOverlappingTranscripts stitches multiple chunk texts", () => {
  const text = joinOverlappingTranscripts([
    "First I designed the schema",
    "designed the schema then wrote the indexes",
    "wrote the indexes and measured query latency",
  ]);
  assert.equal(
    text,
    "First I designed the schema then wrote the indexes and measured query latency"
  );
});

test("joinOverlappingTranscripts ignores empty chunks", () => {
  assert.equal(joinOverlappingTranscripts(["hello there", "", "there world"]), "hello there world");
});

test("transcribeWithSarvamChunked uses one Sarvam call for short audio", async () => {
  const calls = [];
  const result = await transcribeWithSarvamChunked(Buffer.from("fake-audio"), {
    filename: "a.webm",
    mimetype: "audio/webm",
    durationSeconds: 18,
    speechToText: async (buf, opts) => {
      calls.push({bytes: buf.length, opts});
      return {text: "short answer", language: "en-IN", languageProbability: 0.9};
    },
    probeDuration: async () => 18,
    extractChunk: async () => {
      throw new Error("should not chunk short audio");
    },
  });

  assert.equal(calls.length, 1);
  assert.equal(result.provider, "sarvam");
  assert.equal(result.chunkCount, 1);
  assert.equal(result.text, "short answer");
});

test("transcribeWithSarvamChunked chunks long audio and joins in order", async () => {
  const extractCalls = [];
  const sttCalls = [];

  const result = await transcribeWithSarvamChunked(Buffer.from("long-audio-bytes"), {
    filename: "answer.webm",
    mimetype: "audio/webm",
    durationSeconds: 70,
    extractChunk: async (_buf, window) => {
      extractCalls.push(window);
      return Buffer.from(`chunk-${window.index}`);
    },
    speechToText: async (buf, opts) => {
      sttCalls.push({name: opts.filename, textHint: buf.toString()});
      const map = {
        "chunk-0": "I used Redis for caching hot keys",
        "chunk-1": "caching hot keys and then added a TTL",
        "chunk-2": "added a TTL so memory stayed bounded",
      };
      return {text: map[buf.toString()], language: "en-IN"};
    },
  });

  assert.ok(extractCalls.length >= 3);
  assert.equal(sttCalls.length, extractCalls.length);
  assert.equal(result.provider, "sarvam-chunked");
  assert.equal(result.chunkCount, extractCalls.length);
  assert.equal(
    result.text,
    "I used Redis for caching hot keys and then added a TTL so memory stayed bounded"
  );
  // Parallel calls still reassemble by index order
  assert.deepEqual(
    extractCalls.map((w) => w.index),
    extractCalls.map((w) => w.index).sort((a, b) => a - b)
  );
});

test("failed chunk falls back to Whisper while keeping Sarvam chunks", async () => {
  const result = await transcribeWithSarvamChunked(Buffer.from("long"), {
    filename: "answer.webm",
    mimetype: "audio/webm",
    durationSeconds: 55,
    extractChunk: async (_buf, window) => Buffer.from(`c${window.index}`),
    speechToText: async (buf) => {
      if (buf.toString() === "c1") throw new Error("sarvam timeout");
      return {text: buf.toString() === "c0" ? "alpha beta gamma" : "gamma delta", language: "en-IN"};
    },
    whisperFallback: async (buf) => {
      assert.equal(buf.toString(), "c1");
      return "beta gamma delta";
    },
  });

  assert.equal(result.provider, "sarvam-chunked+whisper");
  assert.equal(result.text, "alpha beta gamma delta");
  assert.ok(result.chunks.some((c) => c.provider === "openai-whisper"));
});

test("answers are split with the bundled ffmpeg when the host has none", async (t) => {
  const ffmpeg = await resolveFfmpegPath();
  if (!existsSync(ffmpeg)) return t.skip("ffmpeg-static is not installed");

  // 3s of 16 kHz mono silence.
  const wav = Buffer.alloc(44 + 96000);
  wav.write("RIFF", 0); wav.writeUInt32LE(36 + 96000, 4); wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write("data", 36); wav.writeUInt32LE(96000, 40);

  const path = process.env.PATH;
  process.env.PATH = "/nonexistent";
  try {
    const chunk = await extractAudioChunk(wav, {startSec: 1, durationSec: 1, inputExt: ".wav"});
    assert.ok(Math.abs(chunk.length - 32000) < 1000, `one second of audio, got ${chunk.length} bytes`);
  } finally {
    process.env.PATH = path;
  }
});

test("ffmpeg ships with the server", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.ok(pkg.optionalDependencies["ffmpeg-static"]);
});
