import CareerProfile from "../models/CareerProfile.model.js";
import { buildCareerContext, cleanCareerText, validateCareerFields } from "../services/career-context.service.js";
import {OPENAI_LUNA_MODEL} from "../config/openaiModels.js";
import InterviewSession from "../models/InterviewSession.model.js";
import InterviewResult from "../models/InterviewResult.model.js";
import Resume from "../models/Resume.model.js";
import * as interviewService from "../services/interview.service.js";
import * as interviewStateManager from "../services/interview-state.service.js";
import { getInterviewAccess, sendInterviewAccessDenied, startInterviewWithAccess } from "../services/interview-access.service.js";
import * as sarvamService from "../services/sarvam.service.js";
import {transcribeAudioWithAI} from "../services/openai.service.js";
import {transcribeWithSarvamChunked} from "../services/sarvam-stt-chunked.service.js";
import axios from "axios";
import FormData from "form-data";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import logger from "../utils/logger.js";
import { EVENT_WEIGHTS, normalizeProctoringEvent } from "../services/proctoring-scoring.js";
import { appendProctoringEvent, checkOfflineProctoring } from "../services/proctoring.service.js";

import {
  buildGenerationConfig, finishPendingEvaluations, getQuestionPlan, getRecentInterviewHistory, prepareNextInterviewQuestion, saveInterviewTurn,
  scheduleInterviewWork, validateInterviewTurn,
} from "../services/interview-progression.service.js";
import { SPARE_TOPICS, questionProgress } from "../services/interview-pacing.service.js";
import { estimateQuestionCount, getAnswerTimeLimitSec, SENIORITY_BASELINES } from "../services/interview-difficulty.service.js";
import { isAdaptiveTurnsEnabled, planOpeningQuestion } from "../services/interview-conversation.service.js";
import { createTurnToken, timingAnomalyFor, verifyTurnToken } from "../services/interview-integrity.service.js";
import { normalizeProctoringLevel } from "../services/proctoring-events.js";
import { applyStrictReportScoring, computeOverallScore, gradeFor } from "../services/interview-scoring.service.js";
import {
  getLastFrameAt, markFrameAccepted, parseFrameImage, resolveScreenSharePolicy, screenFramePath, validateScreenFrame,
  writeScreenFrame,
} from "../services/screen-share.service.js";
import {
  analyzeScreenFrame, eventsForAnalysis, filterCooldown, isBlockingCheck, sessionAnalysisState, shouldAnalyzeFrame,
  takePrecheckBudget,
} from "../services/screen-analysis.service.js";
import User from "../models/User.model.js";

// v2 adds the screen-capture line (security plan S1.5); v3 adds the AI screen check and score cap.
const PROCTORING_CONSENT_VERSION = "2026-11-23.3";
const FACE_CONTINUITY_CONSENT_VERSION = "2026-12-06.1";

// Screen sharing is mandatory only for TPO-assigned assessments (not linked to sessions yet).
const isScreenShareRequired = () => false;

// Only the Shubh voice is offered; older clients may still send other persona ids.
const SUPPORTED_PERSONAS = new Set(["shubh"]);

