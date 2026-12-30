import test from "node:test";
import assert from "node:assert/strict";
import { ROLE_ONTOLOGIES, extractJobRequirements, generateInterviewSyllabus, getOntologyForRole } from "../services/interview-syllabus.service.js";
import { estimateQuestionCount, getAnswerTimeLimitSec, SENIORITY_BASELINES } from "../services/interview-difficulty.service.js";
import { planNextTurn } from "../services/interview-conversation.service.js";
import { getFallbackQuestion, getQuestionPlan } from "../services/interview-progression.service.js";

const JD = `We are hiring a Backend Developer.
- 2+ years of experience with Node.js and Express
- Strong knowledge of MongoDB and schema design
- Experience building REST APIs and integrating payment gateways
- Familiarity with Docker and CI/CD
- Excellent communication and collaboration skills
Salary: 8-12 LPA. Location: Pune`;
const RESUME = "Built a food delivery app with React, Node.js and MongoDB. Intern at Acme: reduced API latency by 40%.";
const PEOPLE = new Set(["behavioral", "situational"]);
const LEVELS = ["fresher", "junior", "mid", "senior", "lead"];
const COUNTS = [5, 10, 15, 20, 30].map((minutes) => estimateQuestionCount(minutes, "live"));

const plan = (interviewType, totalQuestions, experienceLevel = "mid") => generateInterviewSyllabus({
  role: "Backend Developer", experienceLevel, interviewType, totalQuestions, jobDescription: JD, resumeText: RESUME,
});

test("experience controls difficulty even when an older client sends a manual setting", () => {
  for (const experienceLevel of LEVELS) {
    for (const interviewType of ["technical", "behavioral", "resume-based", "job-description", "mixed"]) {
      const options = { role: "Backend Developer", experienceLevel, interviewType, totalQuestions: 5, spareTopics: 3, jobDescription: JD, resumeText: RESUME, random: () => 0.5 };
      const expected = generateInterviewSyllabus(options);
      for (const difficulty of ["easy", "medium", "hard"]) {
        assert.deepEqual(generateInterviewSyllabus({ ...options, difficulty }), expected);
      }
      const { maxLevel } = SENIORITY_BASELINES[experienceLevel];
      assert.ok(expected.every((item) => item.cognitiveLevel <= maxLevel));
    }
  }
  assert.ok(plan("technical", 5, "lead")[0].cognitiveLevel > plan("technical", 5, "fresher")[0].cognitiveLevel);
});

test("every format plans exactly as many questions as the selected time allows", () => {
  for (const interviewType of ["technical", "behavioral", "resume-based", "job-description", "mixed"]) {
    for (const count of COUNTS) {
      for (const level of LEVELS) {
        const syllabus = plan(interviewType, count, level);
        assert.equal(syllabus.length, count, `${interviewType}/${level} at ${count} questions`);
        assert.deepEqual(syllabus.map((item) => item.targetQuestionNumber), syllabus.map((_, index) => index + 1));
      }
    }
  }
});

test("behavioral interviews contain no technical questions at any length or level", () => {
  for (const count of COUNTS) {
    for (const level of LEVELS) {
      const syllabus = plan("behavioral", count, level);
      assert.ok(syllabus.every((item) => PEOPLE.has(item.questionType)), `${level} at ${count}`);
      assert.equal(new Set(syllabus.map((item) => item.category)).size, Math.min(count, 8), "no repeated competency");
    }
  }
  assert.ok(plan("behavioral", 5, "fresher").some((item) => item.questionType === "situational"), "freshers get scenarios");
  // Short interviews stay on the competencies that matter most at that level.
  for (let run = 0; run < 20; run++) {
    assert.ok(plan("behavioral", 5, "fresher").every((item) => item.category !== "Conflict Resolution" && item.category !== "Integrity & Judgment"));
    assert.ok(plan("behavioral", 5, "senior").some((item) => item.category === "Leadership & Influence"));
  }
});

test("technical interviews contain no behavioral questions and ramp in depth", () => {
  for (const level of LEVELS) {
    const syllabus = plan("technical", 7, level);
    assert.ok(syllabus.every((item) => item.questionType === "technical"));
    const levels = syllabus.map((item) => item.cognitiveLevel);
    assert.deepEqual(levels, [...levels].sort((a, b) => a - b), `${level} ramps upward`);
  }
  assert.equal(plan("technical", 5, "senior").at(-1).cognitiveLevel, 5);
  assert.equal(plan("technical", 5, "fresher")[0].cognitiveLevel, 1);
});

