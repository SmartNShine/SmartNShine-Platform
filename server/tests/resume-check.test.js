import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { crc32, deflateRawSync } from "node:zlib";
import express from "express";
import PDFDocument from "pdfkit";

Object.assign(process.env, { JWT_SECRET: "resume-check-test-jwt-secret-000000000001", OPENAI_API_KEY: "test" });
const { checkResumeText } = await import("../services/resumeCheck.service.js");
const { default: atsRoutes } = await import("../routes/ats.routes.js");

const GOOD = `Asha Rao
asha.rao@mail.test | +91 98765 43210 | linkedin.com/in/asha
Summary
Final-year mechanical engineering student who designs and tests small machine parts, looking for a design role.
EDUCATION
B.Tech in Mechanical Engineering, SGGS Nanded, 2023 - 2027, CGPA 8.2
Technical Skills
SolidWorks, Ansys, AutoCAD, Python, MATLAB, GD&T, project planning
Projects
Bridge load model, 2026
Designed a steel footbridge in SolidWorks and tested it in Ansys for 12 load cases
Cut the weight by 18% while keeping the same safety factor
Low-cost water pump, 2025
Built a working hand pump with two classmates and measured the flow over 40 runs
Wrote the test report and presented it to a panel of five professors at the college fair
Internships
Design intern, Kirloskar Oil Engines, Pune, June 2026 to July 2026
Prepared drawings for brackets and checked them against the workshop's tolerance list
Recorded defects on the assembly line and grouped them by cause for the weekly review meeting
Certificates
NPTEL Finite Element Method, 2026`;
const failed = (resume) => checkResumeText(resume).checks.filter(({ ok }) => !ok).map(({ id }) => id);

test("a clear resume passes every check", () => {
  assert.deepEqual(failed({ text: GOOD, pages: 1 }), []);
  for (const [from, to] of [
    ["EDUCATION", "E D U C AT I O N"], ["EDUCATION", "Academic Qualifications:"], ["Technical Skills", "TECHNICAL & METHODOLOGICAL SKILLS"],
    ["Technical Skills\n", "Technical Skills: "], ["Projects", "ACADEMIC PROJECTS"], ["Projects", "03 PROJECTS"], ["Technical Skills", "<TechnicalSkills /> // STACK & TOOLING"],
  ]) {
    assert.deepEqual(failed({ text: GOOD.replace(from, to), pages: 2 }), [], to);
  }
});

test("each problem is named, with advice", () => {
  const change = (from, to) => ({ text: GOOD.replaceAll(from, to), pages: 1 });
  assert.deepEqual(failed(change("asha.rao@mail.test", "")), ["email"]);
  assert.deepEqual(failed(change("+91 98765 43210", "2019 - 2023, 2015 - 2019")), ["phone"], "years aren't a phone number");
  assert.deepEqual(failed(change(/Projects\n|Internships\n/g, "")), ["work", "results"]);
  assert.deepEqual(failed(change("EDUCATION", "Studies so far")), ["education"]);
  assert.deepEqual(failed(change("Technical Skills", "")), ["skills"]);
  assert.deepEqual(failed(change(/20\d\d/g, "")), ["dates"]);
  assert.deepEqual(failed(change(/for 12 load cases|by 18%|over 40 runs/g, "")), ["results"]);
  assert.deepEqual(failed(change("Designed a steel", "Responsible for a steel")), ["wording"]);
  assert.deepEqual(failed(change("linkedin.com/in/asha", "")), ["link"]);
  assert.deepEqual(failed(change("Certificates", "Father's Name: Ramesh\nMarital status: Single\nCertificates")), ["personal"]);
  assert.deepEqual(failed({ text: GOOD, pages: 4 }), ["length"]);
  const inHeader = checkResumeText({ ...change("asha.rao@mail.test", ""), headerText: "asha.rao@mail.test" });
  assert.match(inHeader.checks.find(({ id }) => id === "email").title, /in the page header/);
  for (const check of checkResumeText({ text: "word ".repeat(60) }).checks) assert.ok(check.ok || check.advice, check.id);
});