function toQuestionPayload(question, sessionId) {
  return {
    turnToken: sessionId ? createTurnToken(sessionId, question.questionNumber) : undefined,
    number: question.questionNumber,
    text: question.questionText,
    type: question.questionType,
    category: question.category,
    cognitiveLevel: question.cognitiveLevel,
    cognitiveMeta: question.cognitiveMeta,
    difficulty: question.difficulty,
    answerTimeLimitSec: getAnswerTimeLimitSec(question),
    isFollowUp: Boolean(question.isFollowUp),
    leadIn: question.acknowledgmentBridge || "",
    audio: null,
  };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Interview Controller
 * Handles all interview-related API endpoints
 */

/**
 * Get interview configuration options
 * GET /api/interview/config
 */
export const getInterviewConfig = async (req, res) => {
  try {
    const config = {
      interviewTypes: [
        {
          id: "resume-based",
          name: "Resume-Based Interview",
          description: "Questions derived from your resume",
        },
        {
          id: "job-description",
          name: "Job Description Interview",
          description: "Questions based on a job posting",
        },
        {
          id: "technical",
          name: "Technical Interview",
          description: "Role-specific technical questions",
        },
        {
          id: "behavioral",
          name: "Behavioral Interview",
          description: "STAR-based situational questions",
        },
        {
          id: "mixed",
          name: "Mixed Interview",
          description: "Combination of technical and behavioral",
        },
      ],
      roles: interviewService.getAvailableRoles(),
      experienceLevels: interviewService.getExperienceLevels(),
      limits: interviewService.getInterviewLimits(),
      modes: [
        {id: "text", name: "Text Mode", description: "Type your answers"},
        {
          id: "voice",
          name: "Voice Mode",
          description: "Speak your answers (requires microphone)",
        },
        {
          id: "live",
          name: "Live Interview",
          description:
            "Real-time conversation with AI interviewer (voice-to-voice)",
          requiresTTS: true,
        },
      ],
      ttsAvailable: true, // Always true - Browser TTS (Web Speech API) is always available as fallback
    };

    res.json({success: true, data: config});
  } catch (error) {
    logger.error("Get interview config error", error, {}, "INTERVIEW");
    res
      .status(500)
      .json({success: false, error: "Failed to get interview configuration"});
  }
};

export const getAccess = async (req, res) => {
  try {
    res.set("Cache-Control", "no-store");
    res.json({ success: true, data: await getInterviewAccess(req.user) });
  } catch (error) {
    logger.error("Failed to check interview access", error, {}, "INTERVIEW");
    res.status(500).json({ success: false, error: "Failed to check interview access" });
  }
};

/**
 * Create a new interview session
 * POST /api/interview/sessions
 */
export const createSession = async (req, res) => {
  try {
    const userId = req.user.userId || req.user._id;
    const access = await getInterviewAccess(req.user);
    if (!access.canStart) return sendInterviewAccessDenied(res, access);

    const {
      interviewType,
      role: rawRole,
      experienceLevel = "mid",
      mode = "text",
      resumeId,
      jobDescription,
      targetSkills = [],
      totalQuestions = 10,
      interviewDuration,
      voiceEngineUsed = "sarvam",
      personaUsed = "shubh",
      interviewLanguage = "unknown",
      proctoringLevel,
      proctoringConsent,
      screenShare: screenShareInput,
      targetCompany = "",
    } = req.body;

    // Difficulty is selected by the experience-based agenda, not by clients.
    const difficulty = "adaptive";
    const careerFields = validateCareerFields(req.body);
    const role = cleanCareerText(rawRole);
    if (typeof rawRole !== "string" || rawRole.length > 160 || !role) return res.status(400).json({ success: false, error: "Enter a target role (at most 160 characters)" });
    if (!["fresher", "junior", "mid", "senior", "lead"].includes(experienceLevel)) return res.status(400).json({ success: false, error: "Invalid experience level" });
    if (!Array.isArray(targetSkills) || targetSkills.length > 40 || targetSkills.some((skill) => typeof skill !== "string" || skill.length > 160)) return res.status(400).json({ success: false, error: "Target skills must be a list of at most 40 skills" });
    if (jobDescription !== undefined && (typeof jobDescription !== "string" || jobDescription.length > 20000)) return res.status(400).json({ success: false, error: "Job description must contain at most 20000 characters" });
    const profile = await CareerProfile.findOne({ userId }).lean();
    const careerContext = buildCareerContext({ ...careerFields, role, experienceLevel, profile, jobDescription, targetCompany, difficulty, interviewType, targetSkills: targetSkills.length ? targetSkills : undefined });

    // Validate required fields
    if (!interviewType || !role) {
      return res.status(400).json({
        success: false,
        error: "Interview type and role are required",
      });
    }

    if (normalizeProctoringLevel(proctoringLevel) === "proctored" && !proctoringConsent?.accepted) {
      return res.status(400).json({
        success: false,
        error: "Proctored interviews require accepting the monitoring terms",
      });
    }

    const screenSharePolicy = resolveScreenSharePolicy({
      level: normalizeProctoringLevel(proctoringLevel),
      screenShare: screenShareInput,
      required: isScreenShareRequired(req),
    });
    if (!screenSharePolicy.ok) {
      return res.status(400).json({ success: false, error: screenSharePolicy.error, code: "SCREEN_SHARE_REQUIRED" });
    }

    // Validate interview type
    const validTypes = [
      "resume-based",
      "job-description",
      "technical",
      "behavioral",
      "mixed",
    ];
    if (!validTypes.includes(interviewType)) {
      return res.status(400).json({
        success: false,
        error: `Invalid interview type. Must be one of: ${validTypes.join(
          ", "
        )}`,
      });
    }

    // Get resume text if resume-based interview
    let resumeText = "";
    if (resumeId || interviewType === "resume-based") {
      if (!resumeId) {
        return res.status(400).json({
          success: false,
          error: "Resume ID is required for resume-based interviews",
        });
      }

      const resume = await Resume.findOne({_id: resumeId, userId});
      if (!resume) {
        return res.status(404).json({
          success: false,
          error: "Resume not found",
        });
      }

      resumeText = resume.rawText || convertResumeToText(resume);
    }

    // Validate job description for JD-based interviews
    if (interviewType === "job-description" && !jobDescription) {
      return res.status(400).json({
        success: false,
        error: "Job description is required for job-description interviews",
      });
    }

    // Question count follows the chosen duration: spoken turns get 2-3 min each.
    const durationBasedCount = estimateQuestionCount(interviewDuration, mode);
    const clampedTotalQuestions = durationBasedCount ??
      Math.min(Math.max(Number(totalQuestions) || 10, 2), 15);
    const durationMinutes = durationBasedCount ? Math.min(Number(interviewDuration), 60) : clampedTotalQuestions * 2.5 + 2;
    const { recentCategories, recentQuestions } = await getRecentInterviewHistory(userId);
    const syllabus = interviewService.generateInterviewSyllabus({
      role,
      careerContext,
      difficulty,
      experienceLevel,
      interviewType,
      resumeText,
      jobDescription,
      totalQuestions: clampedTotalQuestions,
      spareTopics: SPARE_TOPICS,
      targetSkills,
      recentCategories,
    });

    // Create session
    const session = new InterviewSession({
      userId,
      interviewType,
      role,
      branch: careerContext.branch,
      customBranch: careerContext.customBranch,
      professionalDomain: careerContext.professionalDomain,
      targetCompany: cleanCareerText(targetCompany),
      difficulty,
      careerContext,
      experienceLevel,
      mode,
      resumeId,
      resumeText,
      jobDescription,
      targetSkills,
      totalQuestions: clampedTotalQuestions,
      durationMinutes,
      syllabus,
      recentQuestions,
      currentCognitiveLevel: syllabus[0]?.cognitiveLevel || SENIORITY_BASELINES[experienceLevel].defaultLevel,
      status: "created",
      voiceEngineUsed: mode === "text" ? "none" : voiceEngineUsed,
      personaUsed: mode === "text" ? "standard" : SUPPORTED_PERSONAS.has(personaUsed) ? personaUsed : "shubh",
      interviewLanguage: sarvamService.normalizeSttLanguage(interviewLanguage),
      aiModel: selectAIModel(req.user),
      proctoringLevel: normalizeProctoringLevel(proctoringLevel),
      proctoringConsent: proctoringConsent?.accepted ? {
        acceptedAt: new Date(),
        version: normalizeProctoringLevel(proctoringLevel) === "proctored" && proctoringConsent.faceContinuity === true
          ? FACE_CONTINUITY_CONSENT_VERSION
          : PROCTORING_CONSENT_VERSION,
        level: normalizeProctoringLevel(proctoringLevel),
      } : undefined,
      integrity: { turnTokens: true },
      screenShare: screenSharePolicy.screenShare,
      metadata: {
        browserInfo: req.headers["user-agent"],
        ipAddress: req.ip,
      },
    });

    await session.save();

    console.log(
      `✅ Interview session created: ${session._id} for user ${userId}`
    );

    res.status(201).json({
      success: true,
      data: {
        sessionId: session._id,
        interviewType: session.interviewType,
        role: session.role,
        experienceLevel: session.experienceLevel,
        mode: session.mode,
        totalQuestions: session.totalQuestions,
        status: session.status,
        proctoringLevel: session.proctoringLevel,
      },
    });
  } catch (error) {
    logger.error("Create session error", error, {}, "INTERVIEW");
    res
      .status(error.status || 500)
      .json({success: false, error: error.status === 400 ? error.message : "Failed to create interview session"});
  }
};

/**
 * Start an interview session and get first question
 * POST /api/interview/sessions/:sessionId/start
 */
export const startSession = async (req, res) => {
  try {
    const {sessionId} = req.params;
    const userId = req.user.userId || req.user._id;

    let session = await InterviewSession.findOne({_id: sessionId, userId});
    if (!session) {
      return res.status(404).json({success: false, error: "Session not found"});
    }

    let started = false;
    if (session.status === interviewStateManager.STATES.CREATED) {
      const access = await getInterviewAccess(req.user);
      if (!access.canStart) {
        // Another request may have just started this same session.
        if (String(access.activeSessionId) !== sessionId) return sendInterviewAccessDenied(res, access);
        session = await InterviewSession.findOne({_id: sessionId, userId});
      } else {
        const firstPlan = getQuestionPlan(session);
        const questionData = await interviewService.generateQuestion(
          buildGenerationConfig(session, firstPlan, 1),
          req.user
        );
        const outcome = await startInterviewWithAccess(req.user, sessionId, {
          questionText: questionData.question,
          questionType: firstPlan.questionType,
          category: firstPlan.category,
          difficulty: firstPlan.difficulty,
          cognitiveLevel: firstPlan.cognitiveLevel,
          cognitiveMeta: firstPlan.cognitiveMeta,
          syllabusPhase: firstPlan.syllabusPhase,
        });
        if (outcome.access) return sendInterviewAccessDenied(res, outcome.access);
        session = outcome.session;
        started = outcome.started;
      }
    }

    if (!session) return res.status(404).json({ success: false, error: "Session not found" });
    const currentQuestion = session.questions.at(-1);
    if (session.status !== interviewStateManager.STATES.IN_PROGRESS || !currentQuestion) {
      return res.status(409).json({ success: false, error: "This interview cannot be started." });
    }

    res.json({
      success: true,
      data: {
        sessionId: session._id,
        status: session.status,
        startedAt: session.startedAt,
        mode: session.mode,
        currentQuestion: toQuestionPayload(currentQuestion, session._id),
        progress: {
          current: currentQuestion.questionNumber,
          total: session.totalQuestions,
          percentage: Math.round((currentQuestion.questionNumber / session.totalQuestions) * 100),
        },
      },
    });
    if (started) {
      void prepareNextInterviewQuestion(session, req.user).catch((error) => {
        console.warn("Could not prepare the next interview question:", error.message);
      });
    }
  } catch (error) {
    logger.error("Start session error", error, {}, "INTERVIEW");
    res
      .status(500)
      .json({success: false, error: "Failed to start interview session"});
  }
};

function sendInterviewTurn(res, turn, questionNumber, user, receivedAt) {
  res.json({ success: true, data: turn.data });
  scheduleInterviewWork(turn, questionNumber, user);
  if (turn.accepted && receivedAt) void recordTimingCheck(turn.session, questionNumber, receivedAt);
}

// Server-measured answer time; flagged for review, never blocks the turn.
async function recordTimingCheck(session, questionNumber, receivedAt) {
  try {
    const event = timingAnomalyFor(session, questionNumber, receivedAt);
    if (event) await appendProctoringEvent(session._id, event);
  } catch (error) {
    console.warn("Timing integrity check failed:", error.message);
  }
}

function rejectInvalidTurnToken(res, session, questionNumber, token) {
  if (verifyTurnToken(session, questionNumber, token)) return false;
  res.status(403).json({ success: false, error: "This question is not active for your session. Please refresh the interview." });
  return true;
}

function sendTurnError(res, error, fallbackMessage) {
  if (error.status === 400 || error.status === 409) {
    return res.status(error.status).json({ success: false, error: error.message });
  }
  logger.error(fallbackMessage, error, {}, "INTERVIEW");
  return res.status(500).json({ success: false, error: fallbackMessage });
}

export const submitAnswer = async (req, res) => {
  const receivedAt = new Date();
  try {
    const { sessionId } = req.params;
    const { answer, questionNumber, answerMode = "text", turnToken } = req.body;
    const userId = req.user.userId || req.user._id;
    if (typeof answer !== "string" || answer.trim().length < 10) {
      return res.status(400).json({
        success: false, error: "Please provide a more detailed answer (at least 10 characters)",
      });
    }
    const session = await InterviewSession.findOne({ _id: sessionId, userId });
    if (!session) return res.status(404).json({ success: false, error: "Session not found" });

    if (rejectInvalidTurnToken(res, session, questionNumber, turnToken)) return;

    const turn = await saveInterviewTurn(session, questionNumber, { answer: answer.trim(), answerMode });
    sendInterviewTurn(res, turn, questionNumber, req.user, receivedAt);
  } catch (error) {
    sendTurnError(res, error, "Failed to process your answer");
  }
};

export const skipQuestion = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { questionNumber, turnToken } = req.body;
    const userId = req.user.userId || req.user._id;
    const session = await InterviewSession.findOne({ _id: sessionId, userId });
    if (!session) return res.status(404).json({ success: false, error: "Session not found" });
    if (rejectInvalidTurnToken(res, session, questionNumber, turnToken)) return;

    const turn = await saveInterviewTurn(session, questionNumber, { skipped: true });
    sendInterviewTurn(res, turn, questionNumber, req.user);
  } catch (error) {
    sendTurnError(res, error, "Failed to skip question");
  }
};