test("resume-based interviews anchor every question to the resume", () => {
  const syllabus = plan("resume-based", 11);
  assert.ok(syllabus.every((item) => item.category.startsWith("Resume:")));
  for (let run = 0; run < 30; run++) {
    assert.ok(!/Second Project|Rebuild|Collaboration|Skill Depth/.test(plan("resume-based", 3)[0].category), "opens on a topic that stands alone");
  }
});

test("job-description interviews are built from the JD's requirements", () => {
  const { technical, soft } = extractJobRequirements(JD);
  assert.deepEqual(technical, [
    "Node.js and Express",
    "Strong knowledge of MongoDB and schema design",
    "Experience building REST APIs and integrating payment gateways",
    "Familiarity with Docker and CI/CD",
  ]);
  assert.deepEqual(soft, ["Excellent communication and collaboration skills"]);

  const three = plan("job-description", 3);
  assert.ok(three.every((item) => item.category.startsWith("JD:")));
  assert.ok(three.every((item) => !PEOPLE.has(item.questionType) || item.questionType === "situational"));
  const five = plan("job-description", 5);
  assert.equal(five.filter((item) => item.questionType === "behavioral").length, 1, "one culture-fit question");
  assert.match(five.find((item) => item.questionType === "behavioral").category, /communication/);
});

test("job facts and markdown are not treated as skills", () => {
  const { technical, soft } = extractJobRequirements(`**Role:** Full Stack Developer
**Experience:** Fresher / 0–1 Year
**Location:** Pune, India
**Education:** B.Tech in Computer Science or related degree
**Requirements:**
- **Knowledge of React** and Node.js
- Experience: 2+ years of experience with PostgreSQL and Redis
- Good communication skills with the team`);
  assert.deepEqual(technical, ["Knowledge of React and Node.js", "PostgreSQL and Redis"]);
  assert.deepEqual(soft, ["Good communication skills with the team"]);
});

test("every offered role has its own question bank, by id and by title", () => {
  for (const [id, ontology] of Object.entries(ROLE_ONTOLOGIES)) {
    assert.equal(getOntologyForRole(id), ontology, id);
    assert.equal(getOntologyForRole(ontology.title), ontology, ontology.title);
  }
  assert.equal(getOntologyForRole("Data Engineer"), ROLE_ONTOLOGIES["data-engineer"]);
  assert.equal(getOntologyForRole("AI/ML Engineer"), ROLE_ONTOLOGIES["ai-ml"]);
  assert.equal(getOntologyForRole("React Native Developer"), ROLE_ONTOLOGIES.mobile);
  assert.equal(getOntologyForRole("").title, "Target profession");
});

test("topics vary between interviews and recently asked ones come last", () => {
  for (const interviewType of ["technical", "behavioral", "resume-based", "job-description", "mixed"]) {
    const openers = new Set(Array.from({ length: 60 }, () => plan(interviewType, 3)[0].category));
    assert.ok(openers.size >= 3, `${interviewType} opened on ${[...openers].join(", ")}`);
  }
  const first = plan("technical", 4).map((item) => item.category);
  for (let run = 0; run < 20; run++) {
    const next = generateInterviewSyllabus({ role: "backend", interviewType: "technical", totalQuestions: 4, recentCategories: first });
    assert.ok(next.every((item) => !first.includes(item.category)), "8 topics cover two interviews without a repeat");
  }
});

test("questions from earlier interviews are sent to the planner and rejected when repeated", async () => {
  const question = { questionNumber: 1, questionText: "What is an index?", questionType: "technical", category: "Databases", cognitiveLevel: 2 };
  const prompts = [];
  const turn = await planNextTurn({
    session: { interviewType: "technical", role: "backend", totalQuestions: 5, syllabus: plan("technical", 5), questions: [question], recentQuestions: ["How would you version a public API?"] },
    question,
    answer: "An index keeps a sorted copy of a column so lookups avoid a full scan.",
    request: async (_system, user) => {
      prompts.push(user);
      return { decision: "ADVANCE", question: prompts.length === 1 ? "How would you version a public API?" : "How would you paginate a large list?" };
    },
  });
  assert.match(prompts[0], /EARLIER INTERVIEWS[\s\S]*version a public API/);
  assert.equal(turn.nextQuestion.questionText, "How would you paginate a large list?");
});

