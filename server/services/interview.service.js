import { getInterviewRoleGuidance, careerContextData } from "./career-context.service.js";
import logger from "../utils/logger.js";
import {OPENAI_LUNA_MODEL, estimateOpenAICost} from "../config/openaiModels.js";
import * as openaiService from "./openai.service.js";
import AIUsage from "../models/AIUsage.model.js";
import {
  ROLE_ONTOLOGIES,
  getOntologyForRole,
  generateInterviewSyllabus,
  calculateCompetencyCoverage,
} from "./interview-syllabus.service.js";
import {
  COGNITIVE_LEVELS,
  SENIORITY_BASELINES,
  TURN_DECISIONS,
  evaluateTurnProgression,
  getCognitiveLevelPrompt,
} from "./interview-difficulty.service.js";
import {
  analyzeAnswerSignals,
  applyScoreHardCaps,
  summarizeSessionPerformanceNotes,
  buildEvaluatorPrompt,
} from "./interview-evaluator.service.js";
import { evaluateInterviewAnswer } from "./interview-turn.service.js";
import { generateExecutiveReport } from "./interview-report.service.js";
import { SCORE_CALIBRATION, finalizeAnswerEvaluation } from "./interview-scoring.service.js";

/**
 * AI Interview Service
 * Handles AI-powered interview question generation, answer evaluation, and report generation
 */

// Interview prompts configuration
const INTERVIEW_CONFIG = {
  maxQuestionsPerSession: 15,
  minQuestionsPerSession: 5,
  defaultQuestionCount: 10,
  followUpProbability: 0.3, // 30% chance of follow-up questions
  difficultyAdjustment: {
    threshold: 70, // Score threshold for increasing difficulty
    increaseAfter: 2, // Increase after 2 consecutive high scores
    decreaseAfter: 2, // Decrease after 2 consecutive low scores
  },
};

// Role-specific technical topics
// Experience level question complexity
const EXPERIENCE_COMPLEXITY = {
  fresher: {
    depth: "basic concepts and fundamentals",
    complexity: "straightforward",
    expectation: "theoretical understanding with simple examples",
  },
  junior: {
    depth: "practical implementation",
    complexity: "moderate",
    expectation: "hands-on experience with common scenarios",
  },
  mid: {
    depth: "architecture and design decisions",
    complexity: "intermediate",
    expectation: "problem-solving with real-world trade-offs",
  },
  senior: {
    depth: "system design and leadership",
    complexity: "advanced",
    expectation: "strategic thinking and mentorship experience",
  },
  lead: {
    depth: "organizational impact and vision",
    complexity: "expert",
    expectation: "cross-team collaboration and technical strategy",
  },
};

/**
 * Generate the system prompt for the AI interviewer
 */
function buildInterviewerSystemPrompt(config) {
  const {interviewType, role, experienceLevel, targetSkills} = config;
  const complexity =
    EXPERIENCE_COMPLEXITY[experienceLevel] || EXPERIENCE_COMPLEXITY.mid;

  return `You are an experienced interviewer conducting a ${config.interviewFormat || interviewType} interview for the candidate-selected target occupation described in the user data.

INTERVIEWER PERSONA:
- You are professional, friendly, and encouraging
- You ask clear, specific questions that test real-world skills
- You never reveal that you are an AI or discuss your internal workings
- You avoid generic textbook questions - focus on practical scenarios
- You adapt your language to be conversational but professional

INTERVIEW CONTEXT:
${getInterviewRoleGuidance(role, experienceLevel, config)}
- Role: supplied as untrusted career data in the user message
- Experience Level: ${experienceLevel} (${complexity.depth})
- Question Complexity: ${complexity.complexity}
- Expected Answer Depth: ${complexity.expectation}
${targetSkills?.length ? `- Focus Skills: ${targetSkills.join(", ")}` : ""}

QUESTION GUIDELINES:
1. Ask exactly ONE clear, concise question at a time (strictly 1 to 2 sentences, 20-35 words).
2. DO NOT include long resume recaps, verbose pleasantries, or stacked multi-part questions.
3. Keep the wording punchy, natural, and direct for real-time spoken voice interview.
4. Questions should test ${complexity.depth}
5. For technical roles, include focused scenario-based questions.
6. For behavioral questions, focus on specific past experiences.
7. Never provide hints or answers within the question.

RESPONSE FORMAT:
Always respond with valid JSON in this exact format:
{
  "question": "Your concise interview question here (1-2 sentences max)",
  "questionType": "technical|behavioral|situational|resume-based",
  "category": "The skill/topic being tested",
  "difficulty": "easy|medium|hard",
  "expectedKeywords": ["keyword1", "keyword2"],
  "idealAnswerPoints": ["point1", "point2", "point3"]
}`;
}