/**
 * Complete interview and generate report
 * POST /api/interview/sessions/:sessionId/complete
 */
export const completeSession = async (req, res) => {
  try {
    const {sessionId} = req.params;
    const userId = req.user.userId || req.user._id;

    let session = await InterviewSession.findOne({_id: sessionId, userId});
    if (!session) {
      return res.status(404).json({success: false, error: "Session not found"});
    }

    // Idempotency: Return existing result immediately if already generated
    const existingResult = await InterviewResult.findOne({sessionId});
    if (existingResult) {
      return res.json({success: true, data: existingResult});
    }

    if (["created", "abandoned"].includes(session.status)) {
      return res.status(400).json({ success: false, error: "This interview cannot be completed." });
    }

    if (session.status !== interviewStateManager.STATES.COMPLETED) {
      try {
        await interviewStateManager.transitionTo(session, interviewStateManager.STATES.COMPLETED, "User completed session");
      } catch (error) {
        if (!interviewStateManager.isStateConflict(error)) throw error;
        const current = await InterviewSession.findById(session._id);
        if (current?.status !== interviewStateManager.STATES.COMPLETED) {
          return res.status(409).json({ success: false, error: "The interview changed. Please try again." });
        }
      }
    }
    session = await finishPendingEvaluations(await InterviewSession.findById(session._id));

    // Generate comprehensive report with safe fallback
    let reportData;
    try {
      reportData = await interviewService.generateReport(session, req.user);
    } catch (reportErr) {
      logger.error("Error generating LLM report, using fallback evaluation", reportErr, {}, "INTERVIEW");
      const evaluatedQuestions = session.questions.filter((q) => q.evaluation && !q.skipped);
      reportData = {
        topicBreakdown: [],
        strengths: evaluatedQuestions.flatMap((q) => q.evaluation?.strengths || []).slice(0, 5),
        weaknesses: evaluatedQuestions.flatMap((q) => q.evaluation?.weaknesses || []).slice(0, 5),
        missedKeywords: [],
        resumeImprovements: [],
        practiceAreas: [],
        summary: "The detailed report could not be generated. Your score comes from the feedback on each question.",
        detailedFeedback: "",
      };
    }

    // Event requests may have arrived while answers/report generation were running.
    const auditSession = await InterviewSession.findById(sessionId)
      .select("proctoringSummary proctoringEvents screenShare proctoringLevel").lean();

    // Strict scoring: the score, grade and recommendation are decided in code, not by the model.
    reportData = applyStrictReportScoring(reportData, {
      questions: session.questions,
      proctoringSummary: auditSession?.proctoringSummary,
    });
    const finalScore = reportData.overallScore;

    // Calculate metrics
    const answeredQuestions = session.questions.filter(
      (q) => q.userAnswer || q.transcribedText
    ).length;
    const mainProgress = questionProgress(session);
    const skippedQuestions = session.questions.filter((q) => q.skipped).length;
    const questionsAboveThreshold = session.questions.filter(
      (q) => (q.evaluation?.score || 0) >= 70
    ).length;
    const totalTime = session.questions.reduce(
      (sum, q) => sum + (q.timeSpentSeconds || 0),
      0
    );
    const avgTimePerQuestion =
      answeredQuestions > 0 ? Math.round(totalTime / answeredQuestions) : 0;

    // Get previous result for comparison
    const previousResult = await InterviewResult.findOne({
      userId,
      role: session.role,
      sessionId: {$ne: sessionId},
    }).sort({createdAt: -1});

    // Calculate percentile
    let percentile = null;
    try {
      percentile = await InterviewResult.calculatePercentile(session.role, finalScore);
    } catch (_) {}

    // Create result document
    const result = new InterviewResult({
      userId,
      sessionId: session._id,
      overallScore: finalScore,
      grade: reportData.grade,
      scoring: reportData.scoring,
      radarCompetencies: reportData.radarCompetencies || {},
      studyRoadmap: reportData.studyRoadmap || [],
      skillBreakdown: reportData.skillBreakdown || [],
      topicBreakdown: reportData.topicBreakdown || [],
      strengths: reportData.strengths || [],
      weaknesses: reportData.weaknesses || [],
      expectedKeywords: [],
      mentionedKeywords: [],
      missedKeywords: reportData.missedKeywords || [],
      resumeImprovements: reportData.resumeImprovements || [],
      practiceAreas: reportData.practiceAreas || [],
      summary: reportData.summary || "Interview completed.",
      detailedFeedback: reportData.detailedFeedback || "",
      overallFeedback: reportData.summary || reportData.detailedFeedback || "Great effort! Review the detailed breakdown below.",
      performanceNotes: reportData.performanceNotes || {
        abuseFlags: [],
        essayLikeAnswers: 0,
        avgFillersPerAnswer: 0,
        policyCapCount: 0,
        hasConductIssue: false,
      },
      metrics: {
        // Main questions; follow-ups belong to the question they follow.
        totalQuestions: mainProgress.total,
        answeredQuestions: mainProgress.answered,
        skippedQuestions,
        averageTimePerQuestion: avgTimePerQuestion,
        totalDuration: session.totalDurationSeconds || 0,
        questionsAboveThreshold,
      },
      comparisonData: {
        previousScore: previousResult?.overallScore,
        scoreChange: previousResult
          ? finalScore - previousResult.overallScore
          : null,
        percentileRank: percentile,
        trend: previousResult
          ? finalScore > previousResult.overallScore
            ? "improving"
            : finalScore < previousResult.overallScore
            ? "declining"
            : "stable"
          : null,
      },
      interviewType: session.interviewType,
      role: session.role,
      experienceLevel: session.experienceLevel,
      aiModel: session.aiModel || "gpt-4",
      hiringRecommendation: reportData.hiringRecommendation || "Consider",
      isPremiumAnalysis: ["pro", "campus"].includes(session.accessTier) || (!session.accessTier && isPremiumUser(req.user)),
      videoRecordingUrl: session.videoRecordingUrl || null,
      proctoringAudit: {
        integrityScore: auditSession.proctoringSummary?.integrityScore ?? 100,
        flagCounts: auditSession.proctoringSummary?.flagCounts || {
          phone: 0,
          gaze: 0,
          multipleFaces: 0,
          absent: 0,
          tabSwitch: 0,
        },
        verdict: auditSession.proctoringSummary?.verdict || "VERIFIED_CLEAN",
        events: (auditSession.proctoringEvents || []).map((e) => ({
          timestampSeconds: e.timestampSeconds,
          eventType: e.eventType,
          severity: e.severity,
          confidence: e.confidence,
          durationMs: e.durationMs,
          evidenceCount: e.evidenceCount,
          faceCount: e.faceCount,
          detectorVersion: e.detectorVersion,
          meta: e.meta,
          snapshotUrl: e.snapshotUrl,
          details: e.details,
        })),
        screenShare: toScreenShareAudit(auditSession),
      },
    });

    try {
      await result.save();
    } catch (error) {
      if (error.code !== 11000) throw error;
      const savedResult = await InterviewResult.findOne({sessionId});
      if (!savedResult) throw error;
      return res.json({success: true, data: savedResult});
    }

    console.log(`✅ Interview completed and report generated: ${session._id}`);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    logger.error("Complete session error", error, {}, "INTERVIEW");
    res
      .status(500)
      .json({success: false, error: "Failed to generate interview report"});
  }
};

