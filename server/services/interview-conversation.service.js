import { getInterviewRoleGuidance, careerContextData } from "./career-context.service.js";
import logger from "../utils/logger.js";
import {
  OPENAI_LUNA_MODEL,
  OPENAI_MODEL_IDS,
  estimateOpenAICost,
  getInterviewTurnModel,
  getOpenAIChatOptions,
} from "../config/openaiModels.js";
/**
 * Interview Conversation Service
 *
 * Plans the next live-interview turn from what the candidate just said, the way a
 * real interviewer would: dig into a vague answer, push on a strong one, step back
 * to fundamentals after a confused one, or move on to the next syllabus topic.
 *
 * One fast LLM call per turn (latency-critical, it blocks the next question).
 * Full 5-dimension scoring still runs separately in the background.
 */

import AIUsage from "../models/AIUsage.model.js";
import { getOpenAIClient } from "./openai.service.js";
import { COGNITIVE_LEVELS, SENIORITY_BASELINES, TURN_DECISIONS } from "./interview-difficulty.service.js";
import { analyzeAnswerSignals } from "./interview-evaluator.service.js";
import { MAX_FOLLOW_UPS_PER_QUESTION, countTrailingFollowUps, nextTurnOptions } from "./interview-pacing.service.js";

const PEOPLE_TYPES = new Set(["behavioral", "situational"]);
const TURN_TIMEOUT_MS = Number(process.env.INTERVIEW_TURN_TIMEOUT_MS) || 8000;
const RETRY_TIMEOUT_MS = Math.min(TURN_TIMEOUT_MS, 5000);
const QUESTION_TYPES = new Set(["technical", "behavioral", "situational", "resume-based"]);
const FOLLOW_UP_KINDS = {
  PROBE_DEEP: TURN_DECISIONS.PROBE_DEEP,
  CLARIFY: TURN_DECISIONS.PROBE_DEEP,
  CHALLENGE: TURN_DECISIONS.CHALLENGE_CONSTRAINT,
  STEP_DOWN: TURN_DECISIONS.STEP_DOWN_FOUNDATION,
  CONTINUE: TURN_DECISIONS.CONTINUE_ANSWER,
};
// Assessment (proctored) reactions stay neutral: the candidate must not hear a grade mid-interview.
const GRADING_PHRASES = /\b(great|excellent|perfect|awesome|fantastic|correct|incorrect|wrong|good job|well done|nice answer|good answer)\b/i;

export function isAdaptiveTurnsEnabled() {
  return process.env.INTERVIEW_ADAPTIVE_TURNS !== "false" && Boolean(getOpenAIClient());
}

const clampLevel = (level, fallback = 2) => {
  const value = Math.round(Number(level));
  return Number.isFinite(value) ? Math.min(5, Math.max(1, value)) : fallback;
};

// How the answer just heard moves the next topic's difficulty.
const LEVEL_STEP = { strong: 1, wrong: -1, no_answer: -1 };

/** Planned level of the next topic, moved one step by the last answer and kept in the seniority range. */
export function adaptLevel(topic, verdict, experienceLevel) {
  const step = LEVEL_STEP[verdict] || 0;
  if (!step || PEOPLE_TYPES.has(topic.questionType)) return topic.cognitiveLevel;
  const { minLevel, maxLevel } = SENIORITY_BASELINES[experienceLevel] || SENIORITY_BASELINES.mid;
  const next = Math.min(maxLevel, Math.max(minLevel, topic.cognitiveLevel + step));
  // The range never pushes against the step (e.g. a plan already below the minimum).
  return step > 0 ? Math.max(topic.cognitiveLevel, next) : Math.min(topic.cognitiveLevel, next);
}

/** Practice interviews coach as they go; proctored ones never reveal how an answer went. */
const isCoaching = (session) => session.proctoringLevel === "practice";

const difficultyForLevel = (level) => (level >= 4 ? "hard" : level <= 2 ? "easy" : "medium");

const truncate = (text = "", max) => {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
};

/** Follow up only when pacing allows it and there is something to follow up on. */
function canFollowUp(session, answer) {
  return nextTurnOptions(session).followUp && String(answer || "").trim().split(/\s+/).length >= 6;
}

/** They may finish a cut-off answer once; after that the interview moves on. */
function canContinue(session, question, answer) {
  const previous = (session.questions || []).find((item) => item.questionNumber === question.questionNumber - 1);
  return previous?.turnDecision !== TURN_DECISIONS.CONTINUE_ANSWER && canFollowUp(session, answer);
}

