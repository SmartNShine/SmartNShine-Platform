import test from "node:test";
import assert from "node:assert/strict";
import {
  adaptLevel,
  getNextTopic,
  planNextTurn,
  planOpeningQuestion,
} from "../services/interview-conversation.service.js";

const syllabus = [
  { category: "APIs", questionType: "technical", cognitiveLevel: 2, phase: "Phase 1" },
  { category: "Databases", questionType: "technical", cognitiveLevel: 3, phase: "Phase 2" },
  { category: "Teamwork", questionType: "behavioral", cognitiveLevel: 2, phase: "Phase 3" },
];

const makeSession = (questions) => ({
  role: "Backend Developer",
  experienceLevel: "junior",
  interviewType: "technical",
  totalQuestions: 5,
  durationMinutes: 15,
  syllabus,
  questions,
});

const apiQuestion = {
  questionNumber: 1,
  questionText: "What is an API and how have you used one?",
  questionType: "technical",
  category: "APIs",
  cognitiveLevel: 2,
};
const answer = "An API lets two programs talk. I built a REST API in Express with JWT auth for a college project.";
const planWith = (plan) => async () => plan;

test("follow-up stays on the parent topic and keeps a neutral lead-in", async () => {
  const turn = await planNextTurn({
    session: makeSession([apiQuestion]),
    question: apiQuestion,
    answer,
    request: planWith({
      decision: "FOLLOW_UP",
      kind: "PROBE_DEEP",
      reaction: "You mentioned JWT auth in your Express API.",
      question: "Where did you store the JWT on the client, and how did you handle token expiry?",
      cognitiveLevel: 3,
    }),
  });
  assert.equal(turn.nextQuestion.isFollowUp, true);
  assert.equal(turn.nextQuestion.category, "APIs");
  assert.equal(turn.nextQuestion.parentQuestionNumber, 1);
  assert.equal(turn.nextQuestion.questionType, "technical", "follow-ups keep the parent's type");
  assert.equal(turn.nextQuestion.acknowledgmentBridge, "You mentioned JWT auth in your Express API.");
  assert.equal(turn.turnDecision, "PROBE_DEEP");
});

test("advance moves to the next unopened syllabus topic", async () => {
  const turn = await planNextTurn({
    session: makeSession([apiQuestion]),
    question: apiQuestion,
    answer,
    request: planWith({ decision: "ADVANCE", reaction: "Okay, let's switch gears.", question: "How would you choose between SQL and NoSQL for a new service?" }),
  });
  assert.equal(turn.nextQuestion.isFollowUp, false);
  assert.equal(turn.nextQuestion.category, "Databases");
  assert.equal(turn.nextQuestion.cognitiveLevel, 3);
  assert.equal(turn.turnDecision, "ADVANCE_SYLLABUS");
});

test("follow-ups are capped after three in a row", async () => {
  const questions = [
    apiQuestion,
    { ...apiQuestion, questionNumber: 2, questionText: "Follow-up one?", isFollowUp: true, userAnswer: "x" },
    { ...apiQuestion, questionNumber: 3, questionText: "Follow-up two?", isFollowUp: true, userAnswer: "x" },
    { ...apiQuestion, questionNumber: 4, questionText: "Follow-up three?", isFollowUp: true },
  ];
  let systemPrompt = "";
  const turn = await planNextTurn({
    session: makeSession(questions),
    question: questions[3],
    answer,
    request: async (system) => {
      systemPrompt = system;
      return { decision: "FOLLOW_UP", question: "Yet another drill-down question here?" };
    },
  });
  assert.match(systemPrompt, /Follow-ups are NOT allowed/);
  assert.doesNotMatch(systemPrompt, /"FOLLOW_UP"|FOLLOW_UP \+/, "a decision that would be rejected is not offered");
  assert.equal(turn, null, "a follow-up that ignores the cap falls back");
});

test("very short answers cannot trigger a follow-up", async () => {
  let systemPrompt = "";
  await planNextTurn({
    session: makeSession([apiQuestion]),
    question: apiQuestion,
    answer: "I don't know",
    request: async (system) => { systemPrompt = system; return null; },
  });
  assert.match(systemPrompt, /Follow-ups are NOT allowed/);
});

test("grading phrases are dropped from the spoken reaction", async () => {
  const turn = await planNextTurn({
    session: makeSession([apiQuestion]),
    question: apiQuestion,
    answer,
    request: planWith({ decision: "ADVANCE", reaction: "Great answer, that's correct!", question: "How would you index a users table?" }),
  });
  assert.equal(turn.nextQuestion.acknowledgmentBridge, "");
});

test("repeated or empty questions fall back", async () => {
  const repeat = await planNextTurn({
    session: makeSession([apiQuestion]),
    question: apiQuestion,
    answer,
    request: planWith({ decision: "ADVANCE", question: apiQuestion.questionText }),
  });
  assert.equal(repeat, null);
  const failed = await planNextTurn({ session: makeSession([apiQuestion]), question: apiQuestion, answer, request: planWith(null) });
  assert.equal(failed, null);
});

test("next topic skips categories already opened by main questions only", () => {
  const followUpOnDatabases = { questionNumber: 2, category: "Databases", isFollowUp: true };
  assert.equal(getNextTopic(makeSession([apiQuestion, followUpOnDatabases])).category, "Databases");
  assert.equal(getNextTopic(makeSession([apiQuestion, { ...followUpOnDatabases, isFollowUp: false }])).category, "Teamwork");
});