/**
 * Get session details
 * GET /api/interview/sessions/:sessionId
 */
export const getSession = async (req, res) => {
  try {
    const {sessionId} = req.params;
    const userId = req.user.userId || req.user._id;

    const session = await InterviewSession.findOne({
      _id: sessionId,
      userId,
    }).select("-preparedQuestion -recentQuestions").populate("resumeId", "resumeTitle name");

    if (!session) {
      return res.status(404).json({success: false, error: "Session not found"});
    }

    res.json({success: true, data: session});
  } catch (error) {
    logger.error("Get session error", error, {}, "INTERVIEW");
    res.status(500).json({success: false, error: "Failed to get session"});
  }
};

/**
 * Get interview result
 * GET /api/interview/results/:sessionId
 */
export const getResult = async (req, res) => {
  try {
    const {sessionId} = req.params;
    const userId = req.user.userId || req.user._id;

    let result = await InterviewResult.findOne({sessionId, userId});
    const session = await InterviewSession.findOne({_id: sessionId, userId});

    if (!session) {
      return res.status(404).json({success: false, error: "Session not found"});
    }

    // If result document doesn't exist yet (e.g. abandoned or in-progress session), generate partial summary from session evaluations
    if (!result && session) {
      const evaluatedQuestions = session.questions.filter(
        (q) => q.evaluation && typeof q.evaluation.score === "number"
      );
      const { overallScore: avgScore, counted } = computeOverallScore(session.questions);

      result = {
        _id: `partial-${session._id}`,
        sessionId: session._id,
        userId: session.userId,
        overallScore: avgScore,
        grade: counted ? gradeFor(avgScore) : "N/A",
        status: session.status,
        skillScores: [],
        strengths: evaluatedQuestions
          .flatMap((q) => q.evaluation?.strengths || [])
          .slice(0, 5),
        weaknesses: evaluatedQuestions
          .flatMap((q) => q.evaluation?.weaknesses || [])
          .slice(0, 5),
        isPartial: true,
      };
    }

    res.json({
      success: true,
      data: {
        result,
        session,
      },
    });
  } catch (error) {
    logger.error("Get result error", error, {}, "INTERVIEW");
    res.status(500).json({success: false, error: "Failed to get result"});
  }
};

/**
 * Get user's interview history
 * GET /api/interview/history
 */
export const getHistory = async (req, res) => {
  try {
    const userId = req.user.userId || req.user._id;
    const {limit = 10, skip = 0, status} = req.query;

    const sessions = await InterviewSession.getUserHistory(userId, {
      limit: parseInt(limit),
      skip: parseInt(skip),
      status,
    });

    // Get results for completed sessions
    const completedSessionIds = sessions
      .filter((s) => s.status === "completed")
      .map((s) => s._id);

    const results = await InterviewResult.find({
      sessionId: {$in: completedSessionIds},
    }).select("sessionId overallScore grade");

    const resultsMap = new Map(results.map((r) => [r.sessionId.toString(), r]));

    // Combine session data with results
    const history = sessions.map((session) => ({
      ...session,
      result: resultsMap.get(session._id.toString()) || null,
    }));

    // Get total count
    const totalCount = await InterviewSession.countDocuments({
      userId,
      ...(status && {status}),
    });

    res.json({
      success: true,
      data: {
        interviews: history,
        pagination: {
          total: totalCount,
          limit: parseInt(limit),
          skip: parseInt(skip),
          hasMore: totalCount > parseInt(skip) + parseInt(limit),
        },
      },
    });
  } catch (error) {
    logger.error("Get history error", error, {}, "INTERVIEW");
    res
      .status(500)
      .json({success: false, error: "Failed to get interview history"});
  }
};