test("mixed interviews interleave technical and behavioral, behavioral by question 3", () => {
  for (const count of COUNTS) {
    const syllabus = generateInterviewSyllabus({ role: "Backend Developer", interviewType: "mixed", totalQuestions: count });
    const people = syllabus.filter((item) => PEOPLE.has(item.questionType)).length;
    assert.ok(people >= 1 && people <= Math.ceil(count * 0.5), `${count}: ${people} behavioral`);
    assert.ok(syllabus.slice(0, 3).some((item) => PEOPLE.has(item.questionType)));
    assert.ok(syllabus.some((item) => item.questionType === "technical"));
  }
});

test("answer time follows question type", () => {
  assert.equal(getAnswerTimeLimitSec({ questionType: "behavioral", cognitiveLevel: 2 }), 150);
  assert.equal(getAnswerTimeLimitSec({ questionType: "behavioral", cognitiveLevel: 4 }), 180);
  assert.equal(getAnswerTimeLimitSec({ questionType: "situational", cognitiveLevel: 3 }), 120);
  assert.equal(getAnswerTimeLimitSec({ questionType: "resume-based", cognitiveLevel: 2 }), 150);
  assert.equal(getAnswerTimeLimitSec({ questionType: "technical", cognitiveLevel: 2 }), 120);
  assert.equal(getAnswerTimeLimitSec({ questionType: "technical", cognitiveLevel: 5 }), 180);
  assert.equal(getAnswerTimeLimitSec({ questionType: "behavioral", isFollowUp: true, cognitiveLevel: 2 }), 120);
});

test("spare topics are new ones, after the planned topics", () => {
  for (const interviewType of ["technical", "behavioral", "resume-based", "job-description", "mixed"]) {
    const syllabus = generateInterviewSyllabus({
      role: "Backend Developer", interviewType, totalQuestions: 3, spareTopics: 5, jobDescription: JD, resumeText: RESUME,
    });
    assert.ok(syllabus.length >= 6, `${interviewType}: ${syllabus.length} topics`);
    assert.equal(new Set(syllabus.map((item) => item.category)).size, syllabus.length, interviewType);
  }
});

test("behavioral planner prompt forbids technical questions and probes STAR", async () => {
  const question = { questionNumber: 1, questionText: "Tell me about a time you resolved a conflict.", questionType: "behavioral", category: "Conflict Resolution", cognitiveLevel: 3 };
  let systemPrompt = "";
  const turn = await planNextTurn({
    session: { ...plan, durationMinutes: 15, interviewType: "behavioral", role: "Backend Developer", totalQuestions: 5, syllabus: plan("behavioral", 5), questions: [question] },
    question,
    answer: "We had a disagreement about the release date and we talked about it as a team and it worked out.",
    request: async (system) => {
      systemPrompt = system;
      return { decision: "FOLLOW_UP", kind: "PROBE_DEEP", reaction: "You said the team talked it through.", question: "What did you personally say or do to move that conversation forward?" };
    },
  });
  assert.match(systemPrompt, /NEVER ask technical, coding/);
  assert.match(systemPrompt, /what THEY personally did/);
  assert.equal(turn.nextQuestion.questionType, "behavioral");
  assert.equal(turn.nextQuestion.answerTimeLimitSec, undefined);
});

test("fallback questions match the planned type", () => {
  const session = { role: "Backend Developer", interviewType: "behavioral", syllabus: plan("behavioral", 3), questions: [] };
  const next = getQuestionPlan(session);
  assert.equal(next.questionType, "behavioral");
  assert.match(getFallbackQuestion(session, next).questionText, /^Tell me about a time/);
  const situational = getFallbackQuestion(session, { ...next, questionType: "situational", category: "Conflict Resolution" });
  assert.match(situational.questionText, /^(Imagine|Suppose)/);
});

test("planned topics are not skipped when follow-ups use question numbers", () => {
  const syllabus = plan("technical", 5);
  const session = { syllabus, questions: [
    { questionNumber: 1, category: syllabus[0].category, questionType: "technical" },
    { questionNumber: 2, category: syllabus[0].category, questionType: "technical", isFollowUp: true },
  ] };
  assert.equal(getQuestionPlan(session).category, syllabus[1].category);
});
