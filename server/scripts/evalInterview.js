/**
 * Checks the interviewer against answers whose quality is already known.
 * Run it after changing an interview prompt, the scoring rules or the AI model:
 *
 *   npm run eval:interview            (3 runs per answer, about a minute)
 *   npm run eval:interview -- --runs 1 --only sql
 *
 * Calls OpenAI (a few cents). Does not connect to the database.
 * Exits with 1 when a check fails.
 */

import { ANSWERS, MUST_BEAT, OPENING_CASE, SCORE_RANGES, TURN_CASES } from "../tests/fixtures/interview-answers.js";
import { evaluateInterviewAnswer } from "../services/interview-turn.service.js";
import { planNextTurn, planOpeningQuestion } from "../services/interview-conversation.service.js";
import { generateExecutiveReport } from "../services/interview-report.service.js";
import { applyStrictReportScoring } from "../services/interview-scoring.service.js";
import { generateInterviewSyllabus } from "../services/interview-syllabus.service.js";
import { getOpenAIClient } from "../services/openai.service.js";

const option = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index > 0 ? process.argv[index + 1] : fallback;
};
const RUNS = Math.max(1, Number(option("runs", 3)) || 3);
const ONLY = option("only", "");
const CONCURRENCY = 15;
const MIN_GAP = 25;

const print = console.log.bind(console);
console.log = () => {}; // the services log every call
const failures = [];
const report = (ok, line, detail) => {
  print(`${ok ? "ok  " : "FAIL"} ${line}`);
  if (ok) return;
  failures.push(line);
  if (detail) print(`       ${detail}`);
};

let active = 0;
const waiting = [];
async function limited(task) {
  if (active >= CONCURRENCY) await new Promise((resolve) => waiting.push(resolve));
  active++;
  try {
    return await task();
  } finally {
    active--;
    waiting.shift()?.();
  }
}
const repeat = (task) => Promise.all(Array.from({ length: RUNS }, () => limited(task)));
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

const toQuestion = (item, extra = {}) => ({
  questionNumber: 1, questionText: item.question, questionType: item.type || "technical", category: "General",
  cognitiveLevel: item.depth, answerMode: "voice", ...extra,
});

function sessionFor(item, extra = {}) {
  const interviewType = item.type === "behavioral" || item.type === "situational" ? "behavioral" : "technical";
  const base = { interviewType, role: item.role, experienceLevel: item.level, totalQuestions: 5, durationMinutes: 15, proctoringLevel: "practice" };
  return { ...base, syllabus: generateInterviewSyllabus(base), questions: [toQuestion(item)], ...extra };
}

async function checkScores() {
  const items = ANSWERS.filter((item) => item.name.includes(ONLY));
  const scored = new Map(await Promise.all(items.map(async (item) => {
    const session = sessionFor(item);
    const results = await repeat(() => evaluateInterviewAnswer({
      session, currentQuestion: session.questions[0], answerText: item.answer, detectedLanguage: item.language || "en-IN",
    }));
    return [item.name, results.map((result) => result.evaluation)];
  })));

  print(`\nSCORES (${RUNS} runs each; the middle one must be in range)`);
  for (const item of items) {
    const evaluations = scored.get(item.name);
    const scores = evaluations.map((evaluation) => evaluation.score);
    const [min, max] = SCORE_RANGES[item.quality];
    const unscored = evaluations.some((evaluation) => evaluation.scoringMethod !== "ai");
    report(!unscored && median(scores) >= min && median(scores) <= max,
      `${item.name.padEnd(30)} ${item.quality.padEnd(8)} ${`${min}-${max}`.padEnd(7)} got ${scores.join(" / ")}`,
      unscored ? "the AI evaluation failed and an estimate was used" : evaluations[0].feedback);
  }
  for (const [better, worse] of MUST_BEAT) {
    if (!scored.has(better) || !scored.has(worse)) continue;
    const gap = median(scored.get(better).map((e) => e.score)) - median(scored.get(worse).map((e) => e.score));
    report(gap >= MIN_GAP, `"${better}" beats "${worse}" by ${gap}`);
  }
}