/**
 * Get user's interview statistics
 * GET /api/interview/stats
 */
export const getStats = async (req, res) => {
  try {
    const userId = req.user.userId || req.user._id;

    const stats = await InterviewSession.getUserStats(userId);

    // Get improvement trend
    const trend = await InterviewResult.getImprovementTrend(userId, 10);

    res.json({
      success: true,
      data: {
        ...stats,
        improvementTrend: trend,
      },
    });
  } catch (error) {
    logger.error("Get stats error", error, {}, "INTERVIEW");
    res.status(500).json({success: false, error: "Failed to get statistics"});
  }
};

/**
 * Abandon/cancel an interview session
 * POST /api/interview/sessions/:sessionId/abandon
 */
/**
 * Pause interview session
 * POST /api/interview/sessions/:sessionId/pause
 */
export const pauseSession = async (req, res) => {
  try {
    const {sessionId} = req.params;
    const userId = req.user.userId || req.user._id;

    const session = await InterviewSession.findOne({_id: sessionId, userId});
    if (!session) {
      return res.status(404).json({success: false, error: "Session not found"});
    }

    await interviewStateManager.transitionTo(session, interviewStateManager.STATES.PAUSED, "User paused session");

    res.json({success: true, message: "Interview session paused", status: session.status});
  } catch (error) {
    logger.error("Pause session error", error, {}, "INTERVIEW");
    res.status(400).json({success: false, error: error.message});
  }
};

/**
 * Resume interview session
 * POST /api/interview/sessions/:sessionId/resume
 */
export const resumeSession = async (req, res) => {
  try {
    const {sessionId} = req.params;
    const userId = req.user.userId || req.user._id;

    const session = await InterviewSession.findOne({_id: sessionId, userId});
    if (!session) {
      return res.status(404).json({success: false, error: "Session not found"});
    }

    await interviewStateManager.transitionTo(session, interviewStateManager.STATES.IN_PROGRESS, "User resumed session");

    res.json({success: true, message: "Interview session resumed", status: session.status});
  } catch (error) {
    logger.error("Resume session error", error, {}, "INTERVIEW");
    res.status(400).json({success: false, error: error.message});
  }
};

export const abandonSession = async (req, res) => {
  try {
    const {sessionId} = req.params;
    const userId = req.user.userId || req.user._id;

    const session = await InterviewSession.findOne({_id: sessionId, userId});
    if (!session) {
      return res.status(404).json({success: false, error: "Session not found"});
    }

    if (session.status === interviewStateManager.STATES.COMPLETED) {
      return res
        .status(400)
        .json({success: false, error: "Cannot abandon a completed session"});
    }

    try {
      await interviewStateManager.transitionTo(session, interviewStateManager.STATES.ABANDONED, "User abandoned session");
    } catch (err) {
      return res.status(400).json({success: false, error: err.message});
    }

    res.json({success: true, message: "Interview session abandoned"});
  } catch (error) {
    logger.error("Abandon session error", error, {}, "INTERVIEW");
    res.status(500).json({success: false, error: "Failed to abandon session"});
  }
};

// Helper functions

function convertResumeToText(resume) {
  const parts = [];

  if (resume.name) parts.push(`Name: ${resume.name}`);
  if (resume.summary) parts.push(`Summary: ${resume.summary}`);

  if (resume.skills?.length) {
    const skills = resume.skills
      .map((s) => `${s.category}: ${s.items?.join(", ")}`)
      .join("; ");
    parts.push(`Skills: ${skills}`);
  }

  if (resume.experience?.length) {
    const exp = resume.experience
      .map(
        (e) =>
          `${e.title} at ${e.company} (${e.startDate} - ${
            e.endDate
          }): ${e.bullets?.join(". ")}`
      )
      .join(" | ");
    parts.push(`Experience: ${exp}`);
  }

  if (resume.education?.length) {
    const edu = resume.education
      .map((e) => `${e.degree} in ${e.field} from ${e.institution}`)
      .join("; ");
    parts.push(`Education: ${edu}`);
  }

  if (resume.projects?.length) {
    const proj = resume.projects
      .map((p) => `${p.name}: ${p.description} (${p.technologies?.join(", ")})`)
      .join(" | ");
    parts.push(`Projects: ${proj}`);
  }

  return parts.join("\n\n");
}

function selectAIModel(user) {
  return OPENAI_LUNA_MODEL;
}

function isPremiumUser(user) {
  return user.role === "admin" || (user.subscription?.tier === "pro" && user.hasActiveSubscription?.());
}

/**
 * Store the candidate's self-introduction and re-plan question 1 from it, so the
 * interview opens with a reaction to who they are rather than a canned question.
 * POST /api/interview/sessions/:sessionId/introduction
 * Body: { introduction: string }
 */
export const submitIntroduction = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const userId = req.user.userId || req.user._id;
    const introduction = typeof req.body.introduction === "string"
      ? req.body.introduction.trim().slice(0, 4000)
      : "";
    if (introduction.length < 4) {
      return res.status(400).json({ success: false, error: "Introduction is too short" });
    }

    const session = await InterviewSession.findOne({ _id: sessionId, userId });
    if (!session) return res.status(404).json({ success: false, error: "Session not found" });
    if (![interviewStateManager.STATES.IN_PROGRESS, interviewStateManager.STATES.PAUSED].includes(session.status)) {
      return res.status(400).json({ success: false, error: `Cannot update a session with status: ${session.status}` });
    }

    const first = session.questions[0];
    const stillOnFirstQuestion = first && session.questions.length === 1 && !first.userAnswer && !first.skipped;
    if (!stillOnFirstQuestion || session.candidateIntroduction) {
      // Duplicate or late request: keep the current question as-is.
      return res.json({ success: true, data: { currentQuestion: toQuestionPayload(session.questions.at(-1), session._id) } });
    }

    const opening = isAdaptiveTurnsEnabled()
      ? await planOpeningQuestion({ session, introduction, userId: session.userId })
      : null;
    // Q1 is asked only now: restart its server-side clock for timing checks.
    const update = { candidateIntroduction: introduction, "questions.0.startedAt": new Date() };
    if (opening) {
      update["questions.0.questionText"] = opening.questionText;
      update["questions.0.acknowledgmentBridge"] = opening.acknowledgmentBridge;
    }

    const updated = await InterviewSession.findOneAndUpdate({
      _id: session._id,
      userId,
      "questions.1": { $exists: false },
      "questions.0.userAnswer": { $in: ["", null] },
      "questions.0.skipped": { $ne: true },
    }, { $set: update, $inc: { __v: 1 } }, { new: true });

    const current = (updated || session).questions.at(-1);
    res.json({ success: true, data: { currentQuestion: toQuestionPayload(current, session._id), adapted: Boolean(updated && opening) } });
  } catch (error) {
    logger.error("Submit introduction error", error, {}, "INTERVIEW");
    res.status(500).json({ success: false, error: "Failed to process introduction" });
  }
};