/**
 * Next syllabus topic. Each main (non-follow-up) question consumes one planned
 * topic in order; follow-ups don't, so they never push a topic out. Categories
 * already asked are skipped as a guard against repeats.
 */
export function getNextTopic(session) {
  const syllabus = session.syllabus || [];
  const main = (session.questions || []).filter((question) => !question.isFollowUp);
  const opened = new Set(main.map((question) => question.category).filter(Boolean));
  const item = syllabus.slice(main.length).find((entry) => !opened.has(entry.category)) ||
    syllabus.find((entry) => !opened.has(entry.category)) ||
    syllabus.at(-1);
  const cognitiveLevel = clampLevel(item?.cognitiveLevel, 2);
  return {
    category: item?.category || "Core Technical Fundamentals",
    questionType: QUESTION_TYPES.has(item?.questionType) ? item.questionType : "technical",
    cognitiveLevel,
    phase: item?.phase,
    objective: item?.objective,
  };
}

const FORMAT_RULES = {
  technical: "FORMAT RULE: This is a TECHNICAL interview. Every question is technical. Never ask behavioral \"tell me about a time\" questions.",
  behavioral: "FORMAT RULE: This is a BEHAVIORAL interview. Every question is about past behaviour or a hypothetical workplace situation. NEVER ask technical, coding, tooling or system-design questions — even if the candidate mentions technology, ask about their actions, decisions, people and outcomes.",
  "resume-based": "FORMAT RULE: This is a RESUME-BASED interview. Every question must connect to the candidate's resume (a named project, role, skill or result).",
  "job-description": "FORMAT RULE: This is a JOB-DESCRIPTION interview. Every question must connect to a requirement or responsibility in the job description.",
  mixed: "FORMAT RULE: This is a MIXED interview. A follow-up stays the same kind as the question it follows (technical or behavioral); a new topic uses the NEXT TOPIC's type.",
};

const FOLLOW_UP_GUIDE = {
  technical: `How to decide:
- FOLLOW_UP + PROBE_DEEP: the answer was generic, buzzword-heavy or skipped the "how". Ask for specifics about something THEY mentioned.
- FOLLOW_UP + CHALLENGE: the answer was solid. Push one step further on the same thread: an edge case, a failure mode, a scale limit or a trade-off.
- FOLLOW_UP + STEP_DOWN: the answer was wrong or confused. Ask about the simpler concept underneath it.
- FOLLOW_UP + CLARIFY: the answer contradicted itself or a key claim was unclear.`,
  people: `How to decide (behavioral / situational answer — judge the STORY, not technical knowledge):
- FOLLOW_UP + PROBE_DEEP: a STAR part is missing or vague. Ask for it: what THEY personally did (not "we"), the concrete result or impact, or how they measured it.
- FOLLOW_UP + CHALLENGE: the story was complete. Add a twist: "What if your manager had disagreed?", "What would you do differently now?", "How did the other person react?"
- FOLLOW_UP + STEP_DOWN: they had no real example or went off-topic. Ask for a smaller, more recent example (college, internship, team project is fine).
- FOLLOW_UP + CLARIFY: the timeline or their role in the story was unclear.
Follow-ups here must stay about people, decisions and outcomes — never technical details.`,
};

const NEUTRAL_REACTION = `- 4 to 18 words of natural spoken English, neutral and professional.
- It may reference a specific detail they said, e.g. "You mentioned caching the session in Redis."
- Never grade or praise ("great answer", "correct", "wrong", "good job") and never reveal the right answer.
- When advancing, a short transition is enough, e.g. "Okay, let's switch gears a little."`;

const OPENING_REACTION = `- 6 to 20 words of natural spoken English, about the focus. Never grade or praise.
- This is the start of the interview, so never "let's switch gears" or any other change of subject.`;

const COACHING_REACTION = `- 6 to 28 words of natural spoken English. This is a practice interview, so be honest about how the answer went and always name the specific point.
- strong / solid: confirm what was right, e.g. "Yes, that's right, short token expiry limits the damage if one leaks."
- partial: say what holds up and what is missing, e.g. "Partly there. You covered schemas, but not transactions."
- wrong: say so kindly and clearly, e.g. "Not quite. A heavy loop does block other requests in Node."
- no_answer: normalise it, e.g. "That's okay, let's try something else."
- unfinished: don't judge it. Pick up the last thing they said, e.g. "Okay, so users book home services there."
- Never call a wrong or partial answer right. If you are not sure something is wrong, don't say it is.
- If your question asks about the thing they got wrong, say it isn't right but don't give away the answer.
- For behavioral and situational answers nothing is right or wrong: say what was clear and what was missing from the story.
- No empty praise like "Great answer!", never sarcastic.`;

