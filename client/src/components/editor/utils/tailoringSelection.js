import { normalizeResumeData } from "./resumeInitializer.js";

const normalize = (data) => normalizeResumeData(data, { restoreColorTheme: false });
const readPath = (data, path) => path.reduce((value, key) => value[key], data);

function writePath(data, path, value) {
  readPath(data, path.slice(0, -1))[path.at(-1)] = value;
}

export function getTailoringChangeIds({ textChanges = [], reorderedLists = [], surfacedSkills = [] }) {
  return [
    ...textChanges.map((_, index) => `text:${index}`),
    ...reorderedLists.map((_, index) => `order:${index}`),
    ...surfacedSkills.map((_, index) => `skill:${index}`),
  ];
}

export function buildTailoringSelection(review, excluded) {
  const { selectionBase, textChanges = [], reorderedLists = [], surfacedSkills = [] } = review;
  const draft = structuredClone(selectionBase);

  // Apply edits in source order before moving any entries. Nested lists are recorded before their parents.
  textChanges.forEach(({ path, after }, index) => {
    if (!excluded.includes(`text:${index}`)) writePath(draft, path, after);
  });
  reorderedLists.forEach(({ path, order }, index) => {
    if (excluded.includes(`order:${index}`)) return;
    const list = readPath(draft, path);
    writePath(draft, path, order.map((sourceIndex) => list[sourceIndex]));
  });

  const includedSkills = surfacedSkills.filter((_, index) => !excluded.includes(`skill:${index}`));
  if (includedSkills.length) draft.skills.push({ category: "Project Technologies", items: includedSkills });

  if (draft.sectionOrder && draft.summary && draft.summary !== selectionBase.summary) {
    const firstContent = draft.sectionOrder.findIndex((section) => !["layout", "personal"].includes(section));
    draft.sectionOrder.splice(firstContent < 0 ? draft.sectionOrder.length : firstContent, 0, "summary");
  }
  return normalize(draft);
}

export function getTailoringFields(review, excluded) {
  const draft = buildTailoringSelection(review, excluded);
  return Object.fromEntries(Object.keys(review.selectionBase).map((section) => [section, draft[section]]));
}

// Saved subdocuments can gain an ID or an empty list without changing what the user sees.
function comparable(value) {
  if (Array.isArray(value)) return value.map(comparable);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort()
    .filter((key) => key !== "_id" && !(Array.isArray(value[key]) && value[key].length === 0))
    .map((key) => [key, comparable(value[key])]));
}

const equal = (first, second) => JSON.stringify(comparable(first)) === JSON.stringify(comparable(second));

export function updateTailoringSelection(resume, review, excluded, nextExcluded) {
  const current = normalize(resume);
  const before = buildTailoringSelection(review, excluded);
  const after = buildTailoringSelection(review, nextExcluded);
  const patch = {};

  for (const section of Object.keys(review.selectionBase)) {
    if (equal(before[section], after[section])) continue;
    if (!equal(current[section], before[section])) return null;
    patch[section] = after[section];
  }
  return patch;
}
