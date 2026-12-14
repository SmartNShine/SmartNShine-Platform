/**
 * Pre-record studio (non-interviewer) cues with a female Sarvam voice.
 *
 * Source of truth: client/src/components/interview/studioCues.js
 * Output:          client/public/audio/interview/cues/<cueId>.mp3 + manifest.json
 *
 * Usage (from server/):
 *   npm run interview:studio-cues
 *   npm run interview:studio-cues -- --force
 *
 * Requires SARVAM_API_KEY in server/.env and ffmpeg on PATH.
 */

import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import * as sarvamService from "../services/sarvam.service.js";
import {
  STUDIO_CUE_VOICE,
  STUDIO_CUES,
} from "../../client/src/components/interview/studioCues.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outputDir = path.resolve(__dirname, "../../client/public/audio/interview/cues");
const manifestPath = path.join(outputDir, "manifest.json");
const force = process.argv.includes("--force");

const hashText = (text) =>
  crypto.createHash("sha1").update(`${STUDIO_CUE_VOICE}:${text}`).digest("hex").slice(0, 12);

function toMp3(wavBuffer, outputPath) {
  const tempWav = path.join(os.tmpdir(), `studio-cue-${process.pid}-${Date.now()}.wav`);
  fs.writeFileSync(tempWav, wavBuffer);
  try {
    const result = spawnSync("ffmpeg", [
      "-y", "-loglevel", "error", "-i", tempWav, "-ac", "1", "-b:a", "64k", outputPath,
    ]);
    if (result.status !== 0) throw new Error(result.stderr?.toString() || "ffmpeg failed");
  } finally {
    fs.rmSync(tempWav, { force: true });
  }
}

async function main() {
  if (!sarvamService.isAvailable()) throw new Error("SARVAM_API_KEY is not configured");
  if (spawnSync("ffmpeg", ["-version"]).status !== 0) throw new Error("ffmpeg is not installed");

  fs.mkdirSync(outputDir, { recursive: true });
  const manifest = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, "utf8"))
    : { voice: STUDIO_CUE_VOICE, clips: {} };

  let recorded = 0;
  let characters = 0;
  for (const [cueId, text] of Object.entries(STUDIO_CUES)) {
    const file = `${cueId}.mp3`;
    const hash = hashText(text);
    if (!force && manifest.clips[cueId]?.hash === hash && fs.existsSync(path.join(outputDir, file))) {
      continue;
    }

    const wav = await sarvamService.textToSpeech(text, {
      speaker: STUDIO_CUE_VOICE,
      language: "en-IN",
      // Slightly slower + warmer for a calm studio assistant tone.
      pace: 0.88,
      temperature: 0.55,
    });
    toMp3(wav, path.join(outputDir, file));
    manifest.clips[cueId] = { file, text, hash, voice: STUDIO_CUE_VOICE };
    recorded++;
    characters += text.length;
    console.log(`🎙️  ${cueId} (${STUDIO_CUE_VOICE}): "${text}"`);
  }

  for (const cueId of Object.keys(manifest.clips)) {
    if (!(cueId in STUDIO_CUES)) {
      fs.rmSync(path.join(outputDir, manifest.clips[cueId].file), { force: true });
      delete manifest.clips[cueId];
      console.log(`🗑️  removed stale cue ${cueId}`);
    }
  }

  manifest.voice = STUDIO_CUE_VOICE;
  manifest.generatedAt = new Date().toISOString();
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(
    `✅ ${recorded} studio cue(s) recorded (${characters} TTS characters) → ${path.relative(process.cwd(), outputDir)}`
  );
}

main().catch((error) => {
  console.error("❌ Studio cue generation failed:", error.message);
  process.exit(1);
});
