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
  SCORE_CALIBRATION, computeOverallScore, gradeFor, performanceLevelFor, recommendationFor,
} from "./interview-scoring.service.js";
import { summarizeSessionPerformanceNotes } from "./interview-evaluator.service.js";

/** Report used when the AI report fails: built only from the stored answer scores, nothing invented. */
function buildFallbackReport(session) {
  const totals = computeOverallScore(session.questions);
  const score = totals.overallScore;
  const evaluated = session.questions.filter((q) => q.evaluation && !q.skipped);
  const competency = (summary) => ({ score, summary });
  const skill = (feedback) => ({ score, feedback });
  return {
    overallScore: score,
    grade: gradeFor(score),
    performanceLevel: performanceLevelFor(score),
    hiringRecommendation: {
      recommendation: recommendationFor(score, totals),
      confidence: 40,
      reasoning: "Based only on the per-question scores; the detailed report could not be generated.",
    },
    radarCompetencies: {
      technicalDepth: competency("See the per-question feedback."),
      architecturalTradeoffs: competency("See the per-question feedback."),
      evidenceAndGrounding: competency("See the per-question feedback."),
      starProblemSolving: competency("See the per-question feedback."),
      communicationSignal: competency("See the per-question feedback."),
    },
    skillBreakdown: {
      communication: skill("See the per-question feedback."),
      technicalKnowledge: skill("See the per-question feedback."),
      problemSolving: skill("See the per-question feedback."),
      situationalAwareness: skill("See the per-question feedback."),
      culturalFit: skill("See the per-question feedback."),
    },
    topicBreakdown: [],
    strengths: evaluated.flatMap((q) => q.evaluation?.strengths || []).slice(0, 5),
    weaknesses: evaluated.flatMap((q) => q.evaluation?.weaknesses || []).slice(0, 5),
    missedKeywords: [...new Set(evaluated.flatMap((q) => q.evaluation?.missingKeywords || []))].slice(0, 10),
    resumeImprovements: [],
    practiceAreas: [],
    studyRoadmap: [],
    summary: "The detailed report could not be generated. Your score comes from the feedback on each question.",
    detailedFeedback: "",
  };
}

function parseReportResponse(responseText, fallback = {}) {
  try {
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    return JSON.parse(responseText);
  } catch (err) {
    logger.error("Failed to parse report AI response", err, {}, "INTERVIEW_REPORT");
    return fallback;
  }
}

/**
 * Generate deep executive performance report
 * @param {Object} session
 * @param {Object} user
 * @returns {Promise<Object>}
 */
