import assert from "node:assert/strict";
import test from "node:test";
import { buildTailoredResume, collectTailoringEvidence } from "../../server/services/resumeTailoring.service.js";
import { normalizeResumeData } from "../src/components/editor/utils/resumeInitializer.js";
import {
  buildTailoringSelection, getTailoringChangeIds, getTailoringFields, updateTailoringSelection,
} from "../src/components/editor/utils/tailoringSelection.js";

const source = {
  name: "Sam Rao",
  sectionOrder: ["layout", "personal", "skills", "projects"],
  skills: [{ category: "Languages", items: ["JavaScript", "Python"] }],
  projects: [
    { name: "Notes", bullets: ["Updated support notes."] },
    {
      name: "Reports", technologies: ["Pandas", "SQL"],
      bullets: ["Maintained reports.", "Built Python scripts to prepare reports."],
    },
  ],
};
const beforeBullet = source.projects[1].bullets[1];
const afterBullet = "Automated report preparation with Python scripts.";
const evidence = collectTailoringEvidence(source);
const bulletId = evidence.find(({ text }) => text === beforeBullet).id;
const { resumeData, review } = buildTailoredResume(
  source, "Automate reporting with Python, Pandas, and SQL.", evidence, {
    requirements: [{ phrase: "Python", match: "direct", evidenceIds: [bulletId] }],
    rewrites: [{ id: bulletId, text: afterBullet }],
  },
);
const normalize = (data) => normalizeResumeData(data, { restoreColorTheme: false });
const tailored = normalize(resumeData);
const textId = `text:${review.textChanges.findIndex(({ path }) => path[0] === "projects")}`;
const summaryId = `text:${review.textChanges.findIndex(({ path }) => path[0] === "summary")}`;
const projectOrder = `order:${review.reorderedLists.findIndex(({ path }) => path.length === 1 && path[0] === "projects")}`;

test("selective tailoring reproduces the full draft and the original content", () => {
  const allOff = getTailoringChangeIds(review);
  const full = buildTailoringSelection(review, []);
  const original = getTailoringFields(review, allOff);
  assert.equal(allOff.length, review.textChanges.length + review.reorderedLists.length + review.surfacedSkills.length);
  assert.deepEqual(Object.keys(original), Object.keys(review.selectionBase));
  for (const field of Object.keys(review.selectionBase)) {
    assert.deepEqual(full[field], tailored[field]);
    assert.deepEqual(original[field], normalize(source)[field]);
  }
});

test("a rewritten bullet and its nested and parent list orders can be selected independently", () => {
  const bulletOrder = `order:${review.reorderedLists.findIndex(({ path }) => path.at(-1) === "bullets")}`;
  const first = updateTailoringSelection(tailored, review, [], [textId]);
  assert.equal(first.projects[0].name, "Reports");
  assert.equal(first.projects[0].bullets[0], beforeBullet);

  const second = updateTailoringSelection({ ...tailored, ...first }, review, [textId], [projectOrder, bulletOrder]);
  assert.equal(second.projects[1].name, "Reports");
  assert.equal(second.projects[1].bullets[1], afterBullet);
});

test("excluding skills and the added summary removes only the selected content", () => {
  const excluded = ["skill:0", summaryId];
  const patch = updateTailoringSelection(tailored, review, [], excluded);
  assert.equal(patch.summary, "");
  assert.ok(!patch.sectionOrder.includes("summary"));
  assert.deepEqual(patch.skills.at(-1).items, ["SQL"]);
  assert.ok(!Object.hasOwn(patch, "projects"));
  const restored = updateTailoringSelection({ ...tailored, ...patch }, review, excluded, []);
  assert.equal(restored.summary, tailored.summary);
  assert.deepEqual(restored.skills, tailored.skills);
  assert.deepEqual(restored.sectionOrder, tailored.sectionOrder);
});

test("selection protects manual changes and tolerates saved subdocument defaults", () => {
  const edited = { ...tailored, projects: [{ name: "Manually edited" }, ...tailored.projects.slice(1)] };
  assert.equal(updateTailoringSelection(edited, review, [], [textId]), null);
  const patch = updateTailoringSelection(edited, review, [], ["skill:0"]);
  assert.ok(!Object.hasOwn(patch, "projects"));

  const saved = { ...tailored, projects: tailored.projects.map((project, index) => ({
    highlights: [], _id: String(index), ...project,
  })) };
  assert.equal(updateTailoringSelection(saved, review, [], [textId]).projects[0].bullets[0], beforeBullet);
});