test("opening question reacts to the introduction", async () => {
  const opening = await planOpeningQuestion({
    session: makeSession([apiQuestion]),
    introduction: "I'm a final-year student who built a food delivery app with Node and MongoDB.",
    request: planWith({ decision: "ADVANCE", reaction: "Thanks. A food delivery app sounds like a fun build.", question: "In your food delivery app, how did you design the order API?" }),
  });
  assert.equal(opening.questionText, "In your food delivery app, how did you design the order API?");
  assert.match(opening.acknowledgmentBridge, /food delivery/);
});

test("practice interviews say honestly how the answer went, proctored ones don't", async () => {
  const reaction = "Not quite, that's wrong. The token should not live in local storage.";
  const run = async (proctoringLevel) => {
    let system = "";
    const turn = await planNextTurn({
      session: { ...makeSession([apiQuestion]), proctoringLevel },
      question: apiQuestion,
      answer,
      request: async (prompt) => {
        system = prompt;
        return { verdict: "wrong", decision: "FOLLOW_UP", kind: "STEP_DOWN", reaction, question: "What can read data in local storage?", cognitiveLevel: 1 };
      },
    });
    return { system, reaction: turn.nextQuestion.acknowledgmentBridge };
  };
  const practice = await run("practice");
  assert.equal(practice.reaction, reaction);
  assert.match(practice.system, /be honest about how the answer went/);
  const proctored = await run("proctored");
  assert.equal(proctored.reaction, "");
  assert.match(proctored.system, /Never grade or praise/);
});

test("the last answer moves the next topic's difficulty by one level", async () => {
  const nextLevel = async (verdict) => (await planNextTurn({
    session: makeSession([apiQuestion]), question: apiQuestion, answer,
    request: planWith({ verdict, decision: "ADVANCE", question: "How would you index a users table?" }),
  })).nextQuestion.cognitiveLevel;
  assert.equal(await nextLevel("wrong"), 2);
  assert.equal(await nextLevel("solid"), 3);
  assert.equal(await nextLevel("strong"), 3, "a junior interview stays within level 3");
  assert.equal(adaptLevel({ questionType: "technical", cognitiveLevel: 3 }, "strong", "mid"), 4);
  assert.equal(adaptLevel({ questionType: "technical", cognitiveLevel: 1 }, "wrong", "fresher"), 1);
  assert.equal(adaptLevel({ questionType: "behavioral", cognitiveLevel: 2 }, "strong", "mid"), 2);
});

test("a rejected plan is retried once with the reason", async () => {
  const prompts = [];
  const turn = await planNextTurn({
    session: makeSession([apiQuestion]),
    question: apiQuestion,
    answer: "I don't know",
    request: async (_system, user) => {
      prompts.push(user);
      return prompts.length === 1
        ? { decision: "FOLLOW_UP", question: "Yet another drill-down question here?" }
        : { decision: "ADVANCE", question: "How would you choose a primary key?" };
    },
  });
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /rejected: follow-ups are not allowed/);
  assert.equal(turn.nextQuestion.questionText, "How would you choose a primary key?");
});

test("a skip gets a planned question on the next topic, not a follow-up", async () => {
  let prompts;
  const turn = await planNextTurn({
    session: makeSession([apiQuestion]),
    question: apiQuestion,
    skipped: true,
    request: async (...args) => {
      prompts = args;
      return { verdict: "no_answer", decision: "ADVANCE", reaction: "No problem.", question: "What does a primary key do?" };
    },
  });
  assert.match(prompts[0], /Follow-ups are NOT allowed/);
  assert.match(prompts[1], /SKIPPED this question/);
  assert.equal(turn.nextQuestion.category, "Databases");
  assert.equal(turn.nextQuestion.cognitiveLevel, 2);
  assert.equal(turn.nextQuestion.acknowledgmentBridge, "");
});

const cutOffAnswer = "So in this project I was the developer. It is a platform where users can easily...";
const continuePlan = {
  verdict: "unfinished", decision: "FOLLOW_UP", kind: "CONTINUE", cognitiveLevel: 5,
  reaction: "Okay, so users book services there.", question: "Go on, how did you use an API in it?",
};

test("a cut-off answer can be finished, at the same level", async () => {
  let prompt = "";
  const turn = await planNextTurn({
    session: makeSession([apiQuestion]), question: apiQuestion, answer: cutOffAnswer,
    request: async (system) => { prompt = system; return continuePlan; },
  });
  assert.match(prompt, /unfinished/);
  assert.equal(turn.turnDecision, "CONTINUE_ANSWER");
  assert.equal(turn.nextQuestion.isFollowUp, true);
  assert.equal(turn.nextQuestion.cognitiveLevel, apiQuestion.cognitiveLevel);
});

test("a cut-off answer gets only one chance to be finished", async () => {
  const first = { ...apiQuestion, userAnswer: cutOffAnswer, turnDecision: "CONTINUE_ANSWER" };
  const second = { ...apiQuestion, questionNumber: 2, questionText: "Go on, how did you use an API?", isFollowUp: true };
  const prompts = [];
  const turn = await planNextTurn({
    session: makeSession([first, second]), question: second, answer: cutOffAnswer,
    request: async (system, user) => {
      prompts.push(`${system}\n${user}`);
      return prompts.length === 1 ? continuePlan
        : { verdict: "no_answer", decision: "ADVANCE", reaction: "Okay, let's move on.", question: "When would you add a database index?" };
    },
  });
  assert.doesNotMatch(prompts[0], /unfinished/);
  assert.match(prompts[1], /already had a chance to finish/);
  assert.equal(turn.turnDecision, "ADVANCE_SYLLABUS");
});