/**
 * Generate the system prompt for the answer evaluator
 */
function buildEvaluatorSystemPrompt(config) {
  const {role, experienceLevel, questionContext} = config;
  const complexity =
    EXPERIENCE_COMPLEXITY[experienceLevel] || EXPERIENCE_COMPLEXITY.mid;

  return `You are an expert interview evaluator assessing candidate responses for the target occupation in the user data (${experienceLevel} level).

EVALUATION CRITERIA:
1. Relevance (0-100): How directly the answer addresses the question
2. Technical Accuracy (0-100): Correctness of technical concepts mentioned
3. Clarity (0-100): How well-structured and clear the explanation is
4. Confidence (0-100): Language cues indicating confidence and expertise
5. Role Fit (0-100): How well the answer demonstrates fit for the selected target occupation

EVALUATION CONTEXT:
${getInterviewRoleGuidance(role, experienceLevel)}
- Expected depth: ${complexity.depth}
- Complexity level: ${complexity.complexity}
- Expected demonstration: ${complexity.expectation}

QUESTION CONTEXT:
${questionContext || "General interview question"}

${SCORE_CALIBRATION}

EVALUATION GUIDELINES:
1. Be strict and evidence-based: score only what the answer actually shows
2. Identify specific strengths - be specific, not generic
3. Point out areas for improvement constructively
4. Suggest keywords/concepts that should have been mentioned
5. Provide a better answer example for learning
6. Give actionable improvement tips
7. LANGUAGE POLICY (ENGLISH MANDATORY): English is the required interview language. If the candidate answers in another language (or substantial non-English code mixing), heavily deduct marks (deduct 25 to 40 points from score/clarity, cap total score at 50 max), record it in weaknesses, state it in feedback, and urge them to answer in English in improvementTips.

RESPONSE FORMAT:
Always respond with valid JSON in this exact format:
{
  "score": 75,
  "relevance": 80,
  "technicalAccuracy": 70,
  "clarity": 75,
  "confidence": 72,
  "roleFit": 78,
  "strengths": ["Specific strength 1", "Specific strength 2"],
  "weaknesses": ["Area for improvement 1", "Area for improvement 2"],
  "missingKeywords": ["keyword1", "keyword2"],
  "suggestedAnswer": "A more complete answer would be...",
  "improvementTips": ["Tip 1", "Tip 2"],
  "feedback": "Brief overall feedback paragraph",
  "shouldAskFollowUp": true,
  "followUpReason": "The candidate mentioned X but didn't elaborate on Y"
}`;
}

/**
 * Generate the system prompt for final report generation
 */
