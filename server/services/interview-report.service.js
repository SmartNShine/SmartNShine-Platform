import { getInterviewRoleGuidance, careerContextData } from "./career-context.service.js";
import logger from "../utils/logger.js";
import {OPENAI_LUNA_MODEL} from "../config/openaiModels.js";
/**
 * Executive Interview Report Service
 * Generates comprehensive multi-dimensional competency radar reports,
 * question-level audit grids, and personalized 14-day growth roadmaps.
 */

import * as openaiService from "./openai.service.js";
import AIUsage from "../models/AIUsage.model.js";
import {
  SCORE_CALIBRATION, computeCompetencies, computeOverallScore, computeTopicScores, recommendationFor,
} from "./interview-scoring.service.js";
import { summarizeSessionPerformanceNotes } from "./interview-evaluator.service.js";

const MAX_REPORT_TOKENS = 6000;

/** Report used when the AI report fails: built only from the stored answers, nothing invented. */
function buildFallbackReport(session) {
  const totals = computeOverallScore(session.questions);
  const evaluated = session.questions.filter((q) => q.evaluation && !q.skipped);
  const collect = (key, limit) => [...new Set(evaluated.flatMap((q) => q.evaluation?.[key] || []))].slice(0, limit);
  return {
    // Competency and topic scores are measured from the answers in applyStrictReportScoring.
    hiringRecommendation: {
      recommendation: recommendationFor(totals.overallScore, totals),
      confidence: 40,
      reasoning: "Based only on the per-question scores; the written report could not be generated.",
    },
    strengths: collect("strengths", 5),
    weaknesses: collect("weaknesses", 5),
    missedKeywords: collect("missingKeywords", 10),
    resumeImprovements: [],
    practiceAreas: collect("improvementTips", 5),
    studyRoadmap: [],
    summary: "The written summary could not be generated. Your scores and the feedback on each question below are complete.",
    detailedFeedback: "",
  };
}

/**
 * Generate deep executive performance report
 * @param {Object} session
 * @param {Object} user
 * @returns {Promise<Object>}
 */