/**
 * Submit voice answer (audio file)
 * POST /api/interview/sessions/:sessionId/voice-answer
 */
export const submitVoiceAnswer = async (req, res) => {
  const receivedAt = new Date();
  try {
    const { sessionId } = req.params;
    const questionNumber = Number(req.body.questionNumber);
    const userId = req.user.userId || req.user._id;
    const session = await InterviewSession.findOne({ _id: sessionId, userId });
    if (!session) return res.status(404).json({ success: false, error: "Session not found" });

    if (rejectInvalidTurnToken(res, session, questionNumber, req.body.turnToken)) return;
    const replay = validateInterviewTurn(session, questionNumber);
    if (replay) return sendInterviewTurn(res, { session, data: replay, accepted: false }, questionNumber, req.user);

    const audioFile = req.file;
    if (!audioFile?.buffer?.length) {
      return res.status(400).json({ success: false, error: "No audio recorded. Please record your answer and try again." });
    }
    const transcription = await transcribeInterviewAnswer(audioFile, req.body);
    if (!transcription) {
      return res.status(422).json({ success: false, error: "Could not transcribe the audio. You can retry or record the answer again." });
    }

    const text = transcription.text;
    const wordCount = text.split(/\s+/).filter(Boolean).length;
    // Short clarification commands only — keep the threshold tight so real answers aren't misclassified.
    const request = wordCount > 0 && wordCount <= 8 && (
      /^(repeat\b|can you repeat\b|please repeat\b|say that again\b|what was the question\b)/i.test(text) ? "repeat" :
      /^(clarify\b|can you clarify\b|what do you mean\b|i don.t understand\b)/i.test(text) ? "clarify" : null
    );
    if (session.mode === "live" && request) {
      return res.json({ success: true, data: { transcription, questionRequest: request } });
    }

    if (text.trim().length < 10) {
      return res.status(422).json({
        success: false,
        error: "No clear speech detected. Please record your answer again.",
        code: "NO_SPEECH",
      });
    }

    const turn = await saveInterviewTurn(session, questionNumber, { answer: text, answerMode: "voice", transcription });
    sendInterviewTurn(res, turn, questionNumber, req.user, receivedAt);
  } catch (error) {
    sendTurnError(res, error, "Failed to process voice answer");
  }
};

async function transcribeInterviewAnswer(audioFile, body) {
  const engine = body.voiceEngine || body.engine || process.env.VOICE_ENGINE_PREFERENCE || "auto";
  const clientText = typeof body.clientTranscript === "string" ? body.clientTranscript.trim() : "";
  const seconds = Number(body.durationSeconds);
  const duration = Number.isFinite(seconds) && seconds > 0 ? seconds : null;
  const audio = { filename: audioFile.originalname, mimetype: audioFile.mimetype };
  const fromClient = clientText.length >= 4 ? { text: clientText, duration, provider: "client-web-speech" } : null;
  if (engine === "browser" && fromClient) return fromClient;

  const whisperFallback = async (buffer, opts = {}) =>
    transcribeAudioWithAI(buffer, {
      filename: opts.filename || audio.filename,
      mimetype: opts.mimetype || audio.mimetype,
    });

  const providers = {
    sarvam: async () => {
      if (!sarvamService.isAvailable()) {
        throw new Error("Sarvam STT is not configured");
      }
      return transcribeWithSarvamChunked(audioFile.buffer, {
        ...audio,
        durationSeconds: duration,
        language_code: body.languageCode,
        whisperFallback,
      });
    },
    "openai-whisper": async () => ({
      text: await whisperFallback(audioFile.buffer, audio),
      language: "unknown",
      provider: "openai-whisper",
    }),
    "local-whisper": async () => {
      const url = process.env.VOICE_SERVICE_URL || process.env.ML_SERVICE_URL || "http://localhost:5001";
      const form = new FormData();
      form.append("audio", audioFile.buffer, { filename: audio.filename, contentType: audio.mimetype });
      const { data } = await axios.post(`${url}/transcribe`, form, {
        headers: form.getHeaders(),
        timeout: Math.max(60000, Math.round((duration || 60) * 1000)),
      });
      return {
        text: data.data?.text,
        language: data.data?.language,
        languageProbability: data.data?.language_probability,
        provider: "local-whisper",
      };
    },
  };

  const order = sarvamService.isAvailable() ? ["sarvam", "openai-whisper"] : ["openai-whisper"];
  if (engine === "local" || engine === "local-whisper") order.unshift("local-whisper");
  else if (process.env.NODE_ENV !== "production" || process.env.VOICE_SERVICE_URL || process.env.ML_SERVICE_URL) {
    order.push("local-whisper");
  }

  for (const provider of order) {
    try {
      const result = await providers[provider]();
      const text = result.text?.trim();
      if (text) {
        return {
          ...result,
          text,
          provider: result.provider || provider,
          duration: result.durationSeconds ?? duration,
        };
      }
    } catch (error) {
      console.warn(`Interview transcription via ${provider} failed:`, error.message);
    }
  }
  return fromClient;
}

/**
 * Record a client-detected proctoring event
 * POST /api/interview/sessions/:sessionId/proctoring/event
 */
export const recordProctoringEvent = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const userId = req.user.userId || req.user._id;
    const {
      eventType,
      severity = "medium",
      timestampSeconds = 0,
      details = "",
      snapshotData = null,
    } = req.body;

    const validEvents = Object.keys(EVENT_WEIGHTS);

    if (!validEvents.includes(eventType)) {
      return res.status(400).json({ success: false, error: "Invalid proctoring event type" });
    }
    if (!["low", "medium", "high"].includes(severity)) {
      return res.status(400).json({ success: false, error: "Invalid proctoring severity" });
    }

    const session = await InterviewSession.findOne({ _id: sessionId, userId });
    if (!session) {
      return res.status(404).json({ success: false, error: "Session not found" });
    }

    if (session.status !== "in-progress") {
      return res.status(409).json({ success: false, error: "Proctoring requires an active session" });
    }

    const proctored = session.proctoringLevel === "proctored";
    if (eventType === "CONTINUITY_UNVERIFIED" && !proctored) {
      return res.status(400).json({ success: false, error: "Face continuity requires a proctored session" });
    }
    const continuityOnly = proctored && (eventType === "IDENTITY_SWITCH" || eventType === "CONTINUITY_UNVERIFIED");

    // Optional snapshot image processing (if client provided base64 data URL)
    let snapshotUrl = null;
    if (!continuityOnly && snapshotData && typeof snapshotData === "string" && snapshotData.startsWith("data:image")) {
      try {
        const matches = snapshotData.match(/^data:image\/([a-zA-Z0-9]+);base64,(.+)$/);
        if (matches) {
          const ext = matches[1] === "jpeg" ? "jpg" : matches[1];
          const buffer = Buffer.from(matches[2], "base64");
          const snapshotsDir = path.join(__dirname, "..", "uploads", "interviews", "snapshots");
          if (!fs.existsSync(snapshotsDir)) {
            fs.mkdirSync(snapshotsDir, { recursive: true });
          }
          const filename = `snap-${sessionId}-${Date.now()}.${ext}`;
          fs.writeFileSync(path.join(snapshotsDir, filename), buffer);
          snapshotUrl = `/uploads/interviews/snapshots/${filename}`;
        }
      } catch (snapErr) {
        console.warn("⚠️ Failed to persist proctoring snapshot:", snapErr.message);
      }
    }

    const meta = !continuityOnly ? req.body.meta : eventType === "IDENTITY_SWITCH"
      ? { signal: "face-geometry-continuity", rechecked: req.body.meta?.rechecked === true }
      : { reason: req.body.meta?.reason === "baseline_missing" ? "baseline_missing" : "clear_face_gap" };
    const eventRecord = normalizeProctoringEvent({ ...req.body, meta, snapshotUrl });
    const updated = await appendProctoringEvent(sessionId, eventRecord, { userId });
    if (!updated) {
      return res.status(409).json({ success: false, error: "Session is no longer active" });
    }

    logger.proctor(sessionId, eventType, details || "Proctoring flag logged", {
      severity,
      confidence: eventRecord.confidence,
      timestampSeconds: Number(timestampSeconds) || 0,
      hasSnapshot: Boolean(snapshotUrl),
    });

    res.json({
      success: true,
      data: {
        summary: updated.proctoringSummary,
        event: eventRecord,
      },
    });
  } catch (error) {
    logger.error("Record proctoring event error", error, {}, "INTERVIEW");
    res.status(500).json({ success: false, error: "Failed to record proctoring event" });
  }
};

