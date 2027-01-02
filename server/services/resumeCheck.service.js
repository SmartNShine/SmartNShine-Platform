import { Worker } from "node:worker_threads";

const READER = new URL("../workers/readResumeFile.worker.js", import.meta.url);
const TIME_LIMIT = 10_000;
const AT_ONCE = 2;
const MAX_WAITING = 40; // a class checking together waits a moment instead of being refused
const MAX_TEXT = 60_000;

let running = 0;
const waiting = [];

/** Reads the words in a file on its own thread, so a broken or hostile file can't hold up the site. */
async function readFile(file) {
  if (running >= AT_ONCE) {
    if (waiting.length >= MAX_WAITING) throw Object.assign(new Error("Too many files at once"), { code: "BUSY" });
    await new Promise((start) => waiting.push(start)); // the finished reader hands its place over
  } else {
    running += 1;
  }
  try {
    return await new Promise((resolve, reject) => {
      const worker = new Worker(READER, {
        workerData: { bytes: file.buffer, isPdf: file.mimetype === "application/pdf" },
        resourceLimits: { maxOldGenerationSizeMb: 256 },
        stdout: true, // the PDF library prints warnings for untidy files
        stderr: true,
        env: {}, // the file never gets near our keys
      });
      const timer = setTimeout(() => {
        worker.terminate();
        reject(new Error("Took too long to read"));
      }, TIME_LIMIT);
      worker.once("message", (result) => {
        resolve(result);
        worker.terminate();
      });
      worker.once("error", reject);
      worker.once("exit", () => {
        clearTimeout(timer);
        reject(new Error("The reader stopped early")); // ignored when it has already answered
      });
    });
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running -= 1;
  }
}

const EMAIL = /[\w.+-]{1,64}@[\w-]{1,63}\.[a-z]{2,}/i;
const PHONE = /(?:^|[^\d])(?:[6-9]\d{4}[ -]?\d{5}|\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}|\+\d{1,3}[ -]?\d{2,5}(?:[ -]?\d{2,5}){1,3})(?!\d)/;
const LINK = /linkedin\.com|github\.com|behance\.net|smartnshine\.in\/u\/|\b(?:linkedin|github|portfolio)\b/i;
const YEAR = /\b(?:19|20)\d{2}\b/g;
const WEAK = /\b(?:responsible for|worked on|helped (?:with|in|to)|involved in|duties included|hard[- ]?working|team player|quick learner)\b/gi;
const PERSONAL = /\b(?:date of birth|d\.?o\.?b\.? ?[:-]|father'?s name|mother'?s name|marital status|(?:religion|caste|nationality|gender) ?[:-])/gi;

// Matched against a heading's letters alone, in this order: "Academic projects" is work, not education.
const HEADINGS = [
  ["work", /experience|internship|employment|projects|^project$|workhistory|careerhistory|initiatives|casestudies/],
  ["education", /education|academic|qualification/],
  ["skills", /skill|competenc|techstack|toolkit|^(?:core)?technologies$/],
  ["other", /summary|profile|objective|aboutme|certificat|achievement|award|honou?rs|languages|hobbies|interests|publications|activities|curricular|declaration|references|strengths|personaldetails/],
];
const NOT_RESULTS = /c?gpa|percentage|marks|\b(?:ssc|hsc|cbse|icse|board)\b/i;

/** Which section a line starts, if it is a heading: a few words, in capitals or on their own, without figures. */
function headingOf(line) {
  const [label] = line.replace(/^\d{1,2}[.)]? /, "").split("//"); // "2. Projects"
  const letters = label.replace(/[^a-z]/gi, "");
  if (!letters || letters.length > 45 || /\d|[.,;]$|@/.test(label)) return null;
  const capitals = letters === letters.toUpperCase();
  if (!capitals && (!/^[^a-z]*[A-Z]/.test(label) || label.split(" ").filter((word) => /[a-z]/i.test(word)).length > 3)) return null;
  return HEADINGS.find(([, pattern]) => pattern.test(letters.toLowerCase()))?.[0] ?? null;
}

/** Whether a line about someone's work says how many, how much or how fast. Dates and marks don't count. */
function hasResult(line) {
  const rest = line.replace(YEAR, "");
  return rest.length >= 20 && !EMAIL.test(rest) && !PHONE.test(rest) && !NOT_RESULTS.test(rest) &&
    /\d ?%|\b\d{2,}|\b\d+(?:\.\d+)? ?(?:x|k|lakh|crore|hours?|days?|weeks?|months?|people|users|students|members)\b/i.test(rest);
}