// Picked in code: asked to "vary", the model settles on one phrasing.
const OPENING_STYLES = [
  "say what makes that detail interesting or tricky to build.",
  "say why that detail is a good place to start.",
  "show you noticed a specific, less obvious part of it.",
  "ask yourself what you'd want to know about it, and lead into that.",
];
const pickOpeningStyle = () => OPENING_STYLES[Math.floor(Math.random() * OPENING_STYLES.length)];

function buildSystemPrompt(session, { allowFollowUp, allowContinue = false, opening, questionType, followUpsAsked = 0, followUpsToAim = 0 }) {
  const role = session.role || "Target profession";
  const level = (session.experienceLevel || "mid").toUpperCase();
  const guide = PEOPLE_TYPES.has(questionType) ? FOLLOW_UP_GUIDE.people : FOLLOW_UP_GUIDE.technical;
  const task = opening
    ? `The candidate just introduced themselves. First choose "focus": ONE project, technology or experience that suits the NEXT TOPIC, from their introduction if possible, otherwise from their resume. Describe it exactly as they did: never join separate facts, such as a technology from one sentence with a project from another. If their earlier interviews already covered a project, choose a different one. The reaction and the question must BOTH be about that focus, so the reaction leads straight into the question; never react to one thing and then ask about another. React the way a curious interviewer would: ${pickOpeningStyle()} They were already greeted: no welcome, thanks or name. Avoid the words "useful" and "context", don't say "You mentioned", and don't list their projects back to them. Then ask the first question on the NEXT TOPIC. "decision" must be "ADVANCE".`
    : `You just heard the candidate's answer. Decide the next turn like a real interviewer would.

${allowFollowUp ? `${guide}
` : ""}${allowContinue ? `
- FOLLOW_UP + CONTINUE: the verdict is "unfinished". Always do this then; never move on. The question invites them to carry on from where they stopped and names the part of the CURRENT QUESTION they hadn't reached, e.g. "Go on, what made the search hard to build?" Here you may restate the current question in a few words.` : ""}
${allowFollowUp ? "- ADVANCE: the topic is covered well enough, or the candidate clearly doesn't know it (don't keep drilling). Ask an opening question on the NEXT TOPIC." : "- ADVANCE: no follow-up this turn, so ask an opening question on the NEXT TOPIC."}
${allowFollowUp && followUpsAsked < followUpsToAim ? `There is time to go deeper: aim for ${followUpsToAim} follow-up${followUpsToAim > 1 ? "s" : ""} on this topic (${followUpsAsked} asked so far). FOLLOW_UP from a different angle each time: the how, the why, a failure or edge case, the result, what they'd change. ADVANCE only when they clearly don't know it or nothing useful is left to ask.` : allowFollowUp && followUpsAsked ? `You already asked ${followUpsAsked} of at most ${MAX_FOLLOW_UPS_PER_QUESTION} follow-ups on this topic. Ask another only if this answer opened something new and important or left a real gap; otherwise ADVANCE.` : allowFollowUp ? "Prefer a follow-up when the answer gives you something concrete to dig into." : "Follow-ups are NOT allowed this turn: \"decision\" must be \"ADVANCE\"."}`;

  return `You are Shubh, a senior interviewer running a live, spoken mock interview for the ${level} target occupation in the user data (${session.interviewType} interview).
${FORMAT_RULES[session.interviewType] || ""}
${getInterviewRoleGuidance(role, session.experienceLevel, session)}
${task}

Spoken answers are auto-transcribed: if a wrong-looking word sounds like the right technical term, read it as the right term.

Return ONLY a JSON object:
{${opening ? '"focus":string,' : ""}${allowContinue ? '"answered":string,' : ""}"verdict":"strong"|"solid"|"partial"|"wrong"|"no_answer"${allowContinue ? '|"unfinished"' : ""},${allowFollowUp ? `"decision":"FOLLOW_UP"|"ADVANCE","kind":"PROBE_DEEP"|"CHALLENGE"|"STEP_DOWN"|"CLARIFY"${allowContinue ? '|"CONTINUE"' : ""}|null` : '"decision":"ADVANCE","kind":null'},"reaction":string,"question":string,"cognitiveLevel":1-5}

${allowContinue ? `"answered": what they said that answers the CURRENT QUESTION, even briefly, in a few words; otherwise "nothing".
` : ""}"verdict" is your private judgement of the answer for a ${level} candidate; decide it first:
- strong: correct and goes beyond the basics. solid: correct. partial: some of it is right, a main point is missing or vague. wrong: the main claim is incorrect. no_answer: they don't know, skipped or went off-topic.${allowContinue ? " unfinished: ONLY when 'answered' is 'nothing' because they were still giving background when they stopped. Judge this by what they said, not by how the transcript ends: speech-to-text often puts three dots after a finished answer. If any part of the question is answered, however thin, or they say they don't know, it is not unfinished." : ""}${opening ? " Use \"solid\" for an introduction." : ""}

