import { parentPort, workerData } from "node:worker_threads";
import { inflateRawSync } from "node:zlib";
import { PDFExtract } from "pdf.js-extract";

const MAX_UNPACKED = 10 * 1024 * 1024; // for the whole file: a small Word file can unpack to gigabytes
let room = MAX_UNPACKED;
const MAX_PAGES = 10;

/** The files inside a Word document whose names match, unpacked. */
function unpack(file, wanted) {
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new Error("Not a Word document");
  const found = [];
  let entry = file.readUInt32LE(end + 16);
  for (let left = file.readUInt16LE(end + 10); left > 0; left -= 1) {
    const method = file.readUInt16LE(entry + 10);
    const size = file.readUInt32LE(entry + 20);
    const nameLength = file.readUInt16LE(entry + 28);
    const start = file.readUInt32LE(entry + 42);
    if (wanted.test(file.toString("utf8", entry + 46, entry + 46 + nameLength))) {
      const from = start + 30 + file.readUInt16LE(start + 26) + file.readUInt16LE(start + 28);
      const packed = file.subarray(from, from + size);
      const content = method === 0 ? packed : inflateRawSync(packed, { maxOutputLength: Math.max(room, 1) });
      room -= content.length;
      if (room <= 0) throw new Error("Too big when unpacked");
      found.push(content.toString("utf8"));
    }
    entry += 46 + nameLength + file.readUInt16LE(entry + 30) + file.readUInt16LE(entry + 32);
  }
  return found;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plainText = (xml) => xml
  .replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, "") // a second copy of each text box
  .replace(/<w:(tab|br|cr)\b[^>]*>|<\/w:tc>/g, " ")
  .replace(/<\/w:p>/g, "\n")
  .replace(/<[^>]+>/g, "")
  .replace(/&(amp|lt|gt|quot|apos);/g, (_, name) => ENTITIES[name]);

/** Words in the order the file holds them, which is how hiring software reads them, split into lines. */
function linesOf({ content }) {
  let text = "";
  let last = null;
  for (const item of content) {
    if (!item.str.trim()) continue;
    if (last) {
      const gap = item.x - (last.x + last.width);
      const size = Math.max(item.height, last.height, 4);
      const sameLine = Math.abs(item.y - last.y) < size / 2 && gap > -size && gap < size * 3; // a wider gap is another column
      text += sameLine ? (gap > size * 0.15 ? " " : "") : "\n";
    }
    text += item.str;
    last = item;
  }
  return text;
}

async function read({ bytes, isPdf }) {
  const file = Buffer.from(bytes);
  if (isPdf) {
    const { pages, pdfInfo } = await new PDFExtract().extractBuffer(file, { lastPage: MAX_PAGES, isEvalSupported: false });
    return { text: pages.map(linesOf).join("\n"), pages: pdfInfo?.numPages ?? pages.length, headerText: "" };
  }
  const [body] = unpack(file, /^word\/document\.xml$/);
  if (body === undefined) throw new Error("Not a Word document");
  const around = unpack(file, /^word\/(header|footer)\d*\.xml$/);
  return { text: plainText(body), pages: null, headerText: around.map(plainText).join("\n") };
}

read(workerData).then((result) => parentPort.postMessage(result));
