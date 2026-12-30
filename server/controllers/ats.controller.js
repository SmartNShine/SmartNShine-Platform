import CareerProfile from "../models/CareerProfile.model.js";
import { validateCareerFields } from "../services/career-context.service.js";
import logger from "../utils/logger.js";
import PDFParser from "pdf-parse/lib/pdf-parse.js";
import mammoth from "mammoth";
import * as aiRouter from "../services/aiRouter.service.js";
import Resume from "../models/Resume.model.js";
import ATSScan from "../models/ATSScan.model.js";
import ATSAnalysis, { getJobDescriptionPreview } from "../models/ATSAnalysis.model.js";
import { isValidObjectId } from "mongoose";
import { snapshotResume } from "../services/resumeTailoring.service.js";
import { getATSProviderBillingError } from "../utils/atsProviderErrors.js";

const analysisStrings = (value) => Array.isArray(value)
  ? value.filter((item) => typeof item === "string")
  : [];

/**
 * Analyze resume against job description
 * POST /api/ats/analyze-resume
 */
export const analyzeResume = async (req, res) => {
  try {
    const {jobDescription = "", resumeId, useCareerProfile} = req.body;
    const careerFields = validateCareerFields(req.body);
    const resumeFile = req.file;

    if (typeof jobDescription !== "string" || jobDescription.length > 20000) return res.status(400).json({ error: "Job description must be text of at most 20000 characters" });

    let resumeText = "";
    let source;
    let sourceResumeId;
    let sourceLabel;
    const userId = req.user._id || req.user.userId;
    const careerProfile = await CareerProfile.findOne({ userId }).lean();
    let contextResume;

    // Extract resume text from uploaded file, career profile, or database
    if (useCareerProfile === "true" || useCareerProfile === true) {
      const CareerProfile = (await import("../models/CareerProfile.model.js")).default;
      const {exportProfileToResumeFormat} = await import("../services/career.service.js");
      const profile = await CareerProfile.findOne({userId});
      if (!profile) {
        return res.status(404).json({error: "Career Profile not found"});
      }
      const resumeData = exportProfileToResumeFormat(profile);
      contextResume = resumeData;
      resumeText = convertResumeDataToText(resumeData);
      sourceLabel = "Career Profile";
    } else if (resumeFile) {
      sourceLabel = resumeFile.originalname || "Uploaded resume";
      // Extract text from uploaded file
      if (resumeFile.mimetype === "application/pdf") {
        const pdfData = await PDFParser(resumeFile.buffer);
        resumeText = pdfData.text;
      } else if (
        resumeFile.mimetype ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      ) {
        const result = await mammoth.extractRawText({
          buffer: resumeFile.buffer,
        });
        resumeText = result.value;
      } else {
        return res.status(400).json({error: "Unsupported file format"});
      }
    } else if (resumeId) {
      if (typeof resumeId !== "string" || !isValidObjectId(resumeId)) {
        return res.status(400).json({error: "Invalid resume ID"});
      }
      const resume = await Resume.findOne({_id: resumeId, userId}).lean();
      if (!resume) {
        return res.status(404).json({error: "Resume not found"});
      }

      // Convert resume data to text
      resumeText = convertResumeDataToText(resume);
      contextResume = resume;
      source = snapshotResume(resume);
      sourceResumeId = resume._id;
      sourceLabel = resume.resumeTitle || "Saved resume";
    } else {
      return res
        .status(400)
        .json({error: "Either Career Profile, resume file, or resume ID is required"});
    }

    if (!resumeText || !resumeText.trim()) {
      return res
        .status(400)
        .json({error: "Could not extract text from resume"});
    }

    // Get user object for AI routing
    const User = (await import("../models/User.model.js")).default;
    const user = req.user.subscription ? req.user : await User.findById(userId);

    if (!user) {
      return res.status(401).json({error: "User not found"});
    }

    // Analyze resume vs job description using AI Router
    console.log(
      `🤖 Analyzing resume against job description with AI Router (User tier: ${
        user.subscription?.tier || "free"
      })...`
    );
    const startTime = Date.now();
    const {
      data: analysis,
      tokenUsage,
      aiModel,
    } = await aiRouter.analyzeJobMatch(resumeText, jobDescription, user, { ...careerFields, profile: careerProfile, resumeData: contextResume });
    const responseTime = Date.now() - startTime;

    console.log(`✅ ATS analysis completed using ${aiModel} model`);

    // AI usage is already tracked by aiRouter.analyzeJobMatch

    let scan;
    let tailoringUnavailable;
    const presentKeywords = analysisStrings(analysis.present_keywords);
    const missingKeywords = analysisStrings(analysis.missing_keywords);
    const uploadedText = !source && resumeFile && ![true, "true"].includes(useCareerProfile) ? resumeText : undefined;
    if (jobDescription.trim() && (source || uploadedText) && jobDescription.length <= 20_000 &&
        Buffer.byteLength(JSON.stringify(source || uploadedText)) <= 500_000) {
      try {
        scan = await ATSScan.create({
          userId, source, sourceResumeId, uploadedText, jobDescription,
          presentKeywords: presentKeywords.slice(0, 20),
          missingKeywords: missingKeywords.slice(0, 20),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        });
      } catch (error) {
        logger.error("Could not retain ATS tailoring snapshot", null, { errorName: error.name }, "ATS");
        tailoringUnavailable = "Tailoring is temporarily unavailable. Run a new scan to try again.";
      }
    } else if (source || uploadedText) {
      tailoringUnavailable = "This resume or job description is too long for tailoring. Shorten it and run a new scan.";
    }
    let savedAnalysis;
    try {
      savedAnalysis = await ATSAnalysis.create({
        _id: scan?._id,
        userId,
        sourceLabel,
        jobDescription: jobDescription || "General resume quality review",
        jobDescriptionPreview: getJobDescriptionPreview(jobDescription || "General resume quality review"),
        result: {
          ...analysis,
          match_score: Number.isFinite(analysis.match_score) ? analysis.match_score : undefined,
          eligible: analysis.eligible === true,
          present_keywords: presentKeywords,
          missing_keywords: missingKeywords,
          strengths: analysisStrings(analysis.strengths),
          improvements: analysisStrings(analysis.improvements),
        },
      });
    } catch (error) {
      logger.error("Could not save ATS analysis history", null, { errorName: error.name }, "ATS");
    }
    res.json({
      ...analysis,
      analysisId: savedAnalysis?._id || null,
      scanId: scan?._id || null,
      scanExpiresAt: scan?.expiresAt || null,
      tailoringUnavailable,
    });
  } catch (error) {
    logger.error("Resume analysis error", null, {
      status: error.status,
      code: error.code,
      type: error.type,
      requestId: error.request_id,
    }, "ATS");

    const billingError = getATSProviderBillingError(error, req.user.role);
    if (billingError) return res.status(503).json(billingError);

    const quotaIndicators = [error.code, error.type, error.error?.code, error.error?.type];
    if (quotaIndicators.some((value) => value === "insufficient_quota" || value === "credit_balance_exhausted")) {
      return res.status(503).json({
        type: "ATS_PROVIDER_QUOTA_EXCEEDED",
        error: "ATS analysis is temporarily unavailable because the AI provider's quota is exhausted.",
      });
    }
    if (error.status === 429) {
      const retryAfter = error.headers?.get?.("retry-after") || error.headers?.["retry-after"];
      if (typeof retryAfter === "string" && (/^\d+$/.test(retryAfter) || Number.isFinite(Date.parse(retryAfter)))) {
        res.setHeader("Retry-After", retryAfter);
      }
      return res.status(429).json({
        type: "ATS_PROVIDER_RATE_LIMIT_EXCEEDED",
        error: "The AI provider is receiving too many requests. Try again shortly.",
      });
    }
    return res.status(500).json({ error: "Failed to analyze resume. Please try again." });
  }
};