"reaction" is spoken right before the question:
${opening ? OPENING_REACTION : isCoaching(session) ? COACHING_REACTION : NEUTRAL_REACTION}

"question":
- Exactly one question, at most 45 words, natural when spoken aloud.
- No lists, markdown, code or multi-part questions.
- Never repeat or rephrase a previously asked question.
- Never assume something about their work that neither they nor the resume said, such as which tools a project used. If you don't know, ask.
- Always in English.`;
}

function buildUserPrompt(session, { question, answer, topic, opening, skipped }) {
  const history = (session.questions || [])
    .filter((item) => item.userAnswer || item.skipped)
    .slice(-4)
    .map((item) => `Q${item.questionNumber}${item.isFollowUp ? " (follow-up)" : ""}: ${truncate(item.questionText, 240)}\nA: ${item.skipped ? "[skipped]" : truncate(item.userAnswer, 500)}`)
    .join("\n\n");
  const asked = (session.questions || []).map((item) => `- ${truncate(item.questionText, 160)}`).join("\n");

  const resumeLimit = session.interviewType === "resume-based" ? 1500 : 700;
  const jdLimit = session.interviewType === "job-description" ? 1200 : 450;
  const parts = [careerContextData(session),
    "CANDIDATE CONTEXT",
    session.candidateIntroduction && !opening ? `Self-introduction: ${truncate(session.candidateIntroduction, 500)}` : null,
    session.resumeText ? `Resume: ${truncate(session.resumeText, resumeLimit)}` : null,
    session.jobDescription ? `Job description: ${truncate(session.jobDescription, jdLimit)}` : null,
    session.targetSkills?.length ? `Focus skills: ${session.targetSkills.join(", ")}` : null,
  ];

  if (opening) {
    parts.push("", `CANDIDATE'S INTRODUCTION:\n${truncate(answer, 2000)}`);
  } else if (skipped) {
    parts.push(
      "",
      history ? `CONVERSATION SO FAR (most recent last):\n${history}` : null,
      "",
      `The candidate SKIPPED this question (#${question.questionNumber}, topic "${question.category}"): ${question.questionText}\nMove on to the NEXT TOPIC. "verdict" is "no_answer".`
    );
  } else {
    const signals = analyzeAnswerSignals(answer, question.questionType);
    parts.push(
      "",
      history ? `CONVERSATION SO FAR (most recent last):\n${history}` : null,
      "",
      `CURRENT QUESTION (#${question.questionNumber}, ${question.questionType || "technical"}, topic "${question.category}", level ${question.cognitiveLevel || 2}${question.isFollowUp ? ", already a follow-up" : ""}):\n${question.questionText}`,
      `CANDIDATE'S ANSWER:\n${truncate(answer, 3000)}`,
      `ANSWER SIGNALS: ${signals.wordCount} words; buzzwords: ${signals.detectedBuzzwords.join(", ") || "none"}; concrete numbers: ${signals.hasConcreteMetrics ? "yes" : "no"}`
    );
  }

  const levels = ["strong", "wrong"].map((verdict) => adaptLevel(topic, verdict, session.experienceLevel));
  const levelNote = !opening && (levels[0] !== topic.cognitiveLevel || levels[1] !== topic.cognitiveLevel)
    ? `. Match the difficulty to the answer: level ${levels[0]} (${COGNITIVE_LEVELS[levels[0]].name}) if the verdict is strong, level ${levels[1]} (${COGNITIVE_LEVELS[levels[1]].name}) if it is wrong or no_answer`
    : "";
  parts.push(
    "",
    `NEXT TOPIC (if advancing): "${topic.category}" — ${topic.questionType}, level ${topic.cognitiveLevel} (${COGNITIVE_LEVELS[topic.cognitiveLevel]?.name || ""})${topic.objective ? `. Objective: ${topic.objective}` : ""}${levelNote}`,
    asked ? `PREVIOUSLY ASKED (do not repeat):\n${asked}` : null,
    session.recentQuestions?.length
      ? `ASKED IN THEIR EARLIER INTERVIEWS (the candidate practises often: don't repeat or closely rephrase these; pick a different angle, project or example):\n${session.recentQuestions.map((text) => `- ${truncate(text, 160)}`).join("\n")}`
      : null
  );
  return parts.filter((part) => part !== null).join("\n");
}

