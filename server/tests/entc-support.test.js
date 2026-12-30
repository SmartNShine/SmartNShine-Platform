import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import CareerProfile from "../models/CareerProfile.model.js";
import Resume from "../models/Resume.model.js";
import PortfolioProject from "../models/PortfolioProject.model.js";
import AIUsage from "../models/AIUsage.model.js";
import { CAREER_BRANCHES, SKILL_CATEGORIES } from "../utils/careerBranches.js";
import { CAREER_BRANCHES as CLIENT_BRANCHES, SKILL_CATEGORIES as CLIENT_SKILLS, ENTC_ROLES } from "../../client/src/utils/careerBranches.js";
import { getAvailableRoles, generateQuestion } from "../services/interview.service.js";
import { ROLE_ONTOLOGIES, getOntologyForRole, generateInterviewSyllabus } from "../services/interview-syllabus.service.js";
import { getFallbackQuestion } from "../services/interview-progression.service.js";
import { planOpeningQuestion } from "../services/interview-conversation.service.js";
import { evaluateInterviewAnswer } from "../services/interview-turn.service.js";
import { generateExecutiveReport } from "../services/interview-report.service.js";
import { getOpenAIClient, enhanceContentWithAI, generateSummaryWithAI, categorizeSkillsWithAI } from "../services/openai.service.js";
import { importFromResumeData, exportProfileToResumeFormat } from "../services/career.service.js";
import { ENTC_SAMPLE_RESUME, createResumeStarter } from "../../client/src/data/entcResumeData.js";
import { calculateJobSpecificScore } from "../../client/src/utils/jobSpecificScoring.js";
import { normalizeResumeData } from "../../client/src/components/editor/utils/resumeInitializer.js";
import { getTemplatePreviewData } from "../../client/src/components/editor/constants/demoResumeData.js";

test("branch and skill options agree across client and server", () => {
  assert.deepEqual(CAREER_BRANCHES, CLIENT_BRANCHES);
  assert.deepEqual(SKILL_CATEGORIES, CLIENT_SKILLS);
  assert.equal(CAREER_BRANCHES.find((branch) => branch.id === "entc").name, "Electronics and Telecommunication Engineering");
});

test("all ENTC role identifiers, titles and aliases resolve without changing software mappings", () => {
  const roles = getAvailableRoles();
  for (const role of ENTC_ROLES) {
    assert.equal(roles.find((entry) => entry.id === role.id).name, role.name);
    const ontology = getOntologyForRole(role.id);
    assert.equal(ontology.branch, "entc");
    for (const alias of [role.name, ...ontology.aliases]) { const resolved = getOntologyForRole(alias); assert.ok(resolved === ontology || resolved.branch === "electronics", alias); }
  }
  assert.equal(getOntologyForRole("Embedded Systems Engineer"), ROLE_ONTOLOGIES["embedded-systems"]);
  assert.equal(getOntologyForRole("Senior Telecommunication Engineer"), ROLE_ONTOLOGIES.telecommunication);
  assert.equal(getOntologyForRole("Frontend Developer"), ROLE_ONTOLOGIES.frontend);
  assert.equal(getOntologyForRole("Data Engineer"), ROLE_ONTOLOGIES["data-engineer"]);
});

test("ENTC agendas and outage questions preserve domain, format and early-career depth", () => {
  for (const role of ENTC_ROLES) {
    for (const interviewType of ["technical", "behavioral", "mixed", "resume-based", "job-description"]) {
      const session = { role: role.id, experienceLevel: "fresher", interviewType, totalQuestions: 8, questions: [], resumeText: "Built an STM32 sensor node in a college lab.", jobDescription: "Experience with microcontrollers and electronic measurements is required." };
      const syllabus = generateInterviewSyllabus(session);
      assert.equal(syllabus.length, 8);
      assert.ok(syllabus.every((item) => item.cognitiveLevel <= 3));
      for (const plan of syllabus) {
        const fallback = getFallbackQuestion(session, plan);
        assert.equal(fallback.questionType, plan.questionType);
        assert.doesNotMatch(fallback.questionText, /React|REST API|database|CI\/CD/);
      }
      if (interviewType === "technical") assert.ok(syllabus.every((item) => getOntologyForRole(role.id).coreCategories.includes(item.category)));
      if (interviewType === "behavioral") assert.ok(syllabus.every((item) => ["behavioral", "situational"].includes(item.questionType)));
      assert.ok(syllabus.every((item) => !/100x the users/.test(item.objective)));
    }
  }
});

