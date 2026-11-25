import assert from "node:assert/strict";
import test from "node:test";
import ATSScan from "../models/ATSScan.model.js";
import Resume from "../models/Resume.model.js";
import { loadTailoringScan, tailorScannedResume } from "../controllers/atsTailoring.controller.js";
import {
  snapshotResume, parseScannedResume, collectTailoringEvidence, buildTailoredResume,
} from "../services/resumeTailoring.service.js";

test("tailoring reorders source evidence, keeps claim context and ignores generated resume text", () => {
  const source = snapshotResume({
    _id: "old-resume", userId: "candidate", access: { canEdit: false }, subscriptionInfo: {},
    name: "Sam Rao", templateId: "silicon-valley", layoutSettings: { fontScale: 90 },
    summary: "Developer who helped to document team work.",
    skills: [{ category: "Languages", items: ["Python", "JavaScript"] }],
    experience: [{ title: "Intern", company: "Example", startDate: "2023",
      bullets: ["Maintained notes", "Helped to package services in order to support 3 test systems."] }],
    projects: [{ name: "Notes" }, { name: "Deploy", technologies: ["Docker Compose", "PostgreSQL"], bullets: [
      "Worked together with two colleagues to configure services with the use of Docker Compose.",
    ] }],
    education: [{ degree: "B.Tech" }],
    contact: { socialLinks: ["leetcode.com/u/example"] },
  });
  const original = structuredClone(source);
  const evidence = collectTailoringEvidence(source);
  const evidenceId = (match) => evidence.find(({ text }) => text.includes(match)).id;
  const { resumeData, review } = buildTailoredResume(
    source, "Required Docker Compose. Kubernetes desired. Java and PostgreSQL.",
    evidence, {
      summary: "Led 100 engineers using Kubernetes and Java",
      requirements: [
        { phrase: "Docker Compose", match: "direct", evidenceIds: [
          evidence.find(({ text }) => text === "Docker Compose").id, evidenceId("two colleagues"),
        ] },
        { phrase: "Kubernetes", match: "related", evidenceIds: [evidenceId("3 test systems")] },
        { phrase: "Java", match: "direct", evidenceIds: [evidenceId("JavaScript")] },
        { phrase: "PostgreSQL", match: "missing", evidenceIds: ["fabricated"] },
        { phrase: "Invented job term", match: "missing" },
      ],
    },
  );
  assert.deepEqual(source, original);
  assert.equal(resumeData._id, undefined);
  assert.equal(resumeData.userId, undefined);
  assert.equal(resumeData.access, undefined);
  assert.equal(resumeData.templateId, source.templateId);
  assert.deepEqual(resumeData.layoutSettings, source.layoutSettings);
  assert.deepEqual(resumeData.contact, source.contact);
  assert.deepEqual(resumeData.education, source.education);
  assert.equal(resumeData.projects[0].name, "Deploy");
  assert.equal(resumeData.projects[0].bullets[0], "Collaborated with two colleagues to configure services using Docker Compose.");
  assert.equal(resumeData.experience[0].title, "Intern");
  assert.equal(resumeData.experience[0].company, "Example");
  assert.equal(resumeData.experience[0].startDate, "2023");
  assert.equal(resumeData.experience[0].bullets[0], "Helped package services to support 3 test systems.");
  assert.deepEqual(review.surfacedSkills, ["Docker Compose", "PostgreSQL"]);
  assert.deepEqual(review.requirements.map(({ status }) => status), ["direct", "direct", "related", "missing"]);
  assert.match(resumeData.summary, /^Relevant skills include Docker Compose, PostgreSQL\./);
  assert.doesNotMatch(JSON.stringify(resumeData), /Kubernetes|Led 100|Invented job term/);
});

test("a job match visibly changes an already well-written resume when AI overlooks a listed skill", () => {
  const source = {
    summary: "Developer focused on reliable internal tools.",
    skills: [{ category: "Languages", items: ["TypeScript", "Python"] }],
  };
  const evidence = collectTailoringEvidence(source);
  const result = buildTailoredResume(source, "Build tooling with Python and Kubernetes.", evidence, { requirements: [] }, ["Kubernetes"]);
  assert.equal(result.resumeData.summary, `Relevant skills include Python. ${source.summary}`);
  assert.deepEqual(result.resumeData.skills[0].items, ["Python", "TypeScript"]);
  assert.equal(result.review.reordered, 1);
  assert.deepEqual(result.review.requirements.map(({ status }) => status), ["direct", "missing"]);
  assert.doesNotMatch(JSON.stringify(result.resumeData), /Kubernetes/);
  const unrelated = buildTailoredResume(source, "Use Java and Kubernetes.", evidence, { requirements: [] });
  assert.equal(unrelated.resumeData.summary, source.summary);
  assert.equal(unrelated.review.summaryAddition, "");
  assert.equal(unrelated.review.reordered, 0);
  assert.equal(unrelated.review.hasChanges, false);
});