export async function generateExecutiveReport(session, user) {
  const startTime = Date.now();
  const role = session.role || "Target profession";
  const experienceLevel = session.experienceLevel || "mid";

  // Summarize questions and evaluations
  const performanceNotes = summarizeSessionPerformanceNotes(session.questions || []);

  const qaSummary = session.questions.map((q) => ({
    number: q.questionNumber,
    followUp: Boolean(q.isFollowUp),
    question: q.questionText,
    type: q.questionType,
    category: q.category,
    cognitiveLevel: q.cognitiveLevel || 2,
    answer: q.userAnswer || q.transcribedText || (q.skipped ? "(Skipped)" : "(Not reached: the interview ended before they could answer)"),
    skipped: Boolean(q.skipped),
    score: q.evaluation?.score || 0,
    toneScore: q.evaluation?.toneScore ?? null,
    abuseLevel: q.evaluation?.abuseLevel || q.evaluation?.signals?.abuse?.level || "none",
    deliveryFlags: q.evaluation?.deliveryFlags || [],
    policyFlags: q.evaluation?.policyFlags || [],
    strengths: q.evaluation?.strengths || [],
    weaknesses: q.evaluation?.weaknesses || [],
    missingKeywords: q.evaluation?.missingKeywords || [],
    keyPoints: (q.evaluation?.keyPoints || []).map(({ point, status }) => `${status}: ${point}`),
    factualErrors: (q.evaluation?.factualErrors || []).map(({ claim, correction }) => ({ claim, correction })),
    starBreakdown: q.evaluation?.starBreakdown || null,
  }));

  const formatGuidance = {
    behavioral: `INTERVIEW FORMAT: BEHAVIORAL. The candidate was NOT asked technical questions — do not penalize or comment on missing technical knowledge. Interpret the competency fields as: technicalDepth → quality of judgment and decisions in their stories; architecturalTradeoffs → scope and complexity of situations handled; evidenceAndGrounding → ownership and measurable results; starProblemSolving → STAR structure; communicationSignal → clarity. The growth roadmap should target behavioral skills and storytelling, not technical topics.`,
    "resume-based": "INTERVIEW FORMAT: RESUME-BASED. Judge how well the candidate can defend and explain the work on their own resume; resume suggestions should fix claims they could not back up.",
    "job-description": "INTERVIEW FORMAT: JOB-DESCRIPTION. Judge fit against the job's requirements; name which requirements they demonstrated and which they did not.",
    mixed: "INTERVIEW FORMAT: MIXED. Weigh technical and behavioral answers separately before combining them.",
    technical: "INTERVIEW FORMAT: TECHNICAL. No behavioral questions were asked; base starProblemSolving on how they structured technical problem-solving.",
  }[session.interviewType] || "";

  // The overall score is computed in code from the per-question scores; the model must use it.
  const totals = computeOverallScore(session.questions);
  const measured = computeCompetencies(session.questions);
  const topics = computeTopicScores(session.questions);

  const systemPrompt = `You are a Principal Engineering Bar Raiser and Hiring Committee Lead generating an Executive Interview Performance Report for a ${experienceLevel.toUpperCase()} target occupation described in the user data.
${formatGuidance}
${getInterviewRoleGuidance(role, experienceLevel, session)}

YOUR JOB: write the report that explains scores the system has already measured. You do not set scores.
1. Base every statement on what the candidate actually said. Each strength and weakness names the question or the detail it comes from.
2. Be consistent with the per-question results: something marked "covered" is not a weakness, something marked "wrong" or "missed" is not a strength. If an answer was factually wrong, say so plainly with the correction.
3. Judge against the ${experienceLevel} level. Do not criticize missing senior-level depth that the questions did not ask for.
4. Be direct, not harsh: no inflated praise for weak answers, no invented faults in correct ones. Skipped questions count as 0. A question marked "Not reached" was never answered because the interview ended: it is not scored, so never call it skipped or hold it against them.
5. Spoken answers are auto-transcribed: never criticize misheard words.
6. Never invent numbers, employers, projects or achievements, including in resume suggestions.
7. If policyFlags include "non_english", say that English is required. If they show abuse or gaming, add one neutral conduct note to weaknesses. Never mention cameras or cheating; integrity is reported separately.

MEASURED SCORES (explain these, do not change them):
- Overall: ${totals.overallScore}/100 (${totals.answered} main questions answered, ${totals.skipped} skipped; follow-ups count inside their main question)
- Competencies: ${JSON.stringify(measured.radarCompetencies)}
- Topics: ${JSON.stringify(topics)}
- Session notes: ${JSON.stringify(performanceNotes)}

${SCORE_CALIBRATION}

PRACTICE READINESS INDICATOR ONLY, never an actual hiring decision. Legacy recommendation labels are retained for compatibility.
HIRING RECOMMENDATION: strong-hire needs 88+ with no weak answers; hire needs 75+; maybe is 60-74; no-hire is 40-59; strong-no-hire is below 40.

Return ONLY a JSON object. Keep each summary or feedback to 1-2 sentences:
{
  "hiringRecommendation": { "recommendation": "strong-hire|hire|maybe|no-hire|strong-no-hire", "confidence": 0-100, "reasoning": "2 sentences" },
  "radarCompetencies": {
    "technicalDepth": { "summary": "why this score" },
    "architecturalTradeoffs": { "summary": "why this score" },
    "evidenceAndGrounding": { "summary": "why this score" },
    "starProblemSolving": { "summary": "why this score" },
    "communicationSignal": { "summary": "why this score" }
  },
  "skillBreakdown": {
    "communication": { "feedback": "" },
    "technicalKnowledge": { "feedback": "" },
    "problemSolving": { "feedback": "" }
  },
  "topicBreakdown": [{ "skillName": "exact topic name from the list above", "feedback": "" }],
  "strengths": ["up to 4, fewer if there are fewer real ones"],
  "weaknesses": ["up to 4"],
  "missedKeywords": ["up to 8 concepts they should have mentioned"],
  "resumeImprovements": ["up to 3 suggestions based on work they described"],
  "practiceAreas": ["up to 4 topics to practise"],
  "studyRoadmap": [{ "day": "Days 1-3", "focus": "specific to their gaps", "recommendedResource": "a real, well-known resource" }],
  "summary": "one paragraph",
  "detailedFeedback": "one or two paragraphs"
}
"studyRoadmap" covers 14 days in 3 steps.`;

  const userPrompt = `${careerContextData(session)}\n
INTERVIEW QUESTIONS & ANSWERS DATA:
${JSON.stringify(qaSummary)}

TOTAL TIME: ${session.totalDurationSeconds || 0} seconds
ROLE: ${role} (${experienceLevel})

Generate the complete executive report JSON.`;

  try {
    let response;
    let parsed = null;
    // One extra try when the reply is cut off or not valid JSON; API errors are retried inside chatCompletion.
    for (let attempt = 0; attempt < 2 && !parsed; attempt++) {
      response = await openaiService.chatCompletion(systemPrompt, userPrompt, {
        model: OPENAI_LUNA_MODEL,
        temperature: 0.3,
        maxTokens: MAX_REPORT_TOKENS,
        json: true,
      });
      parsed = openaiService.parseJsonObject(response);
      if (!parsed) {
        logger.error("Interview report reply was not usable JSON", new Error(`finish_reason: ${response.finishReason}`), { attempt }, "INTERVIEW_REPORT");
      }
    }
    const usedFallback = !parsed;
    parsed ??= buildFallbackReport(session);

    const responseTime = Date.now() - startTime;

    if (user?._id) {
      try {
        await AIUsage.create({
          userId: user._id,
          aiProvider: "openai",
          aiModel: OPENAI_LUNA_MODEL,
          feature: "ai_interview",
          countTowardsQuota: false,
          tokensUsed: response.tokenUsage?.totalTokens || 0,
          cost: response.cost?.amount || 0,
          responseTime,
          status: usedFallback ? "error" : "success",
          metadata: { action: "executive_report" },
        });
      } catch (_) {}
    }

    return { ...parsed, performanceNotes };
  } catch (error) {
    logger.error("Error generating executive report", error, {}, "INTERVIEW_REPORT");
    const fallback = buildFallbackReport(session);
    if (performanceNotes.hasConductIssue) {
      fallback.weaknesses = [
        "One or more answers triggered a conduct/policy score cap. Review those responses.",
        ...(fallback.weaknesses || []),
      ].slice(0, 5);
    }
    return { ...fallback, performanceNotes };
  }
}

export default {
  generateExecutiveReport,
};