test("adaptive turns and answer grading receive ENTC context and accept lab evidence", async () => {
  for (const role of ENTC_ROLES) {
    const session = { role: role.id, experienceLevel: "fresher", interviewType: "technical", questions: [], syllabus: generateInterviewSyllabus({ role: role.id, interviewType: "technical", totalQuestions: 3, experienceLevel: "fresher" }) };
    let openingPrompt = "";
    await planOpeningQuestion({ session, introduction: "I built a sensor node in the college lab.", request: async (system) => { openingPrompt = system; return null; } });
    assert.match(openingPrompt, /PROFESSIONAL DOMAIN:/);
    assert.match(openingPrompt, /lab experiments/);
    let evaluationPrompt = "";
    const result = await evaluateInterviewAnswer({ session, currentQuestion: { questionNumber: 1, questionText: "How would you verify your measurements?", questionType: "technical", cognitiveLevel: 1 }, answerText: "I would compare the oscilloscope readings with a calibrated reference and check the probe settings, units and test conditions.", request: async (system) => {
      evaluationPrompt = system;
      return { parsed: { technicalAccuracy: 85, depthAndTradeoffs: 75, evidenceAndGrounding: 85, relevance: 90, communicationSignal: 85, keyPoints: [{ point: "Use a reference", status: "covered" }] } };
    } });
    assert.match(evaluationPrompt, /physical units/);
    assert.match(evaluationPrompt, /academic projects/);
    assert.equal(typeof result.evaluation.score, "number");
  }
});