test("awkward text doesn't slow the checks down", () => {
  const start = Date.now();
  for (const piece of ["a", "a.", "9", "9 ", "+91 ", "@", "1 x"]) checkResumeText({ text: piece.repeat(200_000) });
  assert.ok(Date.now() - start < 3000);
});

/** A minimal Word file, which is a zip. */
function docx(files) {
  const parts = [];
  const index = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content);
    const packed = deflateRawSync(data);
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(8, 4);
    common.writeUInt32LE(crc32 ? crc32(data) : 0, 10);
    common.writeUInt32LE(packed.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), common, Buffer.from(name), packed]);
    const entry = Buffer.alloc(14);
    entry.writeUInt32LE(offset, 10);
    index.push(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), common, entry, Buffer.from(name)]));
    parts.push(local);
    offset += local.length;
  }
  const directory = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(index.length, 8);
  end.writeUInt16LE(index.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}
const paragraphs = (text) => text.split("\n").map((line) => `<w:p><w:r><w:t>${line.replaceAll("&", "&amp;")}</w:t></w:r></w:p>`).join("");

async function pdf(text, options = {}) {
  const document = new PDFDocument(options);
  const chunks = [];
  document.on("data", (chunk) => chunks.push(chunk));
  const ready = once(document, "end");
  document.fontSize(10).text(text);
  document.end();
  await ready;
  return Buffer.concat(chunks);
}

test("anyone can check a file without an account", async (t) => {
  t.mock.method(console, "log", () => {});
  t.mock.method(console, "warn", () => {});
  const app = express();
  app.use("/api/ats", atsRoutes);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const check = async (content, name = "resume.pdf") => {
    const body = new FormData();
    if (content) body.set("resume", new Blob([content]), name);
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/ats/quick-check`, { method: "POST", body });
    return { status: response.status, data: await response.json() };
  };
  const wrong = (data) => data.checks.filter(({ ok }) => !ok).map(({ id }) => id);

  const good = await pdf(GOOD);
  const read = await check(good);
  assert.equal(read.status, 200, JSON.stringify(read.data));
  assert.deepEqual(wrong(read.data), []);

  const word = await check(docx({ "word/document.xml": paragraphs(GOOD), "word/styles.xml": "x" }), "resume.docx");
  assert.equal(word.status, 200, JSON.stringify(word.data));
  assert.deepEqual(wrong(word.data), []);
  const header = await check(docx({
    "word/header1.xml": paragraphs("asha.rao@mail.test"),
    "word/document.xml": paragraphs(GOOD.replace("asha.rao@mail.test", "")),
  }));
  assert.match(header.data.checks.find(({ id }) => id === "email").title, /page header/);

  const long = await check(await pdf(`${GOOD}\n\n`.repeat(30)));
  assert.match(long.data.checks.find(({ id }) => id === "length").title, /^It is 1\d pages long$/);
  assert.deepEqual((await check(await pdf(" "))).data, { readable: false, checks: [] }, "a scan has no words");
  const refused = [
    await check(null),
    await check("just text"),
    await check(Buffer.concat([good, Buffer.alloc(5 * 1024 * 1024)])),
  ];
  assert.deepEqual(refused.map(({ status }) => status), [400, 400, 400]);
  const unreadable = [
    await check(await pdf(GOOD, { userPassword: "secret" })),
    await check("%PDF-1.4 broken"),
    await check(docx({ "xl/workbook.xml": "a spreadsheet" })),
    await check(docx({ "word/document.xml": Buffer.alloc(40 * 1024 * 1024) })), // packs to about 40 KB
  ];
  const headers = Array.from({ length: 20 }, (_, index) => [`word/header${index}.xml`, Buffer.alloc(1024 * 1024)]);
  unreadable.push(await check(docx({ "word/document.xml": paragraphs(GOOD), ...Object.fromEntries(headers) }))); // each part is small enough
  assert.deepEqual(unreadable.map(({ status }) => status), [422, 422, 422, 422, 422]);

  // A class checking at the same time waits its turn, and broken files don't use up the places.
  const many = await Promise.all(Array.from({ length: 12 }, (_, index) => check(index % 3 ? good : "%PDF-1.4 broken")));
  assert.deepEqual(many.map(({ status }) => status), many.map((_, index) => (index % 3 ? 200 : 422)));
});