export async function generateExecutiveReport(session, user) {
  const startTime = Date.now();
  const role = session.role || "Software Engineer";
  const experienceLevel = session.experienceLevel || "mid";

  // Summarize questions and evaluations
  const performanceNotes = summarizeSessionPerformanceNotes(session.questions || []);

  const qaSummary = session.questions.map((q) => ({
    number: q.questionNumber,
    question: q.questionText,
    type: q.questionType,
    category: q.category,
    cognitiveLevel: q.cognitiveLevel || 2,
    answer: q.userAnswer || q.transcribedText || "(Skipped)",
    skipped: Boolean(q.skipped),
    score: q.evaluation?.score || 0,
    toneScore: q.evaluation?.toneScore ?? null,
    abuseLevel: q.evaluation?.abuseLevel || q.evaluation?.signals?.abuse?.level || "none",
    deliveryFlags: q.evaluation?.deliveryFlags || [],
    policyFlags: q.evaluation?.policyFlags || [],
    strengths: q.evaluation?.strengths || [],
    weaknesses: q.evaluation?.weaknesses || [],
    missingKeywords: q.evaluation?.missingKeywords || [],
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

  const systemPrompt = `You are a Principal Engineering Bar Raiser and Hiring Committee Lead generating an Executive Interview Performance Report for a ${experienceLevel.toUpperCase()} ${role}.
${formatGuidance}

REPORT OBJECTIVES:
1. Provide a rigorous, evidence-based assessment.
2. Evaluate across the 5 Core Technical Competencies:
   - Technical Depth & Correctness (0-100)
   - Architectural Trade-offs & Scalability (0-100)
   - Evidence & Grounding in Real Systems (0-100)
   - STAR Behavioral & Problem Solving (0-100)
   - Communication Signal & Conciseness (0-100)
3. Generate a personalized 14-Day Growth Roadmap with targeted topics and resources.
4. Provide Resume Optimization Suggestions based on projects/technologies demonstrated.
5. Language Policy Assessment: English is the mandatory interview language. If candidate answers contained non-English responses, reflect this in Communication Signal deductions, weaknesses, and hiring recommendations.
6. STRICTNESS: you are a bar raiser, not a coach. Skipped questions count as 0. Do not round up, do not reward effort, and do not describe a weak answer as "solid" or "good". Every strength must point to something the candidate actually said.
7. Tone & delivery: use toneScore / deliveryFlags / essay-like notes for Communication Signal. Do NOT invent camera cheating or change scores based on proctoring — integrity is a separate lane.
8. Conduct: if policyFlags or abuseLevel indicate gaming/abuse, keep scores low (already capped per question) and mention a neutral "conduct / policy" note in weaknesses. Hiring recommendation should primarily follow content quality; only treat severe conduct as a hard no-hire signal.

SESSION PERFORMANCE NOTES (server heuristics):
${JSON.stringify(performanceNotes)}

${SCORE_CALIBRATION}

OVERALL SCORE: the system has already computed overallScore = ${totals.overallScore} from the per-question scores (${totals.answered} answered, ${totals.skipped} skipped). Use exactly this value. Each competency and skill score must be supported by the answers and stay within 15 points of it unless one area is clearly weaker.
HIRING RECOMMENDATION: strong-hire needs 88+ with no weak answers; hire needs 75+; maybe is 60-74; no-hire is 40-59; strong-no-hire is below 40.

OUTPUT FORMAT (JSON ONLY — the numbers below are placeholders showing the shape, not typical values):
{
  "overallScore": ${totals.overallScore},
  "grade": "A|B|C|D",
  "performanceLevel": "Excellent|Good|Average|Needs Improvement",
  "hiringRecommendation": {
    "recommendation": "strong-hire|hire|maybe|no-hire|strong-no-hire",
    "confidence": 85,
    "reasoning": "Executive summary of why this recommendation was reached"
  },
  "radarCompetencies": {
    "technicalDepth": { "score": 82, "summary": "Demonstrated solid understanding of indexing and memory management." },
    "architecturalTradeoffs": { "score": 75, "summary": "Identified primary trade-offs, could go deeper into failure modes." },
    "evidenceAndGrounding": { "score": 70, "summary": "Cited some production metrics; needs more concrete scale numbers." },
    "starProblemSolving": { "score": 80, "summary": "Clear personal ownership in conflict scenarios." },
    "communicationSignal": { "score": 85, "summary": "Structured and direct communication without unnecessary fluff." }
  },
  "skillBreakdown": {
    "communication": { "score": 85, "feedback": "Clear and articulate delivery." },
    "technicalKnowledge": { "score": 82, "feedback": "Strong core fundamentals." },
    "problemSolving": { "score": 78, "feedback": "Methodical decomposition of trade-offs." },
    "situationalAwareness": { "score": 80, "feedback": "Mature engineering perspective." },
    "culturalFit": { "score": 85, "feedback": "Collaborative, ownership-driven mindset." }
  },
  "topicBreakdown": [
    { "skillName": "Distributed Systems", "score": 75, "questionsAsked": 2, "feedback": "Good handle on caching; study consensus." }
  ],
  "strengths": ["Top strength with specific evidence", "Another demonstrated strength"],
  "weaknesses": ["Primary technical blind spot", "Secondary area for improvement"],
  "missedKeywords": ["keyword1", "keyword2"],
  "resumeImprovements": [
    "Translate project discussion in Q2 into a resume bullet: 'Engineered Redis caching layer reducing API P99 latency by 45%'",
    "Highlight specific metrics and user scale in past project bullets."
  ],
  "practiceAreas": ["Distributed Consensus (Raft/Paxos)", "Database Sharding & Partitioning"],
  "studyRoadmap": [
    { "day": "Days 1-3", "focus": "Deep dive into Raft consensus and split-brain recovery", "recommendedResource": "Designing Data-Intensive Applications (Chapter 8-9)" },
    { "day": "Days 4-7", "focus": "Hands-on database indexing and query plan analysis", "recommendedResource": "Use The Index, Luke! & PostgreSQL EXPLAIN guides" },
    { "day": "Days 8-14", "focus": "System design mock rounds under high-scale constraints", "recommendedResource": "High Scalability architecture case studies" }
  ],
  "summary": "Executive summary paragraph of overall interview performance.",
  "detailedFeedback": "In-depth technical review analyzing the candidate's strengths and areas for growth."
}`;

  const userPrompt = `
INTERVIEW QUESTIONS & ANSWERS DATA:
${JSON.stringify(qaSummary, null, 2)}

TOTAL TIME: ${session.totalDurationSeconds || 0} seconds
ROLE: ${role} (${experienceLevel})

Generate the complete executive report JSON.`;

  try {
    const response = await openaiService.chatCompletion(systemPrompt, userPrompt, {
      model: OPENAI_LUNA_MODEL,
      temperature: 0.3,
      maxTokens: 2200,
    });

    const parsed = parseReportResponse(response.text, buildFallbackReport(session));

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
          status: "success",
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
