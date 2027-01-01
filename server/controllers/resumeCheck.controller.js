import multer from "multer";
import { checkResumeFile } from "../services/resumeCheck.service.js";
import logger from "../utils/logger.js";

const WRONG_FILE = "Choose one PDF or Word (DOCX) file, up to 5 MB.";

/** What the file really is, from its first bytes: the name and type are whatever the sender says. */
function typeOf(buffer) {
  if (buffer.subarray(0, 1024).includes("%PDF-")) return "application/pdf";
  return buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 3, 4])) ? "docx" : null;
}

const receive = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 } }).single("resume");

export const receiveResume = (req, res, next) =>
  receive(req, res, (error) => (error || !req.file ? res.status(400).json({ error: WRONG_FILE }) : next()));

/** POST /api/ats/quick-check: open to everyone. The file stays in memory and is dropped after the answer. */
export async function quickCheck(req, res) {
  const mimetype = typeOf(req.file.buffer);
  if (!mimetype) return res.status(400).json({ error: WRONG_FILE });
  try {
    res.json(await checkResumeFile({ buffer: req.file.buffer, mimetype }));
  } catch (error) {
    if (error.code === "BUSY") return res.status(503).json({ error: "Many people are checking right now. Please try again in a minute." });
    logger.warn?.("Resume check could not read a file", { reason: error.message, type: mimetype }, "ATS");
    res.status(422).json({ error: "We couldn't open this file. It may have a password or be damaged. Save it again as a PDF and try once more." });
  }
}