/**
 * Helper function to convert resume data object to readable text
 */
function convertResumeDataToText(resumeData) {
  if (!resumeData) return "";
  let text = "";

  // Contact info
  if (resumeData.contact) {
    const {name, email, phone, location, linkedin, github, portfolio, website} = resumeData.contact;
    if (name) text += `${name}\n`;
    if (email) text += `Email: ${email}\n`;
    if (phone) text += `Phone: ${phone}\n`;
    if (location) text += `Location: ${location}\n`;
    if (linkedin) text += `LinkedIn: ${linkedin}\n`;
    if (github) text += `GitHub: ${github}\n`;
    if (portfolio) text += `Portfolio: ${portfolio}\n`;
    if (website) text += `Website: ${website}\n`;
    text += "\n";
  }

  // Summary
  if (resumeData.summary) {
    text += `SUMMARY\n${resumeData.summary}\n\n`;
  }

  // Skills
  if (resumeData.skills && Array.isArray(resumeData.skills) && resumeData.skills.length > 0) {
    text += "SKILLS\n";
    resumeData.skills.forEach((skillGroup) => {
      if (typeof skillGroup === "string") {
        text += `• ${skillGroup}\n`;
      } else if (skillGroup && typeof skillGroup === "object") {
        const category = skillGroup.category || "General";
        const items = Array.isArray(skillGroup.items) ? skillGroup.items.join(", ") : (skillGroup.name || "");
        if (items) text += `${category}: ${items}\n`;
      }
    });
    text += "\n";
  }

  // Experience
  if (resumeData.experience && Array.isArray(resumeData.experience) && resumeData.experience.length > 0) {
    text += "EXPERIENCE\n";
    resumeData.experience.forEach((exp) => {
      text += `${exp.title || "Role"} at ${exp.company || "Company"}${exp.location ? ` (${exp.location})` : ""}\n`;
      text += `${exp.startDate || ""} - ${exp.current ? "Present" : exp.endDate || ""}\n`;
      if (exp.description) {
        text += `${exp.description}\n`;
      }
      if (exp.bullets && Array.isArray(exp.bullets) && exp.bullets.length > 0) {
        exp.bullets.forEach((bullet) => {
          if (bullet) text += `• ${bullet}\n`;
        });
      }
      text += "\n";
    });
  }

  // Projects
  if (resumeData.projects && Array.isArray(resumeData.projects) && resumeData.projects.length > 0) {
    text += "PROJECTS\n";
    resumeData.projects.forEach((project) => {
      text += `${project.name || "Project"}${project.link ? ` [${project.link}]` : ""}\n`;
      if (project.description) {
        text += `${project.description}\n`;
      }
      if (project.technologies && Array.isArray(project.technologies) && project.technologies.length > 0) {
        text += `Technologies: ${project.technologies.join(", ")}\n`;
      }
      if (project.bullets && Array.isArray(project.bullets) && project.bullets.length > 0) {
        project.bullets.forEach((bullet) => {
          if (bullet) text += `• ${bullet}\n`;
        });
      }
      text += "\n";
    });
  }

  // Education
  if (resumeData.education && Array.isArray(resumeData.education) && resumeData.education.length > 0) {
    text += "EDUCATION\n";
    resumeData.education.forEach((edu) => {
      text += `${edu.degree || "Degree"}${edu.field ? ` in ${edu.field}` : ""}\n`;
      text += `${edu.institution || "Institution"}${edu.location ? ` - ${edu.location}` : ""}\n`;
      text += `${edu.startDate || ""} - ${edu.endDate || ""}${edu.gpa ? ` | GPA: ${edu.gpa}` : ""}\n\n`;
    });
  }

  // Certifications
  if (resumeData.certifications && Array.isArray(resumeData.certifications) && resumeData.certifications.length > 0) {
    text += "CERTIFICATIONS\n";
    resumeData.certifications.forEach((cert) => {
      text += `${cert.name || "Certificate"}${cert.issuer ? ` - ${cert.issuer}` : ""}${cert.date ? ` (${cert.date})` : ""}${cert.credentialUrl ? ` [${cert.credentialUrl}]` : ""}\n`;
    });
    text += "\n";
  }

  // Languages
  if (resumeData.languages && Array.isArray(resumeData.languages) && resumeData.languages.length > 0) {
    text += "LANGUAGES\n";
    resumeData.languages.forEach((lang) => {
      if (typeof lang === "string") {
        text += `• ${lang}\n`;
      } else if (lang && typeof lang === "object") {
        text += `• ${lang.language || lang.name || ""}${lang.proficiency ? ` (${lang.proficiency})` : ""}\n`;
      }
    });
    text += "\n";
  }

  // Awards & Achievements
  if (resumeData.awards && Array.isArray(resumeData.awards) && resumeData.awards.length > 0) {
    text += "AWARDS & ACHIEVEMENTS\n";
    resumeData.awards.forEach((award) => {
      if (typeof award === "string") {
        text += `• ${award}\n`;
      } else if (award && typeof award === "object") {
        text += `${award.title || "Award"}${award.issuer ? ` - ${award.issuer}` : ""}${award.date ? ` (${award.date})` : ""}\n`;
        if (award.description) text += `${award.description}\n`;
      }
    });
    text += "\n";
  }

  // Custom Sections
  if (resumeData.customSections && Array.isArray(resumeData.customSections) && resumeData.customSections.length > 0) {
    resumeData.customSections.forEach((section) => {
      if (section && section.title) {
        text += `${section.title.toUpperCase()}\n`;
        if (section.content) text += `${section.content}\n`;
        if (section.items && Array.isArray(section.items)) {
          section.items.forEach((item) => {
            if (typeof item === "string") {
              text += `• ${item}\n`;
            } else if (item && typeof item === "object") {
              const parts = [item.title || item.name, item.subtitle || item.issuer || item.organization, item.date].filter(Boolean);
              if (parts.length > 0) text += `• ${parts.join(" | ")}\n`;
              if (item.description) text += `  ${item.description}\n`;
              if (Array.isArray(item.bullets)) {
                item.bullets.forEach((b) => {
                  if (b) text += `  - ${b}\n`;
                });
              }
            }
          });
        }
        text += "\n";
      }
    });
  }

  return text;
}