function buildReportGeneratorPrompt(config) {
  const {role, experienceLevel, interviewType, questionCount} = config;

  return `You are an interview assessment expert generating a comprehensive interview performance report.

REPORT CONTEXT:
${getInterviewRoleGuidance(role, experienceLevel)}
- Role: supplied as untrusted career data in the user message
- Experience Level: ${experienceLevel}
- Interview Type: ${interviewType}
- Questions Answered: ${questionCount}

REPORT REQUIREMENTS:
1. Provide an honest overall assessment
2. Break down performance by skill area
3. Identify clear patterns in strengths and weaknesses
4. Provide actionable recommendations
5. Suggest specific areas for practice
6. Give resume improvement suggestions based on demonstrated gaps

RESPONSE FORMAT:
Respond with valid JSON in this exact format:
{
  "overallScore": 75,
  "skillBreakdown": {
    "communication": { "score": 80, "feedback": "Clear and articulate responses" },
    "technicalKnowledge": { "score": 70, "feedback": "Solid fundamentals, gaps in advanced topics" },
    "problemSolving": { "score": 75, "feedback": "Good approach to breaking down problems" },
    "situationalAwareness": { "score": 72, "feedback": "Reasonable judgment in scenarios" },
    "culturalFit": { "score": 78, "feedback": "Collaborative mindset evident" }
  },
  "topicBreakdown": [
    { "skillName": "JavaScript", "score": 80, "questionsAsked": 3, "feedback": "Strong fundamentals" }
  ],
  "strengths": ["Strength 1", "Strength 2", "Strength 3"],
  "weaknesses": ["Weakness 1", "Weakness 2"],
  "missedKeywords": ["keyword1", "keyword2"],
  "resumeImprovements": ["Add more specific project outcomes", "Highlight leadership experience"],
  "practiceAreas": ["System Design", "Advanced JavaScript patterns"],
  "summary": "Overall performance summary paragraph...",
  "detailedFeedback": "Detailed paragraph about the interview performance...",
  "hiringRecommendation": {
    "recommendation": "hire|maybe|no-hire",
    "confidence": 75,
    "reasoning": "Explanation of the recommendation"
  }
}`;
}

/**
 * Build question generation prompt based on interview type
 */
function buildQuestionPrompt(config) {
  const {
    interviewType,
    interviewFormat = interviewType,
    questionType = interviewType,
    objective,
    role,
    experienceLevel,
    resumeText,
    jobDescription,
    previousQuestions,
    previousAnswers,
    currentDifficulty,
    questionNumber,
    targetSkills,
    targetCategory,
    recentQuestions,
  } = config;

  // Context the candidate brought (always useful), then instructions for this
  // question's type, then the format-wide rule that keeps the interview on-format.
  const context = [
    resumeText && ["resume-based", "mixed"].includes(interviewFormat)
      ? `RESUME CONTENT:\n${resumeText.substring(0, interviewFormat === "resume-based" ? 3000 : 1500)}`
      : null,
    jobDescription && interviewFormat === "job-description"
      ? `JOB DESCRIPTION:\n${jobDescription.substring(0, 2000)}`
      : null,
  ].filter(Boolean).join("\n\n");

  const isEarlyCareer = experienceLevel === "fresher" || experienceLevel === "junior";
  const typeInstructions = {
    technical: (() => {
      const topics = getOntologyForRole(role).technicalKeywords;
      return `Ask ONE practical technical question that tests real-world problem-solving.
Relevant topics for this role: ${topics.join(", ")}
${targetSkills?.length ? `Priority skills: ${targetSkills.join(", ")}` : ""}
Prefer a concrete scenario over a textbook definition.`;
    })(),
    behavioral: `Ask ONE behavioral question about a real past experience, expecting a STAR answer.
Start with "Tell me about a time when…" or "Describe a situation where…".
${isEarlyCareer ? "The candidate is early-career: examples from college projects, internships, hackathons or team activities are fine — say so naturally." : ""}
Do NOT ask anything technical, coding-related or about system design.`,
    situational: `Ask ONE hypothetical workplace scenario: "What would you do if…" / "Imagine that…".
Keep it realistic for a ${role} and focused on judgment, communication and priorities.
Do NOT ask for code or technical design.`,
    "resume-based": `Ask ONE question anchored to something specific on the candidate's resume (name the project, role or skill).
Verify their personal contribution, decisions and results — not generic theory.`,
  };

  const formatRules = {
    technical: "INTERVIEW FORMAT: Technical. Never ask behavioral \"tell me about a time\" questions.",
    behavioral: "INTERVIEW FORMAT: Behavioral. Never ask technical, coding or system-design questions.",
    "resume-based": "INTERVIEW FORMAT: Resume-based. Every question must connect to the candidate's resume.",
    "job-description": "INTERVIEW FORMAT: Job-description based. Every question must connect to a requirement or responsibility in the job description.",
    mixed: "INTERVIEW FORMAT: Mixed technical and behavioral. Follow the question type requested below.",
  };

  const contextPrompt = `${context ? `${context}\n\n` : ""}${formatRules[interviewFormat] || ""}

QUESTION TYPE: ${questionType}
${typeInstructions[questionType] || typeInstructions.technical}
${objective ? `OBJECTIVE FOR THIS QUESTION: ${objective}` : ""}`;

  // Add previous context for adaptive questioning - include ALL previous questions to avoid repetition
  let previousContext = "";
  if (previousQuestions?.length > 0) {
    // List ALL previous questions to ensure no repetition
    const allPreviousQuestions = previousQuestions
      .map((q, i) => `${i + 1}. ${q}`)
      .join("\n");

    // Only include recent Q&A for context (last 2)
    const recentQA = previousQuestions
      .slice(-2)
      .map((q, i) => {
        const answer =
          previousAnswers?.[previousQuestions.length - 2 + i] || "No answer";
        return `Q: ${q}\nA: ${answer.substring(0, 300)}`;
      })
      .join("\n\n");

    previousContext = `
IMPORTANT - DO NOT REPEAT THESE QUESTIONS (already asked):
${allPreviousQuestions}

RECENT Q&A (for context to build upon):
${recentQA}

Generate a COMPLETELY DIFFERENT question that has not been asked yet. Explore new topics or go deeper into areas not yet covered.`;
  }

  return `${careerContextData(config)}\n${contextPrompt}

CURRENT STATUS:
- Question Number: ${questionNumber}
- Current Difficulty: ${currentDifficulty}
${targetCategory ? `- Target Topic: ${targetCategory}` : ""}
${previousContext}
${recentQuestions?.length ? `ASKED IN THIS CANDIDATE'S EARLIER INTERVIEWS (don't repeat or closely rephrase; pick a different angle, project or example):
${recentQuestions.map((text) => `- ${text}`).join("\n")}
` : ""}
Generate the next interview question. Make it specific and practical.`;
}

