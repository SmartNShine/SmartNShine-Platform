/**
 * Chunked Sarvam STT for long interview answers (Phase 5).
 *
 * Sarvam sync STT is reliable up to ~28s. Answers of 2–3 min are split with
 * ffmpeg into ≤25s windows (1s overlap), transcribed in parallel, then joined
 * with overlap-word dedupe. Failed chunks fall back to Whisper when provided.
 */

import fs from "fs/promises";
import os from "os";
import path from "path";
import {spawn} from "child_process";
import {createRequire} from "module";
import * as sarvamService from "./sarvam.service.js";

export const SARVAM_SYNC_MAX_SEC = 28;
export const CHUNK_SEC = 25;
export const OVERLAP_SEC = 1;
export const MAX_JOIN_OVERLAP_WORDS = 20;

const EXT_BY_MIME = {
  "audio/webm": ".webm",
  "audio/ogg": ".ogg",
  "audio/mpeg": ".mp3",
  "audio/mp3": ".mp3",
  "audio/wav": ".wav",
  "audio/wave": ".wav",
  "audio/x-wav": ".wav",
  "audio/mp4": ".m4a",
  "audio/m4a": ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/flac": ".flac",
};

/**
 * Plan time windows for a long clip.
 * @param {number} durationSec
 * @param {{ chunkSec?: number, overlapSec?: number }} [opts]
 * @returns {{ index: number, startSec: number, durationSec: number }[]}
 */
export function planChunkWindows(durationSec, opts = {}) {
  const chunkSec = opts.chunkSec ?? CHUNK_SEC;
  const overlapSec = opts.overlapSec ?? OVERLAP_SEC;
  const total = Number(durationSec);

  if (!Number.isFinite(total) || total <= 0) {
    return [{index: 0, startSec: 0, durationSec: chunkSec}];
  }
  if (total <= SARVAM_SYNC_MAX_SEC) {
    return [{index: 0, startSec: 0, durationSec: total}];
  }

  const step = Math.max(0.5, chunkSec - overlapSec);
  const windows = [];
  let start = 0;
  let index = 0;

  while (start < total - 0.05) {
    const remaining = total - start;
    const duration = Math.min(chunkSec, remaining);
    windows.push({
      index,
      startSec: roundMs(start),
      durationSec: roundMs(duration),
    });
    if (start + duration >= total - 0.05) break;
    start += step;
    index += 1;
    if (index > 40) break; // hard cap (~15+ min)
  }

  return windows;
}

/**
 * Merge consecutive transcripts, dropping duplicated overlap words.
 * @param {string[]} parts
 * @param {number} [maxOverlapWords]
 */
export function joinOverlappingTranscripts(parts, maxOverlapWords = MAX_JOIN_OVERLAP_WORDS) {
  const cleaned = (parts || []).map((p) => String(p || "").trim()).filter(Boolean);
  if (!cleaned.length) return "";

  let result = cleaned[0];
  for (let i = 1; i < cleaned.length; i += 1) {
    result = mergeTwoTranscripts(result, cleaned[i], maxOverlapWords);
  }
  return result.replace(/\s+/g, " ").trim();
}

export function mergeTwoTranscripts(left, right, maxOverlapWords = MAX_JOIN_OVERLAP_WORDS) {
  const a = String(left || "").trim();
  const b = String(right || "").trim();
  if (!a) return b;
  if (!b) return a;

  const aWords = a.split(/\s+/);
  const bWords = b.split(/\s+/);
  const max = Math.min(maxOverlapWords, aWords.length, bWords.length);

  for (let n = max; n >= 1; n -= 1) {
    const suffix = aWords.slice(-n).join(" ").toLowerCase();
    const prefix = bWords.slice(0, n).join(" ").toLowerCase();
    if (suffix === prefix) {
      return [...aWords, ...bWords.slice(n)].join(" ");
    }
  }

  return `${a} ${b}`;
}

/**
 * Probe media duration in seconds via ffprobe. Returns null if unavailable.
 */
