import { randomUUID } from "node:crypto";

const resumeFields = [
  "name", "contact", "summary", "skills", "experience", "education", "projects",
  "certifications", "achievements", "customSections", "sectionOrder", "sectionTitles",
  "targetJobRole", "templateId", "colorTheme", "selectedTheme", "layoutSettings",
  "density", "fontPairing", "photo", "profileImage", "personalInfo", "languages", "awards",
];

export function snapshotResume(resume) {
  return Object.fromEntries(resumeFields.filter((key) => resume[key] !== undefined)
    .map((key) => [key, resume[key]]));
}

const headings = new Map([
  ["summary", "Summary"], ["professional summary", "Summary"], ["profile", "Summary"],
  ["objective", "Summary"], ["career objective", "Summary"], ["about me", "Summary"],
  ["skills", "Skills"], ["technical skills", "Skills"], ["core competencies", "Skills"],
  ["projects", "Projects"], ["personal projects", "Projects"], ["academic projects", "Projects"],
  ["experience", "Experience"], ["work experience", "Experience"],
  ["professional experience", "Experience"], ["employment history", "Experience"],
  ["internships", "Internships"], ["education", "Education"], ["certifications", "Certifications"],
  ["achievements", "Achievements"], ["awards", "Awards"], ["languages", "Languages"],
  ["publications", "Publications"], ["volunteering", "Volunteering"], ["interests", "Interests"],
]);

const unbullet = (line) => line.replace(/^[•●▪‣*-]\s+/, "").trim();
const cleanSpace = (value) => value.trim().replace(/\s+/g, " ");
const stripTags = (value) => cleanSpace(value.replace(/<[^>]*>/g, " "));
const list = (value) => Array.isArray(value) ? value : [];
const technologyLine = /^(?:technologies|tech stack|tools used):\s*\S/i;