/**
 * Calculate match score between resume data and job description
 * POST /api/ats/match-score
 */
export const calculateMatchScore = async (req, res) => {
  try {
    const {resumeData, jobDescription} = req.body;

    if (!resumeData) {
      return res.status(400).json({
        success: false,
        error: "Resume data is required",
      });
    }

    if (jobDescription !== undefined && (typeof jobDescription !== "string" || (jobDescription.trim() && jobDescription.trim().length < 50))) {
      return res.status(400).json({
        success: false,
        error: "Job description is required (at least 50 characters)",
      });
    }

    // Convert resume data to text
    const resumeText = convertResumeDataToText(resumeData);

    if (!resumeText || resumeText.trim().length < 50) {
      return res.status(400).json({
        success: false,
        error: "Could not extract enough content from resume",
      });
    }

    // Get user for AI routing
    const User = (await import("../models/User.model.js")).default;
    const user = await User.findById(req.user.userId);

    if (!user) {
      return res.status(401).json({success: false, error: "User not found"});
    }

    console.log(`🎯 Calculating match score for user ${user.email}...`);

    // Use AI Router to analyze match
    const {data: analysis, aiModel} = await aiRouter.analyzeJobMatch(
      resumeText,
      jobDescription,
      user,
      { resumeData, ...validateCareerFields(req.body) }
    );

    console.log(`✅ Match score calculated using ${aiModel}`);

    const matchScore = analysis.match_score;
    res.json({
      success: true,
      data: {
        ...analysis,
        matchScore,
        overallMatch: matchScore,
        keywordMatch: analysis.keywordMatch || 0,
        skillsMatch: analysis.skillsMatch || 0,
        experienceMatch: analysis.experienceMatch || 0,
        matchingKeywords: analysis.present_keywords ?? analysis.matchingKeywords ?? [],
        missingKeywords: analysis.missing_keywords ?? analysis.missingKeywords ?? [],
        suggestions: analysis.suggestions || [],
        strengths: analysis.strengths || [],
        improvements: analysis.improvements || [],
        categoryScores: analysis.categoryScores || {},
        aiModel,
      },
    });
  } catch (error) {
    logger.error("Match score calculation error", error, {}, "ATS");
    const billingError = getATSProviderBillingError(error, req.user.role);
    if (billingError) return res.status(503).json({ success: false, ...billingError });

    const isQuota =
      error.status === 429 ||
      error.code === "insufficient_quota" ||
      error.message?.includes("quota") ||
      error.message?.includes("credit");
    const statusCode = isQuota ? 429 : (error.status || 500);

    res.status(statusCode).json({
      success: false,
      error: isQuota
        ? "AI service is currently rate-limited or credits need refill. Please try again shortly."
        : (error.message || "Failed to calculate match score"),
    });
  }
};