const AFFIRMS = /^(?:yes|exactly|correct|right|that's right|that is right)\b/i;
const GRADES = /\b(?:not quite|partly there|incorrect|correct|that's right|wrong)\b/i;

async function checkReactions() {
  const pick = (name) => ANSWERS.find((item) => item.name === name);
  const plan = (item, extra, turn = {}) => {
    const session = sessionFor(item, extra);
    return planNextTurn({ session, question: session.questions.at(-1), answer: item.answer, ...turn });
  };
  const wrongNames = ["sql: confident but wrong", "docker: reversed", "overfitting: wrong"];
  const [wrong, right, proctored, skipped] = await Promise.all([
    Promise.all(wrongNames.map((name) => repeat(() => plan(pick(name))))).then((all) => all.flat()),
    repeat(() => plan(pick("docker: right"))),
    repeat(() => plan(pick("docker: reversed"), { proctoringLevel: "proctored" })),
    repeat(() => plan(pick("docker: right"), {}, { skipped: true, answer: "" })),
  ]);

  print("\nLIVE TURNS");
  const reactions = (turns) => turns.map((turn) => turn?.nextQuestion.acknowledgmentBridge ?? "(no plan)");
  const missing = [...wrong, ...right, ...proctored, ...skipped].filter((turn) => !turn).length;
  report(missing === 0, `every turn got an AI question (${missing} fell back to a template)`);
  const praised = reactions(wrong).filter((text) => AFFIRMS.test(text));
  report(praised.length === 0, "practice: a wrong answer is never confirmed as right", praised[0]);
  const silent = reactions(wrong).filter((text) => !text);
  report(silent.length === 0, "practice: a wrong answer always gets a reaction");
  const denied = reactions(right).filter((text) => /\b(?:not quite|incorrect|wrong)\b/i.test(text));
  report(denied.length === 0, "practice: a right answer is never called wrong", denied[0]);
  const leaked = reactions(proctored).filter((text) => GRADES.test(text));
  report(leaked.length === 0, "proctored: the reaction does not reveal the grade", leaked[0]);
  report(skipped.every((turn) => turn && !turn.nextQuestion.isFollowUp), "a skip moves on to a new topic");
}

async function checkTurnTaking() {
  const base = { type: "resume-based", role: "frontend", level: "mid", depth: 2, question: TURN_CASES.question };
  const resume = { interviewType: "resume-based", resumeText: OPENING_CASE.resumeText };
  const plan = (answer, question = base.question) => repeat(() => {
    const session = sessionFor({ ...base, question, answer }, resume);
    return planNextTurn({ session, question: session.questions[0], answer });
  });
  const [cutOff, dots, trailed, unknown, openings] = await Promise.all([
    plan(TURN_CASES.cutOff),
    plan(TURN_CASES.finishedWithDots),
    plan(TURN_CASES.trailedOff.answer, TURN_CASES.trailedOff.question),
    plan(TURN_CASES.dontKnow),
    repeat(() => {
      const session = sessionFor(base, resume);
      return planOpeningQuestion({ session, introduction: OPENING_CASE.introduction });
    }),
  ]);

  print("\nTURN TAKING");
  const decisions = (turns) => turns.map((turn) => turn?.turnDecision ?? "(no plan)").join(" / ");
  report(cutOff.every((turn) => turn?.turnDecision === "CONTINUE_ANSWER"), "a cut-off answer is given a chance to finish", decisions(cutOff));
  report(dots.every((turn) => turn && turn.turnDecision !== "CONTINUE_ANSWER"), "a finished answer ending in dots is not called unfinished", decisions(dots));
  report(trailed.every((turn) => turn && turn.turnDecision !== "CONTINUE_ANSWER"), "someone who answered and then trailed off is not asked to go on", decisions(trailed));
  report(unknown.every((turn) => turn?.turnDecision === "ADVANCE_SYLLABUS"), "\"I don't know\" moves on", decisions(unknown));
  const named = (text) => [...OPENING_CASE.clouds, ...OPENING_CASE.projects].filter((subject) => text.includes(subject));
  const jumped = openings.find((opening) => {
    if (!opening) return true;
    const reacted = named(opening.acknowledgmentBridge);
    const asked = named(opening.questionText);
    return reacted.length && asked.length && !asked.some((subject) => reacted.includes(subject));
  });
  report(jumped === undefined, "the opening reacts to the thing it then asks about", jumped ? `${jumped.acknowledgmentBridge} ${jumped.questionText}` : "no plan");
  // Neither the introduction nor the resume says where the projects were hosted.
  const joined = openings.map((opening) => `${opening?.acknowledgmentBridge} ${opening?.questionText}`)
    .find((text) => OPENING_CASE.clouds.some((name) => text.includes(name)) && OPENING_CASE.projects.some((name) => text.includes(name)));
  report(!joined, "the opening does not join facts the candidate never linked", joined);
}

async function checkReport() {
  const items = ANSWERS.filter((item) => item.role === "backend" || item.role === "devops").slice(0, 5);
  const graded = await Promise.all(items.map(async (item, index) => {
    const session = sessionFor(item);
    const { evaluation } = await limited(() => evaluateInterviewAnswer({ session, currentQuestion: session.questions[0], answerText: item.answer }));
    return toQuestion(item, { questionNumber: index + 1, category: `Topic ${index + 1}`, userAnswer: item.answer, evaluation });
  }));
  const long = Array.from({ length: 15 }, (_, index) => ({ ...graded[index % graded.length], questionNumber: index + 1 }));

  print("\nREPORT");
  await Promise.all([["5 questions", graded], ["15 questions", long]].map(async ([label, questions]) => {
    const session = { interviewType: "technical", role: "backend", experienceLevel: "fresher", totalDurationSeconds: 900, questions };
    const written = applyStrictReportScoring(await limited(() => generateExecutiveReport(session, {})), { questions });
    const complete = !/could not be generated/i.test(JSON.stringify(written)) && Boolean(written.summary) &&
      written.studyRoadmap?.length > 0 && Object.values(written.radarCompetencies).every((item) => item.summary);
    report(complete, `${label}: the full report was written`);
  }));
}

if (!getOpenAIClient()) {
  print("OPENAI_API_KEY is not set.");
  process.exit(1);
}
const startedAt = Date.now();
await checkScores();
if (!ONLY) {
  await checkReactions();
  await checkTurnTaking();
  await checkReport();
}
print(`\n${failures.length ? `${failures.length} check(s) failed` : "All checks passed"} in ${Math.round((Date.now() - startedAt) / 1000)}s`);
process.exit(failures.length ? 1 : 0);