function toScreenShareAudit(session) {
  const share = session.screenShare;
  if (!share || session.proctoringLevel !== "proctored") return undefined;
  return {
    status: share.status,
    required: Boolean(share.required),
    stoppedMsTotal: share.stoppedMsTotal || 0,
    frames: (share.frames || []).map((frame) => ({
      id: String(frame._id),
      reason: frame.reason,
      timestampSeconds: frame.timestampSeconds,
    })),
  };
}

/**
 * Store one screen frame (proctored mode).
 * POST /api/interview/sessions/:sessionId/proctoring/screen-frame
 */
export const uploadScreenFrame = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const userId = req.user.userId || req.user._id;
    const session = await InterviewSession.findOne({ _id: sessionId, userId })
      .select("status proctoringLevel screenShare.frames._id")
      .lean();
    if (!session) return res.status(404).json({ success: false, error: "Session not found" });
    const frame = validateScreenFrame({
      session,
      imageData: req.body?.imageData,
      reason: req.body?.reason,
      timestampSeconds: req.body?.timestampSeconds,
      lastFrameAt: getLastFrameAt(sessionId),
    });
    if (!frame.ok) return res.status(frame.status).json({ success: false, error: frame.error });
    markFrameAccepted(sessionId);
    const file = await writeScreenFrame(sessionId, frame.buffer, frame.ext);
    const updated = await InterviewSession.findOneAndUpdate(
      { _id: sessionId, userId, status: "in-progress" },
      { $push: { "screenShare.frames": { reason: frame.reason, timestampSeconds: frame.timestampSeconds, file, bytes: frame.buffer.length } } },
      { new: true, projection: { "screenShare.frames": { $slice: -1 } } }
    );
    if (!updated) return res.status(409).json({ success: false, error: "Session is no longer active" });
    const frameId = String(updated.screenShare.frames[0]._id);

    // Vision check: another meeting sharing this screen, or meeting / chat / AI apps open.
    const analysisState = sessionAnalysisState(sessionId);
    const frameIndex = session.screenShare?.frames?.length || 0;
    let check;
    if (shouldAnalyzeFrame({ reason: frame.reason, frameIndex, analyzedCount: analysisState.analyzed })) {
      analysisState.analyzed += 1;
      const task = checkScreenFrame({ sessionId, userId, frame, frameId, analysisState });
      if (isBlockingCheck(frame.reason)) check = await task;
      else void task;
    }
    res.status(201).json({ success: true, data: { frameId, ...(check ? { check } : {}) } });
  } catch (error) {
    logger.error("Screen frame upload error", error, {}, "INTERVIEW");
    res.status(500).json({ success: false, error: "Failed to store screen frame" });
  }
};

/**
 * Check the shared screen on the monitoring screen, before the session exists.
 * The image is analysed and discarded (not stored); nothing is logged.
 * POST /api/interview/screen-check  { imageData }
 * → { checked, issues[] }  (checked=false: the check could not run; the client must not block on it)
 */
export const precheckScreen = async (req, res) => {
  try {
    const userId = req.user.userId || req.user._id;
    const image = parseFrameImage(req.body?.imageData);
    if (!image.ok) return res.status(image.status).json({ success: false, error: image.error });
    if (!takePrecheckBudget(userId)) {
      return res.status(429).json({ success: false, error: "Too many screen checks. Wait a few minutes and try again." });
    }
    try {
      const analysis = await analyzeScreenFrame(image.buffer, image.ext);
      const { issues } = eventsForAnalysis(analysis);
      return res.json({ success: true, data: { checked: true, issues } });
    } catch (error) {
      console.warn("Screen pre-check failed:", error.message);
      return res.json({ success: true, data: { checked: false, issues: [] } });
    }
  } catch (error) {
    logger.error("Screen pre-check error", error, {}, "INTERVIEW");
    res.status(500).json({ success: false, error: "Failed to check the screen" });
  }
};

/**
 * Run the vision check on a stored frame. Start and recheck frames only report issues to the
 * candidate (so they can fix them); every other frame logs what it finds as evidence.
 * @returns {Promise<{ checked: boolean, issues: string[] }>}
 */
async function checkScreenFrame({ sessionId, userId, frame, frameId, analysisState }) {
  try {
    const analysis = await analyzeScreenFrame(frame.buffer, frame.ext);
    const { issues, events } = eventsForAnalysis(analysis, {
      timestampSeconds: frame.timestampSeconds, frameId, reason: frame.reason,
    });
    if (!isBlockingCheck(frame.reason)) {
      for (const event of filterCooldown(events, analysisState)) {
        await appendProctoringEvent(sessionId, normalizeProctoringEvent(event), { userId });
        logger.proctor(sessionId, event.eventType, event.details, { severity: event.severity, confidence: event.confidence });
      }
    }
    return { checked: true, issues };
  } catch (error) {
    console.warn("Screen frame vision check failed:", error.message);
    return { checked: false, issues: [] };
  }
}

/**
 * Record a change in the screen share (stopped, resumed, surface).
 * POST /api/interview/sessions/:sessionId/proctoring/screen-share
 */