test("question generation, reports and resume AI requests use the selected domain", async (t) => {
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "test-only-entc-key";
  t.after(() => { if (previousKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = previousKey; });
  const prompts = [];
  t.mock.method(getOpenAIClient().chat.completions, "create", async (request) => {
    prompts.push(request.messages.map((message) => message.content).join("\n"));
    return { choices: [{ message: { content: JSON.stringify({ question: "How would you check a link budget?", questionType: "technical", category: "Link Budget", summary: "Practise link budgets.", skills: [{ category: "Telecommunication", items: ["SNR"] }] }) }, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 } };
  });
  t.mock.method(AIUsage, "create", async () => ({}));
  await generateQuestion({ role: "telecommunication", experienceLevel: "fresher", interviewType: "technical" }, { _id: new mongoose.Types.ObjectId() });
  await generateExecutiveReport({ role: "telecommunication", experienceLevel: "fresher", interviewType: "technical", questions: [] }, {});
  await enhanceContentWithAI("Simulated QAM in MATLAB", "projects", { branch: "entc" });
  await generateSummaryWithAI({ branch: "entc", projects: [{ name: "QAM simulation" }] });
  await categorizeSkillsWithAI("SNR, MATLAB");
  assert.equal(prompts.length, 5);
  assert.match(prompts[0], /Link Budget/i);
  assert.match(prompts[1], /Telecommunication Engineer|Telecommunication Engineering/);
  assert.match(prompts[2], /Electronics and Telecommunication/);
  assert.match(prompts[3], /Electronics and Telecommunication/);
  assert.match(prompts[4], /Test & Measurement/);
});

test("generation failures keep ENTC questions on domain and preserve people/resume formats", async (t) => {
  const previousKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  t.after(() => { if (previousKey !== undefined) process.env.OPENAI_API_KEY = previousKey; });
  t.mock.method(AIUsage, "create", async () => ({}));
  const user = { _id: new mongoose.Types.ObjectId() };
  const technical = await generateQuestion({ role: "telecommunication", experienceLevel: "fresher", interviewType: "technical", targetCategory: "Link Budgets & Transmission Loss" }, user);
  assert.equal(technical.aiModel, "fallback-resilient");
  assert.match(technical.question, /Link Budgets/);
  assert.equal(technical.category, "Link Budgets & Transmission Loss");
  const behavioral = await generateQuestion({ role: "entc", experienceLevel: "fresher", interviewType: "behavioral" }, user);
  assert.equal(behavioral.questionType, "behavioral");
  assert.match(behavioral.question, /Tell me about a time/);
  const resume = await generateQuestion({ role: "embedded-systems", experienceLevel: "fresher", interviewType: "resume-based" }, user);
  assert.equal(resume.questionType, "resume-based");
  assert.match(resume.question, /project on your resume/);
});

test("ENTC preference, skills and project evidence survive profile import and resume conversion", async (t) => {
  const userId = new mongoose.Types.ObjectId();
  const profile = new CareerProfile({ userId, personalInfo: { branch: "entc" } });
  const resume = new Resume({ userId, ...ENTC_SAMPLE_RESUME });
  assert.equal(profile.validateSync(), undefined);
  assert.equal(resume.validateSync(), undefined);
  t.mock.method(Resume, "findOne", async () => resume);
  t.mock.method(CareerProfile, "findOne", async () => profile);
  t.mock.method(PortfolioProject, "find", async () => []);
  t.mock.method(profile, "save", async () => profile);
  await importFromResumeData({ userId, sourceResumeId: resume._id, selectedSections: ["personal", "skills", "education", "projects"] });
  assert.equal(profile.personalInfo.branch, "entc");
  assert.ok(profile.skills.some((skill) => skill.category === "Telecommunication"));
  assert.ok(profile.skills.some((skill) => skill.category === "Test & Measurement"));
  const converted = exportProfileToResumeFormat(profile);
  assert.equal(converted.branch, "entc");
  assert.match(converted.education[0].field, /Telecommunication/);
  assert.ok(converted.skills.some((skill) => skill.category === "Simulation Tools"));
  resume.branch = "";
  await importFromResumeData({ userId, sourceResumeId: resume._id, selectedSections: ["personal"] });
  assert.equal(profile.personalInfo.branch, "entc", "legacy resumes must not clear the preference");
});

test("ENTC starters contain no fictional achievements and retain their role after normalization", () => {
  const starter = createResumeStarter("entc");
  const normalized = normalizeResumeData(starter, { restoreColorTheme: false });
  assert.equal(normalized.branch, "entc");
  assert.equal(normalized.targetJobRole, "");
  assert.deepEqual(normalized.projects, []);
  assert.deepEqual(normalized.experience, []);
  assert.deepEqual(normalized.education, []);
  assert.ok(normalized.skills.every((group) => group.items.length === 0));
  assert.equal(getTemplatePreviewData(starter), ENTC_SAMPLE_RESUME);
  const real = { ...starter, name: "Real Candidate", projects: [{ name: "My own project" }] };
  assert.equal(getTemplatePreviewData(real), real, "real resumes must not acquire sample sections");
});

test("core engineering scoring recognizes ENTC degrees and hardware project tools", () => {
  const basic = { skills: [], experience: [], education: [{ degree: "B.Tech", field: "Electronics and Telecommunication" }], projects: [{ name: "Radio", technologies: ["MATLAB", "SNR", "Modulation"], link: "https://example.com/report" }] };
  const result = calculateJobSpecificScore(basic, "telecommunication-engineer");
  assert.ok(result.breakdown.education.feedback.includes("Relevant degree field"));
  assert.ok(result.breakdown.projects.feedback.includes("Projects align well with job requirements"));
  assert.ok(!result.missingSkills.some((skill) => /React|Node|Docker|Mongo/i.test(skill)));
  const embedded = calculateJobSpecificScore({ ...basic, skills: [{ category: "Programming Languages", items: ["C", "FreeRTOS", "I²C"] }] }, "embedded-systems-engineer");
  assert.ok(embedded.matchedSkills.includes("Embedded C"));
  assert.ok(embedded.matchedSkills.includes("RTOS"));
  assert.ok(embedded.matchedSkills.includes("I2C"));
  const falseMatch = calculateJobSpecificScore({ ...basic, skills: ["Circuit Analysis"] }, "embedded-systems-engineer");
  assert.ok(!falseMatch.matchedSkills.includes("Embedded C"), "C must not match the first letter in Circuit");
  const measured = calculateJobSpecificScore({ ...basic, experience: [{ title: "Electronics Intern", bullets: ["Tested a sensor node drawing 25 mW."] }] }, "electronics-engineer");
  assert.ok(measured.breakdown.experience.feedback.includes("Great use of metrics!"));
  assert.ok(!measured.recommendations.some((item) => /Include measured results/.test(item.message)));
  assert.ok(!result.recommendations.some((item) => item.category === "Experience"), "a fresher without employment should get project guidance instead");
  const software = calculateJobSpecificScore({ skills: [], projects: [], experience: [], education: [{ degree: "BSc Computer Science" }] }, "software-engineer");
  assert.ok(software.breakdown.education.feedback.includes("Relevant degree field"));
});