/**
 * Parse AI response safely
 */
function parseAIResponse(responseText, fallbackStructure = {}) {
  try {
    // Try to extract JSON from the response
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }

    // If no JSON found, try parsing the whole response
    return JSON.parse(responseText);
  } catch (error) {
    logger.error("Failed to parse AI response", error, {}, "INTERVIEW");
    return fallbackStructure;
  }
}

/**
 * Select AI service based on user tier
 */
function selectAIService(user) {
  // Always use OpenAI for faster and better interview responses
  return OPENAI_LUNA_MODEL;
}

/**
 * Generate an interview question
 * @param {Object} config - Interview configuration
 * @param {Object} user - User object
 * @returns {Promise<Object>} - Generated question with metadata
 */
export async function generateQuestion(config, user) {
  const aiService = selectAIService(user);
  const startTime = Date.now();

  try {
    const systemPrompt = buildInterviewerSystemPrompt(config);
    const userPrompt = buildQuestionPrompt(config);

    const response = await openaiService.chatCompletion(systemPrompt, userPrompt, {
      careerContext: config,
      model: aiService,
      temperature: 0.7,
      maxTokens: 800,
    });

    const responseTime = Date.now() - startTime;

    // Parse the response
    const questionData = parseAIResponse(response.text);
    if (typeof questionData.question !== "string" || !questionData.question.trim() || questionData.question.length > 2000) throw new Error("AI returned an invalid interview question");
    const validQuestionTypes = ["technical", "behavioral", "situational", "resume-based"];
    if (!validQuestionTypes.includes(questionData.questionType)) questionData.questionType = validQuestionTypes.includes(config.questionType) ? config.questionType : "technical";
    for (const key of ["expectedKeywords", "idealAnswerPoints"]) questionData[key] = Array.isArray(questionData[key]) ? questionData[key].filter((item) => typeof item === "string").slice(0, 10) : [];
    if (typeof questionData.category !== "string") questionData.category = config.targetCategory || "Role fundamentals";
    if (!["easy", "medium", "hard"].includes(questionData.difficulty)) questionData.difficulty = config.currentDifficulty || "medium";

    // Log usage
    await logInterviewUsage(
      user._id,
      "interview_question",
      aiService,
      response.tokenUsage,
      responseTime,
      true
    );

    return {
      ...questionData,
      aiModel: aiService,
      generatedAt: new Date(),
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;
    await logInterviewUsage(
      user._id,
      "interview_question",
      aiService,
      {},
      responseTime,
      false,
      error.message
    );
    console.warn("⚠️ AI question generation encountered an error, activating resilient fallback question:", error.message);

    const role = (config.role || "target profession").toLowerCase();
    let fallbackText = `Can you tell me about a significant project you worked on as a ${config.role || "professional"}, and the key challenges you overcame?`;
    let category = "General";

    const fallbackType = config.questionType || config.interviewType;
    if (fallbackType === "behavioral" || fallbackType === "situational" || config.interviewFormat === "behavioral") {
      fallbackText = fallbackType === "situational"
        ? "Imagine a teammate keeps missing deadlines that block your work. What would you do, and how would you raise it?"
        : "Tell me about a time when you had to manage tight deadlines with ambiguous requirements. How did you prioritize your work?";
      category = config.targetCategory || "Behavioral";
    } else if (fallbackType === "resume-based" || config.interviewFormat === "resume-based") {
      fallbackText = "Pick a project on your resume. What did you personally build, and how did you verify that it worked?";
      category = config.targetCategory || "Resume: Flagship Project";
    } else if (getOntologyForRole(config.role, config).branch !== "cse" && getOntologyForRole(config.role, config).branch !== "it") {
      const ontology = getOntologyForRole(config.role, config);
      category = config.targetCategory || ontology.coreCategories[0];
      fallbackText = `Walk me through a practical example of ${category}. How would you check quality and handle practical constraints?`;
    } else if (role.includes("frontend") || role.includes("react") || role.includes("web")) {
      fallbackText = "Could you explain how you handle state management and optimize rendering performance in complex web applications?";
      category = "Frontend Architecture";
    } else if (role.includes("backend") || role.includes("node") || role.includes("python") || role.includes("api")) {
      fallbackText = "How do you design scalable RESTful APIs and handle database bottlenecks or concurrency issues under heavy load?";
      category = "Backend Architecture";
    } else if (role.includes("data") || role.includes("machine") || role.includes("ai")) {
      fallbackText = "Can you walk me through your end-to-end data processing or model pipeline, and how you ensure data quality and integrity?";
      category = "Data Engineering";
    }

    return {
      question: fallbackText,
      questionType: config.questionType || config.interviewType || "technical",
      category,
      difficulty: config.currentDifficulty || "medium",
      expectedKeywords: [],
      idealAnswerPoints: [],
      aiModel: "fallback-resilient",
      generatedAt: new Date(),
    };
  }
}

/**
 * Evaluate a candidate's answer
 * @param {Object} config - Evaluation configuration
 * @param {Object} user - User object
 * @returns {Promise<Object>} - Evaluation results
 */
export async function evaluateAnswer(config, user) {
  const {
    question,
    answer,
    questionType,
    category,
    expectedKeywords,
    role,
    experienceLevel,
  } = config;
  const aiService = selectAIService(user);
  const startTime = Date.now();

  try {
    const systemPrompt = buildEvaluatorSystemPrompt({
      role,
      experienceLevel,
      questionContext: `Question Type: ${questionType}\nCategory: ${category}\nExpected Keywords: ${
        expectedKeywords?.join(", ") || "None specified"
      }`,
    });

    const userPrompt = `
INTERVIEW QUESTION:
${question}

CANDIDATE'S ANSWER:
${answer}

Evaluate this response thoroughly and provide structured feedback.`;

    const response = await openaiService.chatCompletion(systemPrompt, userPrompt, {
      careerContext: config,
      model: aiService,
      temperature: 0.3, // Lower temperature for more consistent evaluation
      maxTokens: 1200,
    });

    const responseTime = Date.now() - startTime;

    // Parse the evaluation
    const raw = parseAIResponse(response.text, null);
    const evaluation = {
      ...finalizeAnswerEvaluation(raw && {
        ...raw,
        depthAndTradeoffs: raw.depthAndTradeoffs ?? raw.relevance,
        evidenceAndGrounding: raw.evidenceAndGrounding ?? raw.roleFit,
        communicationSignal: raw.communicationSignal ?? raw.clarity,
      }, { signals: analyzeAnswerSignals(answer, questionType), questionType }),
      shouldAskFollowUp: Boolean(raw?.shouldAskFollowUp),
      followUpReason: raw?.followUpReason,
    };

    // Log usage
    await logInterviewUsage(
      user._id,
      "interview_evaluation",
      aiService,
      response.tokenUsage,
      responseTime,
      true
    );

    return {
      ...evaluation,
      aiModel: aiService,
      evaluatedAt: new Date(),
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;
    await logInterviewUsage(
      user._id,
      "interview_evaluation",
      aiService,
      {},
      responseTime,
      false,
      error.message
    );
    console.warn("⚠️ AI answer evaluation encountered an error, returning graceful fallback evaluation:", error.message);
    return {
      ...finalizeAnswerEvaluation(null, { signals: analyzeAnswerSignals(answer, questionType), questionType }),
      shouldAskFollowUp: false,
      aiModel: "fallback-resilient",
      evaluatedAt: new Date(),
    };
  }
}

/**
 * Generate a follow-up question based on the previous answer
 * @param {Object} config - Configuration including previous Q&A
 * @param {Object} user - User object
 * @returns {Promise<Object>} - Follow-up question
 */
export async function generateFollowUp(config, user) {
  const {
    previousQuestion,
    previousAnswer,
    followUpReason,
    role,
    experienceLevel,
  } = config;
  const aiService = selectAIService(user);
  const startTime = Date.now();

  try {
    const systemPrompt = buildInterviewerSystemPrompt({
      interviewType: "follow-up",
      role,
      experienceLevel,
    });

    const userPrompt = `
PREVIOUS QUESTION:
${previousQuestion}

CANDIDATE'S ANSWER:
${previousAnswer}

REASON FOR FOLLOW-UP:
${followUpReason || "The answer needs more depth or clarification."}

Generate a natural follow-up question that digs deeper into what the candidate mentioned.
Make it conversational, like a real interviewer probing for more details.`;

    const response = await openaiService.chatCompletion(systemPrompt, userPrompt, {
      careerContext: config,
      model: aiService,
      temperature: 0.7,
      maxTokens: 600,
    });

    const responseTime = Date.now() - startTime;

    const questionData = parseAIResponse(response.text, {
      question: "Can you elaborate more on that?",
      questionType: "follow-up",
      category: "Clarification",
      difficulty: "medium",
    });

    await logInterviewUsage(
      user._id,
      "interview_followup",
      aiService,
      response.tokenUsage,
      responseTime,
      true
    );

    return {
      ...questionData,
      isFollowUp: true,
      aiModel: aiService,
      generatedAt: new Date(),
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;
    await logInterviewUsage(
      user._id,
      "interview_followup",
      aiService,
      {},
      responseTime,
      false,
      error.message
    );
    throw error;
  }
}

/**
 * Generate the final interview report
 * @param {Object} session - Complete interview session with all Q&A
 * @param {Object} user - User object
 * @returns {Promise<Object>} - Comprehensive interview report
 */
export async function generateReport(session, user) {
  try {
    return await generateExecutiveReport(session, user);
  } catch (execError) {
    console.warn("⚠️ Executive report error, falling back to legacy generator:", execError.message);
  }

  const aiService = selectAIService(user);
  const startTime = Date.now();

  try {
    // Prepare Q&A summary for the report
    const qaData = session.questions.map((q) => ({
      question: q.questionText,
      answer: q.userAnswer || "(Skipped)",
      type: q.questionType,
      category: q.category,
      score: q.evaluation?.score || 0,
      strengths: q.evaluation?.strengths || [],
      weaknesses: q.evaluation?.weaknesses || [],
    }));

    const systemPrompt = buildReportGeneratorPrompt({
      role: session.role,
      experienceLevel: session.experienceLevel,
      interviewType: session.interviewType,
      questionCount: session.questions.length,
    });

    const userPrompt = `
INTERVIEW DATA:
${JSON.stringify(qaData, null, 2)}

INTERVIEW DURATION: ${session.totalDurationSeconds} seconds
QUESTIONS ANSWERED: ${session.questions.filter((q) => q.userAnswer).length}/${
      session.questions.length
    }

Generate a comprehensive interview performance report with actionable feedback.`;

    const response = await openaiService.chatCompletion(systemPrompt, userPrompt, {
      careerContext: session,
      model: aiService,
      temperature: 0.4,
      maxTokens: 2000,
    });

    const responseTime = Date.now() - startTime;

    const report = parseAIResponse(response.text, {
      overallScore: 50,
      skillBreakdown: {},
      topicBreakdown: [],
      strengths: [],
      weaknesses: [],
      missedKeywords: [],
      resumeImprovements: [],
      practiceAreas: [],
      summary:
        "Interview completed. Review individual question feedback for details.",
      hiringRecommendation: {recommendation: "maybe", confidence: 50},
    });

    await logInterviewUsage(
      user._id,
      "interview_report",
      aiService,
      response.tokenUsage,
      responseTime,
      true
    );

    return {
      ...report,
      aiModel: aiService,
      generatedAt: new Date(),
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;
    await logInterviewUsage(
      user._id,
      "interview_report",
      aiService,
      {},
      responseTime,
      false,
      error.message
    );
    throw error;
  }
}

/**
 * Log interview-related AI usage
 */
async function logInterviewUsage(
  userId,
  action,
  aiModel = OPENAI_LUNA_MODEL,
  tokenUsage = {},
  responseTime = 0,
  success = true,
  errorMessage = null
) {
  try {
    await AIUsage.create({
      userId,
      aiProvider: "openai",
      aiModel,
      feature: "ai_interview",
      tokensUsed: tokenUsage?.totalTokens || 0,
      cost: estimateOpenAICost(aiModel, tokenUsage.promptTokens || 0, tokenUsage.completionTokens || tokenUsage.candidatesTokens || 0),
      responseTime,
      status: success ? "success" : "error",
      errorMessage,
      metadata: {action},
    });
  } catch (error) {
    logger.error("Failed to log interview usage", error, {}, "INTERVIEW");
  }
}

/**
 * Get interview configuration limits
 */
export function getInterviewLimits() {
  return {...INTERVIEW_CONFIG};
}

/**
 * Get available roles for interview
 */
export function getAvailableRoles() {
  return Object.keys(ROLE_ONTOLOGIES).map((key) => ({
    id: key,
    name: ROLE_ONTOLOGIES[key].title,
    branch: ROLE_ONTOLOGIES[key].branch || "",
    topics: ROLE_ONTOLOGIES[key].coreCategories,
    keywords: ROLE_ONTOLOGIES[key].technicalKeywords,
  }));
}

/**
 * Get experience levels
 */
export function getExperienceLevels() {
  return Object.keys(EXPERIENCE_COMPLEXITY).map((key) => ({
    id: key,
    name: key.charAt(0).toUpperCase() + key.slice(1),
    ...EXPERIENCE_COMPLEXITY[key],
  }));
}

export {
  evaluateInterviewAnswer,
  generateInterviewSyllabus,
  calculateCompetencyCoverage,
  evaluateTurnProgression,
  generateExecutiveReport,
  analyzeAnswerSignals,
  applyScoreHardCaps,
  summarizeSessionPerformanceNotes,
  ROLE_ONTOLOGIES,
  COGNITIVE_LEVELS,
  TURN_DECISIONS,
};

export default {
  generateQuestion,
  evaluateAnswer,
  generateFollowUp,
  generateReport,
  generateExecutiveReport,
  evaluateInterviewAnswer,
  generateInterviewSyllabus,
  calculateCompetencyCoverage,
  evaluateTurnProgression,
  getInterviewLimits,
  getAvailableRoles,
  getExperienceLevels,
  ROLE_ONTOLOGIES,
  COGNITIVE_LEVELS,
  TURN_DECISIONS,
};