export const updateScreenShareStatus = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const userId = req.user.userId || req.user._id;
    const { status, stoppedMs } = req.body || {};
    const set = {};
    if (["monitor", "window", "browser", "unknown", "unavailable", "declined", "off"].includes(status)) set["screenShare.status"] = status;
    const inc = {};
    const stopped = Number(stoppedMs);
    if (Number.isFinite(stopped) && stopped > 0) inc["screenShare.stoppedMsTotal"] = Math.min(stopped, 6 * 60 * 60 * 1000);
    if (!Object.keys(set).length && !Object.keys(inc).length) return res.status(400).json({ success: false, error: "Nothing to update" });
    const updated = await InterviewSession.findOneAndUpdate(
      { _id: sessionId, userId, status: "in-progress", proctoringLevel: "proctored" },
      { ...(Object.keys(set).length && { $set: set }), ...(Object.keys(inc).length && { $inc: inc }) },
      { new: true, projection: { "screenShare.status": 1, "screenShare.stoppedMsTotal": 1 } }
    );
    if (!updated) return res.status(409).json({ success: false, error: "Session is not an active proctored session" });
    res.json({ success: true, data: { status: updated.screenShare.status, stoppedMsTotal: updated.screenShare.stoppedMsTotal } });
  } catch (error) {
    logger.error("Screen share status error", error, {}, "INTERVIEW");
    res.status(500).json({ success: false, error: "Failed to update screen share" });
  }
};

/**
 * Serve one screen frame to the candidate or an admin. Never cached.
 * GET /api/interview/sessions/:sessionId/screen-frames/:frameId
 */
export const getScreenFrame = async (req, res) => {
  try {
    const { sessionId, frameId } = req.params;
    const userId = req.user.userId || req.user._id;
    const session = await InterviewSession.findById(sessionId).select("userId screenShare.frames").lean();
    if (!session) return res.status(404).json({ success: false, error: "Not found" });
    if (String(session.userId) !== String(userId)) {
      const viewer = await User.findById(userId).select("role").lean();
      if (viewer?.role !== "admin") return res.status(403).json({ success: false, error: "Access denied" });
      logger.info?.(`Admin ${userId} viewed screen frame ${frameId} of session ${sessionId}`);
    }
    const frame = (session.screenShare?.frames || []).find((item) => String(item._id) === frameId);
    const filePath = frame && screenFramePath(sessionId, frame.file);
    if (!filePath || !fs.existsSync(filePath)) return res.status(404).json({ success: false, error: "Frame not available" });
    res.set("Cache-Control", "private, no-store");
    res.type(path.extname(filePath));
    fs.createReadStream(filePath).pipe(res);
  } catch (error) {
    logger.error("Screen frame read error", error, {}, "INTERVIEW");
    res.status(500).json({ success: false, error: "Failed to load screen frame" });
  }
};

export const getCameraSnapshot = async (req, res) => {
  try {
    const { sessionId, filename } = req.params;
    if (!/^snap-[a-f0-9]{24}-\d+\.(webp|jpg|jpeg|png)$/i.test(filename) ||
        !filename.startsWith(`snap-${sessionId}-`)) {
      return res.status(404).json({ success: false, error: "Snapshot not available" });
    }
    const userId = req.user.userId || req.user._id;
    const session = await InterviewSession.findById(sessionId).select("userId proctoringEvents.snapshotUrl").lean();
    if (!session) return res.status(404).json({ success: false, error: "Snapshot not available" });
    if (String(session.userId) !== String(userId)) {
      const viewer = await User.findById(userId).select("role").lean();
      if (viewer?.role !== "admin") return res.status(403).json({ success: false, error: "Access denied" });
    }
    const snapshotUrl = `/uploads/interviews/snapshots/${filename}`;
    if (!session.proctoringEvents?.some((event) => event.snapshotUrl === snapshotUrl)) {
      return res.status(404).json({ success: false, error: "Snapshot not available" });
    }
    const filePath = path.join(__dirname, "..", "uploads", "interviews", "snapshots", filename);
    if (!fs.existsSync(filePath)) return res.status(404).json({ success: false, error: "Snapshot not available" });
    res.set("Cache-Control", "private, no-store");
    return res.sendFile(filePath);
  } catch (error) {
    logger.error("Camera snapshot read error", error, {}, "INTERVIEW");
    return res.status(500).json({ success: false, error: "Failed to load snapshot" });
  }
};

export const recordProctoringHeartbeat = async (req, res) => {
  try {
    const userId = req.user.userId || req.user._id;
    const session = await InterviewSession.findOne({ _id: req.params.sessionId, userId }).lean();
    if (!session) return res.status(404).json({ success: false, error: "Session not found" });
    if (session.status !== "in-progress") return res.status(409).json({ success: false, error: "Session is not active" });
    // Check the previous gap BEFORE acknowledging recovery, including after a server restart.
    await checkOfflineProctoring(session);
    const now = new Date();
    const healthy = req.body.detectorHealthy === true;
    const set = {
      "proctoringHeartbeat.enabled": true,
      "proctoringHeartbeat.lastReceivedAt": now,
      "proctoringHeartbeat.detectorVersion": typeof req.body.detectorVersion === "string" ? req.body.detectorVersion.slice(0, 100) : "unknown",
    };
    if (healthy) {
      set["proctoringHeartbeat.lastSeenAt"] = now;
      set["proctoringHeartbeat.offline"] = false;
    } else if (!session.proctoringHeartbeat?.lastSeenAt) {
      set["proctoringHeartbeat.lastSeenAt"] = now;
    }
    const updated = await InterviewSession.findOneAndUpdate({ _id: session._id, userId, status: "in-progress" }, { $set: set }, { new: true });
    if (!updated) return res.status(409).json({ success: false, error: "Session is not active" });
    res.json({ success: true, data: { summary: updated.proctoringSummary, offline: updated.proctoringHeartbeat.offline } });
  } catch (error) {
    logger.error("Proctoring heartbeat error", error, {}, "INTERVIEW");
    res.status(500).json({ success: false, error: "Failed to record proctoring heartbeat" });
  }
};

/**
 * Upload the recorded interview session video
 * POST /api/interview/sessions/:sessionId/video-recording
 */
export const uploadVideoRecording = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const userId = req.user.userId || req.user._id;

    if (!req.file) {
      return res.status(400).json({ success: false, error: "No video file provided" });
    }

    const session = await InterviewSession.findOne({ _id: sessionId, userId });
    if (!session) {
      return res.status(404).json({ success: false, error: "Session not found" });
    }

    const videoUrl = `/uploads/interviews/${req.file.filename}`;
    session.hasVideoRecording = true;
    session.videoRecordingUrl = videoUrl;
    await session.save();

    // If an InterviewResult already exists, synchronize the video recording URL
    await InterviewResult.findOneAndUpdate(
      { sessionId: session._id },
      { $set: { videoRecordingUrl: videoUrl } }
    ).catch(() => {});

    console.log(`🎥 Video recording uploaded for session ${sessionId}: ${videoUrl}`);

    res.json({
      success: true,
      data: {
        videoRecordingUrl: videoUrl,
        sizeBytes: req.file.size,
      },
    });
  } catch (error) {
    logger.error("Upload video recording error", error, {}, "INTERVIEW");
    res.status(500).json({ success: false, error: "Failed to upload video recording" });
  }
};

export default {
  getInterviewConfig,
  createSession,
  startSession,
  submitAnswer,
  submitVoiceAnswer,
  submitIntroduction,
  skipQuestion,
  completeSession,
  getSession,
  getResult,
  getHistory,
  getStats,
  abandonSession,
  recordProctoringEvent,
  recordProctoringHeartbeat,
  uploadVideoRecording,
};