/**
 * Analyze skills from resume data
 * POST /api/ats/analyze-skills
 */
export const analyzeSkills = async (req, res) => {
  try {
    const {resumeData} = req.body;

    if (!resumeData) {
      return res.status(400).json({
        success: false,
        error: "Resume data is required",
      });
    }

    // Extract skills from resume data
    const skills = [];

    if (resumeData.skills && Array.isArray(resumeData.skills)) {
      resumeData.skills.forEach((skillGroup) => {
        if (skillGroup.items && Array.isArray(skillGroup.items)) {
          skills.push(...skillGroup.items);
        }
      });
    }

    // Extract skills from experience bullets
    const experienceText =
      resumeData.experience
        ?.map((exp) => exp.bullets?.join(" ") || "")
        .join(" ") || "";

    // Extract skills from projects
    const projectSkills =
      resumeData.projects?.flatMap((p) => p.technologies || []) || [];

    res.json({
      success: true,
      data: {
        skills: [...new Set([...skills, ...projectSkills])],
        categories:
          resumeData.skills?.map((s) => ({
            name: s.category,
            items: s.items,
          })) || [],
        experienceKeywords: experienceText
          .split(/\s+/)
          .filter((w) => w.length > 4)
          .slice(0, 50),
      },
    });
  } catch (error) {
    logger.error("Skills analysis error", error, {}, "ATS");
    res.status(500).json({
      success: false,
      error: error.message || "Failed to analyze skills",
    });
  }
};