async function logUsage(userId, model, usage, responseTime, error) {
  if (!userId) return;
  const promptTokens = usage?.prompt_tokens || 0;
  const completionTokens = usage?.completion_tokens || 0;
  try {
    await AIUsage.create({
      userId,
      aiProvider: "openai",
      aiModel: OPENAI_MODEL_IDS.includes(model) ? model : OPENAI_LUNA_MODEL,
      feature: "ai_interview",
      tokensUsed: promptTokens + completionTokens,
      cost: estimateOpenAICost(model, promptTokens, completionTokens),
      responseTime,
      status: error ? (error.name === "APIConnectionTimeoutError" ? "timeout" : "error") : "success",
      errorMessage: error?.message || null,
      metadata: { action: "interview_turn_plan", model },
    });
  } catch (logError) {
    logger.error("Failed to log interview turn usage", logError, {}, "INTERVIEW_CONVERSATION");
  }
}

async function requestPlan(systemPrompt, userPrompt, userId, { timeoutMs = TURN_TIMEOUT_MS } = {}) {
  const client = getOpenAIClient();
  if (!client) return null;
  const startedAt = Date.now();
  const model = getInterviewTurnModel();
  try {
    const completion = await client.chat.completions.create({
      ...getOpenAIChatOptions(model, 300),
      temperature: 0.6,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }, { timeout: timeoutMs, maxRetries: 0 });
    void logUsage(userId, model, completion.usage, Date.now() - startedAt);
    return JSON.parse(completion.choices[0]?.message?.content || "null");
  } catch (error) {
    void logUsage(userId, model, null, Date.now() - startedAt, error);
    console.warn("⚠️ Interview turn planning attempt failed:", error.message);
    return null;
  }
}

function cleanReaction(reaction, { coaching = false } = {}) {
  const text = truncate(reaction, 260);
  if (!text || (!coaching && GRADING_PHRASES.test(text))) return "";
  return text;
}

/**
 * Ask for a plan and check it; one more try, told what was wrong, before the
 * caller falls back to a template question.
 * @param {(plan: Object) => string|null} findProblem
 */
async function requestValidPlan({ request, systemPrompt, userPrompt, userId, findProblem }) {
  let problem = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt = problem ? `${userPrompt}\n\nYour previous reply was rejected: ${problem}` : userPrompt;
    const plan = await request(systemPrompt, prompt, userId, attempt ? { timeoutMs: RETRY_TIMEOUT_MS } : undefined);
    problem = plan ? findProblem(plan) : null;
    if (plan && !problem) return plan;
  }
  console.warn("⚠️ Interview turn planning gave no usable question:", problem || "no reply");
  return null;
}

function validateQuestion(text, session) {
  const question = truncate(text, 400);
  if (question.length < 12) return null;
  const normalized = question.toLowerCase();
  const isRepeat = (session.questions || []).some((item) => item.questionText?.trim().toLowerCase() === normalized) ||
    (session.recentQuestions || []).some((text) => text.trim().toLowerCase() === normalized.slice(0, 200).trim());
  return isRepeat ? null : question;
}

const REPEATED_QUESTION = "the question was empty, too short or already asked. Ask a different one.";

/**
 * Decide the next question after an answer or a skip.
 * @returns {Promise<null | { turnDecision: string, nextQuestion: Object }>} null → caller falls back.
 */