test("a confirmed scan keyword brings a source project into a visible summary without AI ranking", () => {
  const bullet = "Worked with the platform team to migrate invoices to PostgreSQL.";
  const source = { sectionOrder: ["personal", "projects"], projects: [{ name: "Billing", bullets: [bullet] }] };
  const evidence = collectTailoringEvidence(source);
  const result = buildTailoredResume(source, "Maintain our PostgreSQL services with Terraform.", evidence,
    { requirements: [] }, [], ["PostgreSQL", "Terraform"]);
  assert.equal(result.resumeData.summary, `Billing: ${bullet}`);
  assert.deepEqual(result.resumeData.sectionOrder, ["personal", "summary", "projects"]);
  assert.deepEqual(source.sectionOrder, ["personal", "projects"]);
  assert.equal(result.review.hasChanges, true);
  assert.doesNotMatch(JSON.stringify(result.resumeData), /Terraform/);
});

test("the summary can highlight transferable work with the original claim and project context", () => {
  const bullet = "Helped a colleague configure three local containers with Docker Compose.";
  const source = { projects: [{ name: "Batch Runner", bullets: [bullet] }] };
  const evidence = collectTailoringEvidence(source);
  const result = buildTailoredResume(source, "Kubernetes deployment experience", evidence, {
    requirements: [{ phrase: "Kubernetes", match: "related", evidenceIds: [evidence[1].id] }],
  });
  assert.equal(result.resumeData.summary, `Batch Runner: ${bullet}`);
  assert.doesNotMatch(JSON.stringify(result.resumeData), /Kubernetes/);
});

test("an upload uses its own explicit sections and preserves ambiguous entries", () => {
  const upload = parseScannedResume([
    "Sam Rao", "sam@example.com", "Skills: Python, SQL", "PROJECTS", "",
    "Batch Runner", "Tech Stack: Docker Compose, PostgreSQL", "• Packaged three services", "",
    "WORK EXPERIENCE", "Example Inc | Intern", "Helped to deploy a service.", "EDUCATION", "B.Tech",
  ].join("\n\n"));
  assert.equal(upload.name, "Sam Rao");
  assert.equal(upload.contact.email, "sam@example.com");
  assert.deepEqual(upload.skills[0].items, ["Python", "SQL"]);
  assert.deepEqual(upload.projects[0], {
    name: "Batch Runner",
    technologies: ["Docker Compose", "PostgreSQL"],
    bullets: ["Packaged three services"],
  });
  assert.equal(upload.customSections.find(({ title }) => title === "Experience").content,
    "Example Inc | Intern\nHelped to deploy a service.");
  assert.equal(parseScannedResume("Unrecognizable imported text"), null);
});

function response() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test("snapshot and original resume lookups are account- and expiry-scoped", async (t) => {
  const scanId = "000000000000000000000001";
  const userId = "000000000000000000000002";
  const sourceResumeId = "000000000000000000000003";
  const lookup = t.mock.method(ATSScan, "findOne", (query) => {
    assert.equal(query._id, scanId);
    assert.equal(query.userId, userId);
    assert.ok(query.expiresAt.$gt instanceof Date);
    return { lean: async () => ({ sourceResumeId, tailoring: { version: 3, resumeData: {} } }) };
  });
  const owns = t.mock.method(Resume, "exists", async (query) => {
    assert.deepEqual(query, { _id: sourceResumeId, userId });
    return null;
  });
  const req = { body: { scanId }, user: { userId } };
  const res = response();
  await loadTailoringScan(req, res, () => assert.fail("An unowned source must not reach tailoring"));
  assert.equal(res.statusCode, 404);
  assert.equal(lookup.mock.callCount(), 1);
  assert.equal(owns.mock.callCount(), 1);
  owns.mock.mockImplementation(async () => ({ _id: sourceResumeId }));
  const cached = response();
  await loadTailoringScan(req, cached, () => assert.fail("Cached tailoring should return without another call"));
  assert.deepEqual(cached.body, { version: 3, resumeData: {} });

  lookup.mock.mockImplementation(() => ({ lean: async () => ({ sourceResumeId, tailoring: { resumeData: {} } }) }));
  const next = t.mock.fn();
  await loadTailoringScan(req, response(), next);
  assert.equal(next.mock.callCount(), 1);
});

test("an in-progress scan does not start a second generation", async (t) => {
  const scan = { _id: "scan", userId: "candidate", source: { summary: "Used Python." } };
  t.mock.method(ATSScan, "findOneAndUpdate", async () => null);
  t.mock.method(ATSScan, "findOne", () => ({ select: () => ({ lean: async () => ({}) }) }));
  const res = response();
  await tailorScannedResume({ atsScan: scan }, res);
  assert.equal(res.statusCode, 409);
});