export function parseScannedResume(rawText) {
  const source = { contact: {}, skills: [], projects: [], customSections: [] };
  const sections = [{ heading: "Contact details", lines: [] }];
  for (const line of rawText.split(/\r?\n/)) {
    const [possibleHeading, ...remainder] = line.split(":");
    const heading = headings.get(possibleHeading.trim().toLowerCase());
    if (heading) sections.push({ heading, lines: remainder.length ? [remainder.join(":").trim()] : [] });
    else sections.at(-1).lines.push(line.trim());
  }
  if (sections.length < 2) return null;

  const preserve = (title, lines) => {
    const content = lines.filter(Boolean).join("\n");
    if (content) source.customSections.push({ id: randomUUID(), title, content });
  };

  const header = sections.shift().lines.filter(Boolean);
  const nameLine = header[0]?.replace(/^name:\s*/i, "");
  if (nameLine && /^[\p{L}][\p{L}\p{M} .'’\-]{1,99}$/u.test(nameLine)) {
    source.name = nameLine;
    header.shift();
  }
  const otherContact = [];
  for (const line of header) {
    const email = line.match(/^(?:email:\s*)?([^\s@]+@[^\s@]+\.[^\s@]+)$/i);
    const phone = line.match(/^(?:phone:\s*)?([+\d][\d ().-]{6,24})$/i);
    if (email && !source.contact.email) source.contact.email = email[1];
    else if (phone && !source.contact.phone) source.contact.phone = phone[1];
    else otherContact.push(line);
  }
  preserve("Contact details", otherContact);

  for (const { heading, lines } of sections) {
    const nonempty = lines.filter(Boolean);
    if (!nonempty.length) continue;
    if (heading === "Summary" && !source.summary) source.summary = nonempty.join(" ");
    else if (heading === "Skills" && nonempty.every((line) => !line.includes(":"))) {
      const items = nonempty.flatMap((line) => unbullet(line).split(/[,;•]/).map((item) => item.trim()).filter(Boolean));
      if (items.length) source.skills.push({ category: "Skills", items });
    } else if (heading === "Projects") {
      // Structure project blocks only when a heading, a labeled stack, and bullet lines can be identified.
      // DOCX extraction inserts blank lines between paragraphs, even within one project.
      const blocks = [];
      for (const line of nonempty) {
        const isDetail = technologyLine.test(line) || unbullet(line) !== line;
        if (!isDetail || !blocks.length) blocks.push([line]);
        else blocks.at(-1).push(line);
      }
      if (blocks.every(([first, ...rest]) => first && !technologyLine.test(first) && unbullet(first) === first &&
        rest.filter((line) => technologyLine.test(line)).length === 1 &&
        rest.every((line) => technologyLine.test(line) || unbullet(line) !== line))) {
        for (const [first, ...rest] of blocks) {
          const technologies = rest.find((line) => technologyLine.test(line)).split(":").slice(1).join(":");
          source.projects.push({
            name: first.replace(/^project:\s*/i, ""),
            technologies: technologies.split(",").map((item) => item.trim()).filter(Boolean),
            bullets: rest.filter((line) => !technologyLine.test(line)).map(unbullet),
          });
        }
      } else preserve(heading, nonempty);
    } else preserve(heading, nonempty);
  }
  return source.summary || source.skills.length || source.projects.length ||
    source.customSections.some(({ title }) => title !== "Contact details") ? source : null;
}

export function collectTailoringEvidence(source) {
  const evidence = [];
  const add = (path, text, label, canRewrite = false) => {
    if (typeof text !== "string" || !stripTags(text)) return;
    const editable = canRewrite && text.length <= 900 && !/[<>\r\n]|https?:\/\//i.test(text);
    evidence.push({ id: `e${evidence.length + 1}`, path, text: stripTags(text), label: String(label), editable });
  };
  add(["summary"], source.summary, "Summary");
  list(source.skills).forEach((group, i) => {
    if (typeof group === "string") add(["skills", i], group, "Skills");
    else list(group?.items).forEach((item, j) => add(["skills", i, "items", j], item, group.category || "Skills"));
  });
  for (const section of ["experience", "projects", "education"]) {
    list(source[section]).forEach((record, i) => {
      if (!record) return;
      const label = record.name || record.title || record.position || record.company || section;
      add([section, i, "heading"], label, label);
      for (const field of ["description", "summary"]) {
        add([section, i, field], record[field], label, !list(record.bullets).some(Boolean));
      }
      for (const field of ["bullets", "technologies", "highlights"]) {
        list(record[field]).forEach((item, j) => add([section, i, field, j], item, label, field !== "technologies"));
      }
    });
  }
  for (const section of ["education", "certifications", "achievements", "customSections"]) {
    list(source[section]).forEach((item, i) => {
      if (!item || item.title === "Contact details") return;
      const label = item.title || item.name || item.institution || section;
      const value = typeof item === "string" ? item :
        [item.title || item.name, item.degree, item.field, item.institution, item.issuer, item.content, item.description,
          ...list(item.bullets), ...list(item.items).flatMap((entry) => typeof entry === "string"
            ? [entry] : [entry?.title, entry?.description, ...list(entry?.bullets)]),
        ].filter((text) => typeof text === "string").join(" | ");
      add([section, i], value, label, section === "achievements" && typeof item === "string");
      if (section === "customSections") {
        add([section, i, "content"], item.content, label, true);
        list(item.items).forEach((entry, j) => {
          add([section, i, "items", j, "description"], entry?.description, label, true);
          list(entry?.bullets).forEach((bullet, k) => add([section, i, "items", j, "bullets", k], bullet, label, true));
        });
      }
    });
  }
  return evidence;
}

const phraseEdits = [
  [/\bin order to\b/gi, "to"],
  [/\bwith the use of\b/gi, "using"],
  [/\bmade use of\b/gi, "used"],
  [/\bworked together with\b/gi, "collaborated with"],
  [/\bhelped to\b/gi, "helped"],
];

function polish(text) {
  if (typeof text !== "string" || /[<>"“”]|https?:\/\//.test(text)) return text;
  return phraseEdits.reduce((result, [pattern, replacement]) => result.replace(pattern, (phrase) =>
    /^[A-Z]/.test(phrase) ? replacement[0].toUpperCase() + replacement.slice(1) : replacement), text);
}

function containsPhrase(source, phrase) {
  const pattern = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}_+#-])${pattern}(?![\\p{L}\\p{N}_+#-]|\\.[\\p{L}\\p{N}])`, "iu").test(source);
}

const isResumeText = (value) => typeof value === "string" && value.trim() &&
  !/[<>\u0000-\u001f]/.test(value) && !/https?:\/\//i.test(value);
const numbersIn = (value) => value.match(/\d+(?:[.,]\d+)*%?/g) || [];

export function buildTailoredResume(source, jobDescription, evidence, proposals, missingKeywords = [], presentKeywords = []) {
  const draft = JSON.parse(JSON.stringify(source));
  draft.resumeTitle = "Tailored Resume";
  const byId = new Map(evidence.map((item) => [item.id, item]));
  const requirements = new Map();
  const ranked = new Map();
  const groups = Array.isArray(proposals?.requirements) ? proposals.requirements.slice(0, 30) : [];
  const job = cleanSpace(jobDescription);
  const explicitMatches = new Map();
  for (const entry of evidence) {
    const [section, , field] = entry.path;
    if (section !== "skills" && !(section === "projects" && field === "technologies")) continue;
    if (entry.text.length > 64 || !containsPhrase(job, entry.text)) continue;
    const key = entry.text.toLowerCase();
    const match = explicitMatches.get(key) || { phrase: entry.text, match: "direct", evidenceIds: [] };
    match.evidenceIds.push(entry.id);
    explicitMatches.set(key, match);
  }
  for (const item of groups) {
    if (item?.match !== "direct" || typeof item.phrase !== "string" || !Array.isArray(item.evidenceIds)) continue;
    const match = explicitMatches.get(cleanSpace(item.phrase).toLowerCase());
    if (match) match.evidenceIds.push(...item.evidenceIds.slice(0, 4));
  }

  for (const item of [...explicitMatches.values(), ...groups, ...list(missingKeywords).slice(0, 20).map((phrase) => ({ phrase, evidenceIds: [] }))]) {
    if (typeof item?.phrase !== "string") continue;
    const phrase = cleanSpace(item.phrase);
    if (!phrase || phrase.length > 160 || !containsPhrase(job, phrase) || requirements.has(phrase.toLowerCase())) continue;
    const entries = ["direct", "related"].includes(item.match) && Array.isArray(item.evidenceIds)
      ? [...new Set(item.evidenceIds)].slice(0, 4).map((id) => byId.get(id)).filter(Boolean) : [];
    const supported = item.match === "direct"
      ? entries.filter((entry) => containsPhrase(entry.text, phrase))
      : entries;
    const status = supported.length ? item.match : "missing";
    requirements.set(phrase.toLowerCase(), {
      requirement: phrase, status,
      evidence: supported.map(({ text, label }) => ({ label, excerpt: text.slice(0, 600) })),
    });
    for (const entry of supported) ranked.set(entry.id, Math.max(ranked.get(entry.id) || 0, status === "direct" ? 2 : 1));
    if (requirements.size === 20) break;
  }

  const rankings = evidence.filter(({ id }) => ranked.has(id));
  const confirmedKeywords = list(presentKeywords).filter((phrase) =>
    typeof phrase === "string" && phrase.trim() && phrase.length <= 160 && containsPhrase(job, cleanSpace(phrase)))
    .map(cleanSpace);
  const rank = (prefix) => rankings.reduce((score, { id, path }) =>
    prefix.every((segment, i) => path[i] === segment) ? Math.max(score, ranked.get(id)) : score, 0);
  const unsupported = [...requirements.values()].filter(({ status }) => status !== "direct")
    .map(({ requirement }) => requirement);
  const addsUnsupportedTerm = (value, sourceText) => unsupported.some((term) =>
    containsPhrase(value, term) && !containsPhrase(sourceText, term));
  const rewrites = new Map();
  for (const { id, text } of list(proposals?.rewrites).filter(Boolean)) {
    const entry = byId.get(id);
    if (!entry?.editable || !isResumeText(text) || rewrites.has(id) ||
      addsUnsupportedTerm(text, entry.text) ||
      numbersIn(text).sort().join("|") !== numbersIn(entry.text).sort().join("|")) continue;
    rewrites.set(id, text.trim());
  }
  const evidenceByPath = new Map(evidence.map((entry) => [JSON.stringify(entry.path), entry]));
  const changedText = new Set();
  const reorderedLists = [];
  const sort = (items, prefix, edit = (item) => item) => {
    const ordered = items.map((item, i) => ({ value: edit(item, i), score: rank([...prefix, i]), index: i }))
      .sort((a, b) => b.score - a.score);
    const promotedItems = [];
    ordered.forEach(({ value, index }, position) => {
      if (position >= index) return;
      const text = typeof value === "string" ? value : value?.name || value?.title || value?.category;
      const item = typeof text === "string" ? stripTags(text) : "";
      if (item) {
        promotedItems.push(item);
        changedText.add(item);
      }
    });
    if (ordered.some(({ index }, position) => index !== position)) {
      const [section, parentIndex, field] = prefix;
      const parent = source[section]?.[parentIndex];
      const label = parent?.category || parent?.name || parent?.title || parent?.position || parent?.company || parent?.degree;
      reorderedLists.push({ section, label, field, items: promotedItems, path: prefix, order: ordered.map(({ index }) => index) });
    }
    return ordered.map(({ value }) => value);
  };
  const textChanges = [];
  const recordEdit = (path, before, after, label) => {
    textChanges.push({ section: path[0], label, before, after, path });
    changedText.add(stripTags(after));
  };
  const improve = (value, path) => {
    const entry = evidenceByPath.get(JSON.stringify(path));
    const revised = rewrites.get(entry?.id) ?? (rank(path) ? polish(value) : value);
    if (revised !== value) {
      recordEdit(path, value, revised, entry?.label);
    }
    return revised;
  };

  if (Array.isArray(draft.skills)) draft.skills = sort(draft.skills, ["skills"], (group, i) =>
    Array.isArray(group?.items) ? { ...group, items: sort(group.items, ["skills", i, "items"]) } : group);
  for (const section of ["experience", "projects", "education"]) {
    if (!Array.isArray(draft[section])) continue;
    const edit = (record, i) => {
      if (!record) return record;
      for (const field of ["description", "summary"]) {
        if (typeof record[field] === "string") record[field] = improve(record[field], [section, i, field]);
      }
      for (const field of ["bullets", "highlights", "technologies"]) {
        if (Array.isArray(record[field])) record[field] = sort(record[field], [section, i, field], (value, j) =>
          field === "technologies" ? value : improve(value, [section, i, field, j]));
      }
      return record;
    };
    draft[section] = section === "projects" ? sort(draft[section], [section], edit) : draft[section].map(edit);
  }
  for (const entry of evidence.filter(({ editable, id, path }) =>
    editable && rewrites.has(id) && ["achievements", "customSections"].includes(path[0]))) {
    const parent = entry.path.slice(0, -1).reduce((record, key) => record[key], draft);
    const key = entry.path.at(-1);
    parent[key] = improve(parent[key], entry.path);
  }
  const existingSkills = new Set(list(draft.skills).flatMap((group) =>
    typeof group === "string" ? [group] : list(group?.items))
    .filter((item) => typeof item === "string").map((item) => item.toLowerCase()));
  const projectTechnologies = rankings.filter(({ id, path }) =>
    ranked.get(id) === 2 && path[0] === "projects" && path[2] === "technologies")
    .map(({ path }) => source.projects[path[1]].technologies[path[3]]);
  const surfacedSkills = projectTechnologies.filter((item) => {
    const key = item.toLowerCase();
    if (existingSkills.has(key)) return false;
    existingSkills.add(key);
    return true;
  });
  if (surfacedSkills.length) draft.skills = [...list(draft.skills), { category: "Project Technologies", items: surfacedSkills }];

  const proposedSummary = proposals?.summary;
  const summaryEvidence = list(proposedSummary?.evidenceIds).map((id) => byId.get(id));
  const summarySources = [source.summary || "", ...summaryEvidence.map((entry) => entry?.text || "")].join(" ");
  const tailoredSummary = isResumeText(proposedSummary?.text) &&
    summaryEvidence.length && summaryEvidence.every(Boolean) &&
    summaryEvidence.some(({ id, text }) => ranked.has(id) || confirmedKeywords.some((phrase) => containsPhrase(text, phrase))) &&
    !addsUnsupportedTerm(proposedSummary.text, summarySources) &&
    numbersIn(proposedSummary.text).every((number) => numbersIn(summarySources).includes(number))
    ? proposedSummary.text.trim() : "";
  const sourceSummary = source.summary || "";
  const polishedSummary = rank(["summary"]) ? polish(sourceSummary) : sourceSummary;
  const revisedSummary = tailoredSummary || polishedSummary;

  // Fall back to complete source excerpts when there is no grounded summary rewrite.
  const originalSummary = stripTags(revisedSummary);
  const summarySkills = [...explicitMatches.values()].map(({ phrase }) => phrase)
    .filter((phrase) => !/[<>]/.test(phrase) && !containsPhrase(originalSummary, phrase)).slice(0, 4);
  const example = evidence.filter(({ id, path, text, label }) =>
    ["experience", "projects"].includes(path[0]) && ["description", "bullets", "highlights"].includes(path[2]) &&
    text.length >= 24 && text.length <= 220 && label.length <= 90 && !/[<>]/.test(label + text) &&
    !originalSummary.toLowerCase().includes(text.toLowerCase()) &&
    (ranked.has(id) || confirmedKeywords.some((phrase) => containsPhrase(text, phrase))))
    .sort((a, b) => (ranked.get(b.id) || 0) - (ranked.get(a.id) || 0))[0];
  const sourceExcerpt = example ? `${example.label}: ${example.text}${/[.!?]$/.test(example.text) ? "" : "."}` : "";
  const summaryAddition = tailoredSummary ? "" : summarySkills.length
    ? `Relevant skills include ${summarySkills.join(", ")}.` : sourceExcerpt;
  const finalSummary = [summaryAddition, revisedSummary].filter(Boolean).join(" ");
  if (finalSummary !== sourceSummary) {
    draft.summary = finalSummary;
    recordEdit(["summary"], sourceSummary, finalSummary, "Summary");
    if (Array.isArray(draft.sectionOrder) && !draft.sectionOrder.includes("summary")) {
      const firstContent = draft.sectionOrder.findIndex((section) => !["layout", "personal"].includes(section));
      draft.sectionOrder.splice(firstContent < 0 ? draft.sectionOrder.length : firstContent, 0, "summary");
    }
  }

  const changedSections = new Set([...textChanges, ...reorderedLists].map(({ section }) => section));
  if (surfacedSkills.length) changedSections.add("skills");
  if (draft.sectionOrder?.length !== source.sectionOrder?.length) changedSections.add("sectionOrder");
  const selectionBase = Object.fromEntries([...changedSections].map((section) => [
    section, source[section] ?? (section === "summary" ? "" : []),
  ]));
  const edits = textChanges.length;
  const reordered = reorderedLists.length;
  const hasChanges = Boolean(edits || surfacedSkills.length || reordered || summaryAddition);
  const highlights = [...new Set([
    summaryAddition, surfacedSkills.length ? "Project Technologies" : "", ...changedText,
  ])].filter(Boolean).slice(0, 60);
  return {
    resumeData: draft,
    review: {
      requirements: [...requirements.values()], edits, textChanges, surfacedSkills,
      reordered, reorderedLists, summaryAddition, hasChanges, highlights, selectionBase,
    },
  };
}