/** The checks for a resume's words. Each one is a plain rule that the page can explain. */
export function checkResumeText({ text, pages = null, headerText = "" }) {
  const lines = text.slice(0, MAX_TEXT).split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  const body = lines.join("\n");
  const words = body.split(/\s+/).filter(Boolean).length;
  if (body.replace(/\s/g, "").length < 100) return { readable: false, checks: [] };

  const sections = new Set();
  let section = null;
  let results = 0;
  for (const line of lines) {
    const inline = /^(?:[a-z]+ ){0,2}(skills|education) ?:/i.exec(line); // "Skills: Python, SQL" on one line
    if (inline) sections.add(inline[1].toLowerCase());
    const heading = inline ? null : headingOf(line);
    if (heading) {
      section = heading;
      sections.add(heading);
    } else if (section && !["education", "skills"].includes(section) && hasResult(line)) {
      results += 1;
    }
  }
  const found = (pattern) => [...new Set((body.match(pattern) || []).map((match) => match.toLowerCase().replace(/ ?[:-]$/, "")))];
  const weak = found(WEAK);
  const personal = found(PERSONAL);
  const quoted = (list) => list.slice(0, 3).map((item) => `"${item}"`).join(", ");

  const contact = (name, pattern, missing) => {
    if (pattern.test(body)) return { ok: true, title: `Your ${name} can be read` };
    return pattern.test(headerText)
      ? { title: `Your ${name} is in the page header`, advice: "Some hiring systems skip headers and footers. Move it into the main page, under your name." }
      : { title: `We couldn't find your ${name}`, advice: missing };
  };
  const tooLong = pages ? pages > 2 : words > 1100;
  const length = words < 150
    ? { title: `It is very short, about ${words} words`, advice: "Add a project, an internship or coursework, with one or two points about what you did." }
    : tooLong
      ? { title: pages ? `It is ${pages} pages long` : `It is long, about ${words} words`, advice: "Keep it to one page if you are a student or new graduate, and two at most. Cut the oldest and least relevant parts." }
      : { ok: true, title: pages ? `It is ${pages === 1 ? "one page" : "two pages"} long` : "The length is about right" };

  const checks = [
    { id: "text", ok: true, title: "The words in your file can be read" },
    { id: "email", ...contact("email address", EMAIL, "Write it as text under your name, not inside a picture.") },
    { id: "phone", ...contact("phone number", PHONE, "Write it as text under your name, like +91 98765 43210.") },
    { id: "work", ...(sections.has("work")
      ? { ok: true, title: "There is a projects or experience section" }
      : { title: "We couldn't find a projects or experience section", advice: 'Use a plain heading such as "Projects", "Internships" or "Experience", on its own line.' }) },
    { id: "education", ...(sections.has("education")
      ? { ok: true, title: "There is an education section" }
      : { title: "We couldn't find an education section", advice: 'Use the plain heading "Education", on its own line.' }) },
    { id: "skills", ...(sections.has("skills")
      ? { ok: true, title: "There is a skills section" }
      : { title: "We couldn't find a skills section", advice: 'Add the heading "Skills" and list the tools you can talk about in an interview.' }) },
    { id: "dates", ...(body.match(YEAR)
      ? { ok: true, title: "It has dates" }
      : { title: "There are no years", advice: "Add a year to your degree and to each project or job, so people can follow the order." }) },
    { id: "length", ...length },
    { id: "results", ...(results >= 2
      ? { ok: true, title: "Your work has numbers in it" }
      : { title: results ? "Only one point about your work has a number" : "None of the points about your work has a number", advice: "Where it is true, say how many, how much or how fast. For example: tested 40 samples, or cut the report time from 2 hours to 20 minutes." }) },
    { id: "wording", ...(weak.length
      ? { title: `Some wording is vague: ${quoted(weak)}`, advice: "Start each point with what you did, such as built, tested, designed or organised." }
      : { ok: true, title: "We found no common filler phrases" }) },
    { id: "link", ...(LINK.test(`${body}\n${headerText}`)
      ? { ok: true, title: "It points to a profile or portfolio" }
      : { title: "There is no link to your work", advice: "Add your LinkedIn, GitHub or portfolio address if you have one." }) },
    { id: "personal", ...(personal.length
      ? { title: `It has personal details: ${quoted(personal)}`, advice: "Most private employers don't need these. Leave them out unless the job form asks for them." }
      : { ok: true, title: "It leaves out personal details nobody needs" }) },
  ];
  return { readable: true, checks: checks.map(({ ok = false, ...check }) => ({ ...check, ok })) };
}

/** Checks a PDF or Word file. Nothing is saved and no AI is used. */
export const checkResumeFile = async (file) => checkResumeText(await readFile(file));