export async function probeAudioDurationSec(buffer, extension = ".webm") {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "sns-stt-"));
  const inputPath = path.join(dir, `input${normalizeExt(extension)}`);
  try {
    await fs.writeFile(inputPath, buffer);
    const {stdout} = await runCommand("ffprobe", [
      "-v", "error",
      "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1",
      inputPath,
    ]);
    const value = Number.parseFloat(String(stdout).trim());
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  } finally {
    await fs.rm(dir, {recursive: true, force: true}).catch(() => {});
  }
}

let ffmpegPath = null;

/**
 * The ffmpeg to run: FFMPEG_PATH, then the copy bundled with the app (Azure has
 * none installed), then whatever is on PATH.
 */
export function resolveFfmpegPath() {
  ffmpegPath ??= (async () => {
    if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
    try {
      const bundled = createRequire(import.meta.url)("ffmpeg-static");
      // A zip deploy can drop the executable bit.
      await fs.access(bundled, fs.constants.X_OK).catch(() => fs.chmod(bundled, 0o755));
      return bundled;
    } catch {
      return "ffmpeg";
    }
  })();
  return ffmpegPath;
}

/**
 * Extract one time window as a WAV buffer (stable for Sarvam).
 */
export async function extractAudioChunk(buffer, {startSec, durationSec, inputExt = ".webm"}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "sns-stt-chunk-"));
  const inputPath = path.join(dir, `input${normalizeExt(inputExt)}`);
  const outputPath = path.join(dir, "chunk.wav");
  try {
    await fs.writeFile(inputPath, buffer);
    await runCommand(await resolveFfmpegPath(), [
      "-y",
      "-loglevel", "error",
      "-ss", String(startSec),
      "-t", String(durationSec),
      "-i", inputPath,
      "-ac", "1",
      "-ar", "16000",
      outputPath,
    ]);
    return await fs.readFile(outputPath);
  } finally {
    await fs.rm(dir, {recursive: true, force: true}).catch(() => {});
  }
}

/**
 * Transcribe audio with Sarvam, chunking when longer than the sync limit.
 *
 * @param {Buffer} audioBuffer
 * @param {object} options
 * @param {string} [options.filename]
 * @param {string} [options.mimetype]
 * @param {number|null} [options.durationSeconds]
 * @param {string} [options.language_code]
 * @param {(buf: Buffer, opts: object) => Promise<{text?: string, language?: string, languageProbability?: number|null}>} [options.speechToText]
 * @param {(buf: Buffer, opts: object) => Promise<string>} [options.whisperFallback]
 * @param {(buf: Buffer, ext: string) => Promise<number|null>} [options.probeDuration]
 * @param {(buf: Buffer, window: object) => Promise<Buffer>} [options.extractChunk]
 */