export async function planNextTurn({ session, question, answer = "", skipped = false, userId, request = requestPlan }) {
  const allowFollowUp = !skipped && canFollowUp(session, answer);
  const allowContinue = !skipped && canContinue(session, question, answer);
  const topic = getNextTopic(session);

  const plan = await requestValidPlan({
    request,
    userId,
    systemPrompt: buildSystemPrompt(session, { allowFollowUp, allowContinue, opening: false, questionType: question.questionType, followUpsAsked: countTrailingFollowUps(session.questions), followUpsToAim: nextTurnOptions(session).followUpsToAim }),
    userPrompt: buildUserPrompt(session, { question, answer, topic, opening: false, skipped }),
    findProblem: (candidate) => {
      if (candidate.decision === "FOLLOW_UP" && !allowFollowUp) {
        return "follow-ups are not allowed this turn. Use \"ADVANCE\" and ask about the NEXT TOPIC.";
      }
      if (candidate.kind === "CONTINUE" && !allowContinue) return "they already had a chance to finish. Use another kind or \"ADVANCE\".";
      if (candidate.kind === "CONTINUE" && !/^\W*(?:nothing|none|no\b|$)/i.test(candidate.answered || "")) {
        return "they did answer, so the answer is not unfinished. Judge what they said and choose another kind or \"ADVANCE\".";
      }
      return validateQuestion(candidate.question, session) ? null : REPEATED_QUESTION;
    },
  });
  if (!plan) return null;

  const questionText = validateQuestion(plan.question, session);
  const isFollowUp = plan.decision === "FOLLOW_UP";
  // A skip already gets its own short spoken line.
  const reaction = skipped ? "" : cleanReaction(plan.reaction, { coaching: isCoaching(session) });
  if (isFollowUp) {
    // Finishing an answer is still the same question, so it keeps its level.
    const cognitiveLevel = clampLevel(plan.kind === "CONTINUE" ? question.cognitiveLevel : plan.cognitiveLevel, question.cognitiveLevel || 2);
    return {
      turnDecision: FOLLOW_UP_KINDS[plan.kind] || TURN_DECISIONS.PROBE_DEEP,
      nextQuestion: {
        questionText,
        // Keep the parent's type so timing, scoring and format rules still apply.
        questionType: QUESTION_TYPES.has(question.questionType) ? question.questionType : "technical",
        category: question.category,
        cognitiveLevel,
        cognitiveMeta: COGNITIVE_LEVELS[cognitiveLevel],
        difficulty: difficultyForLevel(cognitiveLevel),
        syllabusPhase: question.syllabusPhase,
        isFollowUp: true,
        parentQuestionNumber: question.parentQuestionNumber || question.questionNumber,
        acknowledgmentBridge: reaction,
      },
    };
  }

  const cognitiveLevel = adaptLevel(topic, skipped ? "no_answer" : plan.verdict, session.experienceLevel);
  return {
    turnDecision: TURN_DECISIONS.ADVANCE_SYLLABUS,
    nextQuestion: {
      questionText,
      questionType: topic.questionType,
      category: topic.category,
      cognitiveLevel,
      cognitiveMeta: COGNITIVE_LEVELS[cognitiveLevel],
      difficulty: difficultyForLevel(cognitiveLevel),
      syllabusPhase: topic.phase,
      isFollowUp: false,
      acknowledgmentBridge: reaction,
    },
  };
}

/**
 * Re-plan question 1 from the candidate's self-introduction.
 * @returns {Promise<null | { questionText: string, acknowledgmentBridge: string }>}
 */
export async function planOpeningQuestion({ session, introduction, userId, request = requestPlan }) {
  const first = session.questions?.[0];
  const asked = { questions: [], recentQuestions: session.recentQuestions };
  const topic = {
    category: first?.category || "Core Technical Fundamentals",
    questionType: QUESTION_TYPES.has(first?.questionType) ? first.questionType : "technical",
    cognitiveLevel: clampLevel(first?.cognitiveLevel, 2),
    objective: session.syllabus?.[0]?.objective,
  };
  const plan = await requestValidPlan({
    request,
    userId,
    systemPrompt: buildSystemPrompt(session, { allowFollowUp: false, opening: true, questionType: topic.questionType }),
    userPrompt: buildUserPrompt({ ...session.toObject?.() ?? session, questions: [] }, { answer: introduction, topic, opening: true }),
    findProblem: (candidate) => (validateQuestion(candidate.question, asked) ? null : REPEATED_QUESTION),
  });
  if (!plan) return null;
  return { questionText: validateQuestion(plan.question, asked), acknowledgmentBridge: cleanReaction(plan.reaction) };
}

export default {
  isAdaptiveTurnsEnabled,
  adaptLevel,
  planNextTurn,
  planOpeningQuestion,
  getNextTopic,
};