export async function transcribeWithSarvamChunked(audioBuffer, options = {}) {
  if (!audioBuffer?.length) {
    throw new Error("Audio data is required for transcription");
  }

  const speechToText = options.speechToText || sarvamService.speechToText.bind(sarvamService);
  const whisperFallback = options.whisperFallback || null;
  const probeDuration = options.probeDuration || probeAudioDurationSec;
  const extractChunk = options.extractChunk || ((buf, window) =>
    extractAudioChunk(buf, {
      startSec: window.startSec,
      durationSec: window.durationSec,
      inputExt: extensionFrom(options.filename, options.mimetype),
    }));

  const filename = options.filename || "audio.webm";
  const mimetype = options.mimetype || "audio/webm";
  const languageCode = sarvamService.normalizeSttLanguage?.(options.language_code) || options.language_code;

  let duration = Number(options.durationSeconds);
  if (!Number.isFinite(duration) || duration <= 0) {
    duration = await probeDuration(audioBuffer, extensionFrom(filename, mimetype));
  }

  const needsChunking = Number.isFinite(duration) && duration > SARVAM_SYNC_MAX_SEC;

  if (!needsChunking) {
    try {
      const result = await speechToText(audioBuffer, {
        filename,
        mimetype,
        language_code: languageCode,
        mode: "transcribe",
      });
      const text = result?.text?.trim();
      if (text) {
        return {
          text,
          language: result.language || "unknown",
          languageProbability: result.languageProbability ?? null,
          provider: "sarvam",
          chunkCount: 1,
          durationSeconds: duration ?? null,
        };
      }
    } catch (error) {
      if (!whisperFallback) throw error;
      const raw = await whisperFallback(audioBuffer, {filename, mimetype});
      const text = String(raw || "").trim();
      if (!text) throw error;
      return {
        text,
        language: "unknown",
        languageProbability: null,
        provider: "openai-whisper",
        chunkCount: 1,
        durationSeconds: duration ?? null,
      };
    }
  }

  const windows = planChunkWindows(duration);
  console.log(
    `🎧 [Sarvam STT chunked] ${duration.toFixed(1)}s → ${windows.length} chunk(s) (${CHUNK_SEC}s / ${OVERLAP_SEC}s overlap)`
  );

  const chunkResults = await Promise.all(
    windows.map(async (window) => {
      const chunkBuffer = await extractChunk(audioBuffer, window);
      const chunkName = `chunk-${window.index}.wav`;
      try {
        const result = await speechToText(chunkBuffer, {
          filename: chunkName,
          mimetype: "audio/wav",
          language_code: languageCode,
          mode: "transcribe",
        });
        return {
          index: window.index,
          text: result?.text?.trim() || "",
          language: result?.language || null,
          languageProbability: result?.languageProbability ?? null,
          provider: "sarvam",
        };
      } catch (error) {
        console.warn(
          `⚠️ [Sarvam STT chunked] chunk ${window.index} failed (${window.startSec}s+${window.durationSec}s):`,
          error.message
        );
        if (!whisperFallback) throw error;
        const raw = await whisperFallback(chunkBuffer, {
          filename: chunkName,
          mimetype: "audio/wav",
        });
        const text = String(raw || "").trim();
        if (!text) throw error;
        return {
          index: window.index,
          text,
          language: null,
          languageProbability: null,
          provider: "openai-whisper",
        };
      }
    })
  );

  chunkResults.sort((a, b) => a.index - b.index);
  const text = joinOverlappingTranscripts(chunkResults.map((c) => c.text));
  if (!text) {
    throw new Error("Chunked Sarvam STT produced an empty transcript");
  }

  const languages = chunkResults.map((c) => c.language).filter(Boolean);
  const language = languages[0] || "unknown";
  const usedWhisper = chunkResults.some((c) => c.provider === "openai-whisper");

  return {
    text,
    language,
    languageProbability: chunkResults.find((c) => c.languageProbability != null)?.languageProbability ?? null,
    provider: usedWhisper ? "sarvam-chunked+whisper" : "sarvam-chunked",
    chunkCount: windows.length,
    durationSeconds: duration,
    chunks: chunkResults.map((c) => ({
      index: c.index,
      provider: c.provider,
      chars: c.text.length,
    })),
  };
}

function extensionFrom(filename = "", mimetype = "") {
  const fromName = path.extname(filename || "");
  if (fromName) return normalizeExt(fromName);
  return EXT_BY_MIME[mimetype] || ".webm";
}

function normalizeExt(ext) {
  const value = String(ext || ".webm").toLowerCase();
  return value.startsWith(".") ? value : `.${value}`;
}

function roundMs(value) {
  return Math.round(value * 1000) / 1000;
}

function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {windowsHide: true});
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve({stdout, stderr});
      else reject(new Error(stderr.trim() || `${command} exited with code ${code}`));
    });
  });
}

export default {
  SARVAM_SYNC_MAX_SEC,
  CHUNK_SEC,
  OVERLAP_SEC,
  planChunkWindows,
  joinOverlappingTranscripts,
  mergeTwoTranscripts,
  probeAudioDurationSec,
  resolveFfmpegPath,
  extractAudioChunk,
  transcribeWithSarvamChunked,
};
