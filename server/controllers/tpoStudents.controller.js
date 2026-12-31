import logger from "../utils/logger.js";
import crypto from "crypto";
import mongoose from "mongoose";
import User from "../models/User.model.js";
import StudentInstitution from "../models/StudentInstitution.model.js";
import Institution from "../models/Institution.model.js";
import Resume from "../models/Resume.model.js";
import InterviewSession from "../models/InterviewSession.model.js";
import InterviewResult from "../models/InterviewResult.model.js";
import ReadinessSnapshot from "../models/ReadinessSnapshot.model.js";
import validator from "validator";
import {
  assertStudentCapacity,
  countInstitutionStudentSeats,
  getEffectiveStudentLimit,
  SeatError,
  SEAT_STATUSES,
  withStudentSeatTransaction,
} from "../utils/institutionStudentLimit.js";

/**
 * List institution students with filters, pagination, and readiness scores
 * GET /api/tpo/students
 */
export const getStudents = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search = "",
      departmentId,
      batchId,
      status = "active",
      sortBy = "lastActiveAt",
      sortOrder = "desc",
    } = req.query;

    const query = {
      institutionId: req.institutionId,
    };

    if (status && status !== "all") {
      query.status = status;
    }

    if (departmentId) {
      query.departmentId = new mongoose.Types.ObjectId(departmentId);
    }

    if (batchId) {
      query.batchId = new mongoose.Types.ObjectId(batchId);
    }

    const term = String(search).trim().slice(0, 100);
    if (term) {
      // Search the whole list, not only the page on screen.
      const match = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      const named = await User.find({
        _id: { $in: await StudentInstitution.distinct("userId", query) },
        $or: [{ name: match }, { email: match }],
      }).distinct("_id");
      query.$or = [{ userId: { $in: named } }, { rollNumber: match }];
    }

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10)));
    const skip = (pageNum - 1) * limitNum;

    // First fetch links
    const total = await StudentInstitution.countDocuments(query);

    const studentLinks = await StudentInstitution.find(query)
      .populate("userId", "name email profilePicture lastLogin usage")
      .sort({ [sortBy]: sortOrder === "asc" ? 1 : -1, _id: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean();

    // Fetch institution department & batch names for display
    const institution = await Institution.findById(req.institutionId)
      .select("departments batches studentLimit")
      .lean();

    const deptMap = {};
    institution?.departments?.forEach((d) => {
      deptMap[d._id.toString()] = d.name;
    });

    const batchMap = {};
    institution?.batches?.forEach((b) => {
      batchMap[b._id.toString()] = b.name;
    });

    // Fetch latest readiness snapshot for each student
    const userIds = studentLinks.map((l) => l.userId?._id).filter(Boolean);

    const snapshots = await ReadinessSnapshot.find({
      institutionId: req.institutionId,
      userId: { $in: userIds },
    })
      .sort({ computedAt: -1 })
      .lean();

    const snapshotMap = {};
    snapshots.forEach((s) => {
      const uId = s.userId.toString();
      if (!snapshotMap[uId]) {
        snapshotMap[uId] = s;
      }
    });

    const results = studentLinks.map((link) => {
      const u = link.userId || {};
      const canView = link.status === "active" && link.consentGiven;
      const snap = canView ? snapshotMap[u._id?.toString()] : null;

      return {
        _id: link._id,
        linkId: link._id,
        userId: u._id,
        name: u.name || "Invited Student",
        email: u.email || "",
        profilePicture: u.profilePicture,
        rollNumber: link.rollNumber || "",
        section: link.section || "",
        departmentId: link.departmentId,
        departmentName: link.departmentId
          ? deptMap[link.departmentId.toString()] || "N/A"
          : "N/A",
        batchId: link.batchId,
        batchName: link.batchId
          ? batchMap[link.batchId.toString()] || "N/A"
          : "N/A",
        status: link.status,
        consentGiven: link.consentGiven,
        lastActiveAt: canView ? link.lastActiveAt || u.lastLogin : null,
        linkedAt: link.linkedAt || link.createdAt,
        readinessScore: snap?.overallScore ?? null,
        readinessComponents: snap?.components ?? null,
        resumesCreated: canView ? u.usage?.resumesCreated || 0 : null,
      };
    });

    return res.json({
      success: true,
      data: {
        students: results,
        seatUsage: {
          used: await countInstitutionStudentSeats(req.institutionId),
          limit: getEffectiveStudentLimit(institution),
        },
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(total / limitNum),
        },
      },
    });
  } catch (error) {
    logger.error("getStudents error", error, {}, "TPO_STUDENTS");
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve students list.",
    });
  }
};

/**
 * Get detailed student profile for TPO
 * GET /api/tpo/students/:studentId
 */
export const getStudentProfile = async (req, res) => {
  try {
    const { studentId } = req.params;

    const link = await StudentInstitution.findOne({
      userId: studentId,
      institutionId: req.institutionId,
    })
      .populate("userId", "name email profilePicture lastLogin createdAt usage")
      .lean();

    if (!link) {
      return res.status(404).json({
        success: false,
        message: "Student is not enrolled in your institution.",
      });
    }

    const institution = await Institution.findById(req.institutionId)
      .select("departments batches settings")
      .lean();

    const department = institution?.departments?.find(
      (d) => d._id.toString() === link.departmentId?.toString(),
    );
    const batch = institution?.batches?.find(
      (b) => b._id.toString() === link.batchId?.toString(),
    );

    // Latest readiness snapshot
    const readiness = await ReadinessSnapshot.findOne({
      userId: studentId,
      institutionId: req.institutionId,
    })
      .sort({ computedAt: -1 })
      .lean();

    // Resume metrics (without exposing sensitive raw content unless permitted)
    const resumes = await Resume.find({ userId: studentId })
      .select(
        "resumeTitle templateId createdAt updatedAt skills experience education projects achievements targetJobRole",
      )
      .lean();

    const resumeMetrics = resumes.map((r) => ({
      _id: r._id,
      title: r.resumeTitle || "Untitled Resume",
      templateId: r.templateId,
      skillsCount:
        r.skills?.reduce((acc, cat) => acc + (cat.items?.length || 0), 0) || 0,
      experienceCount: r.experience?.length || 0,
      educationCount: r.education?.length || 0,
      projectsCount: r.projects?.length || 0,
      hasSummary: Boolean(r.summary),
      targetJobRole: r.targetJobRole,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));

    // Interview metrics
    const interviewSessions = await InterviewSession.find({
      userId: studentId,
      status: "completed",
    })
      .select(
        "interviewType role currentQuestionIndex totalQuestions totalDurationSeconds createdAt averageScore",
      )
      .lean();

    const interviewResults = await InterviewResult.find({ userId: studentId })
      .select(
        "overallScore skillBreakdown strengths weaknesses hiringRecommendation createdAt interviewType role",
      )
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      data: {
        student: {
          _id: link.userId?._id,
          name: link.userId?.name,
          email: link.userId?.email,
          profilePicture: link.userId?.profilePicture,
          lastLogin: link.userId?.lastLogin,
          createdAt: link.userId?.createdAt,
        },
        enrollment: {
          linkId: link._id,
          rollNumber: link.rollNumber,
          section: link.section || null,
          department: department
            ? {
                id: department._id,
                name: department.name,
                code: department.code,
              }
            : null,
          batch: batch ? { id: batch._id, name: batch.name } : null,
          status: link.status,
          consentGiven: link.consentGiven,
          linkedAt: link.linkedAt || link.createdAt,
          lastActiveAt: link.lastActiveAt,
        },
        readiness,
        resumeCount: resumes.length,
        resumes: resumeMetrics,
        interviewCount: interviewSessions.length,
        interviews: interviewResults,
      },
    });
  } catch (error) {
    logger.error("getStudentProfile error", error, {}, "TPO_STUDENTS");
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve student profile.",
    });
  }
};

function studentFailure(res, error, operation) {
  if (error instanceof SeatError) {
    return res.status(error.status).json({
      success: false, message: error.message, seatUsage: error.seatUsage,
    });
  }
  logger.error(operation, error, {}, "TPO_STUDENTS");
  return res.status(500).json({ success: false, message: operation });
}

function resolveImportFields(institution, item, { defaultDepartmentId, defaultBatchId }) {
  // Build lookup maps for departments
  const deptByCode = new Map();
  const deptByName = new Map();
  const deptMap = new Map(); // id -> name
  (institution.departments || []).forEach((d) => {
    if (d.isActive !== false) {
      if (d.code) deptByCode.set(d.code.toLowerCase().trim(), d);
      if (d.name) deptByName.set(d.name.toLowerCase().trim(), d);
      deptMap.set(d._id.toString(), d.name);
    }
  });

  // Build lookup maps for batches
  const batchByName = new Map();
  const batchByYear = new Map();
  const batchMap = new Map(); // id -> name
  (institution.batches || []).forEach((b) => {
    if (b.isActive !== false) {
      if (b.name) batchByName.set(b.name.toLowerCase().trim(), b);
      if (b.endYear) batchByYear.set(Number(b.endYear), b);
      batchMap.set(b._id.toString(), b.name);
    }
  });

  // 1. Resolve Department / Branch
  let matchedDeptId = null;
  let matchedDeptName = "Unassigned";

  if (item.departmentId && mongoose.Types.ObjectId.isValid(item.departmentId)) {
    matchedDeptId = new mongoose.Types.ObjectId(item.departmentId);
    matchedDeptName = deptMap.get(item.departmentId.toString()) || "Custom Branch";
  } else {
    const rawBranch = (
      item.branch ||
      item.department ||
      item.dept ||
      item.branchCode ||
      item.stream ||
      item.course ||
      ""
    ).toString().trim();

    if (rawBranch) {
      const bClean = rawBranch.toLowerCase();

      // Try exact code match (e.g., "CSE")
      let foundDept = deptByCode.get(bClean);

      // Try exact name match (e.g., "Computer Science")
      if (!foundDept) foundDept = deptByName.get(bClean);

      // Try partial / common abbreviation matching
      if (!foundDept) {
        for (const [nameKey, deptObj] of deptByName.entries()) {
          if (nameKey.includes(bClean) || bClean.includes(nameKey)) {
            foundDept = deptObj;
            break;
          }
        }
      }

      // Auto-create department if not present in college's database
      if (!foundDept && rawBranch.length > 0) {
        const autoCode =
          rawBranch.length <= 6
            ? rawBranch.toUpperCase()
            : rawBranch
                .split(/\s+/)
                .map((w) => w[0])
                .join("")
                .toUpperCase()
                .slice(0, 6) || "DEPT";

        institution.departments.push({
          name: rawBranch,
          code: autoCode,
          type: "Engineering",
          isActive: true,
        });
        foundDept = institution.departments[institution.departments.length - 1];
      }

      if (foundDept) {
        matchedDeptId = foundDept._id;
        matchedDeptName = foundDept.name;
      }
    }

    // Fallback to defaultDepartmentId if supplied
    if (!matchedDeptId && defaultDepartmentId && mongoose.Types.ObjectId.isValid(defaultDepartmentId)) {
      matchedDeptId = new mongoose.Types.ObjectId(defaultDepartmentId);
      matchedDeptName = deptMap.get(defaultDepartmentId.toString()) || "Default Branch";
    }
  }

  // 2. Resolve Batch
  let matchedBatchId = null;
  let matchedBatchName = "Unassigned";

  if (item.batchId && mongoose.Types.ObjectId.isValid(item.batchId)) {
    matchedBatchId = new mongoose.Types.ObjectId(item.batchId);
    matchedBatchName = batchMap.get(item.batchId.toString()) || "Custom Batch";
  } else {
    const rawBatch = (
      item.batch ||
      item.batchName ||
      item.year ||
      item.graduationYear ||
      item.passoutYear ||
      ""
    ).toString().trim();

    if (rawBatch) {
      const batchClean = rawBatch.toLowerCase();
      let foundBatch = batchByName.get(batchClean);

      const numYear = Number(rawBatch);
      if (!foundBatch && !isNaN(numYear)) {
        foundBatch = batchByYear.get(numYear);
      }

      // Auto-create batch if format matches year (e.g., 2025 or 2021-2025)
      if (!foundBatch && (rawBatch.includes("-") || !isNaN(numYear))) {
        const endYear = rawBatch.includes("-")
          ? Number(rawBatch.split("-")[1]?.trim()) || new Date().getFullYear() + 4
          : numYear;
        const startYear = rawBatch.includes("-")
          ? Number(rawBatch.split("-")[0]?.trim()) || endYear - 4
          : endYear - 4;
        const bName = rawBatch.includes("-") ? rawBatch : `${startYear}-${endYear}`;

        institution.batches.push({
          name: bName,
          startYear,
          endYear,
          isActive: true,
        });
        foundBatch = institution.batches[institution.batches.length - 1];
      }

      if (foundBatch) {
        matchedBatchId = foundBatch._id;
        matchedBatchName = foundBatch.name;
      }
    }

    // Fallback to defaultBatchId if supplied
    if (!matchedBatchId && defaultBatchId && mongoose.Types.ObjectId.isValid(defaultBatchId)) {
      matchedBatchId = new mongoose.Types.ObjectId(defaultBatchId);
      matchedBatchName = batchMap.get(defaultBatchId.toString()) || "Default Batch";
    }
  }

  // Extract roll number and section
  const rollNumber = (
    item.rollNumber ||
    item.roll_number ||
    item.rollNo ||
    item.usn ||
    item.regNo ||
    item.prn ||
    ""
  ).toString().trim();

  const section = (
    item.section ||
    item.division ||
    item.sec ||
    ""
  ).toString().trim();

  return {
    departmentId: matchedDeptId, batchId: matchedBatchId, rollNumber, section,
    matchedDeptName, matchedBatchName,
  };
}

function studentEmail(item) {
  return typeof item?.email === "string" ? item.email.trim().toLowerCase() : "";
}

// Keep all writes, including placeholder accounts and auto-created departments,
// in the same transaction as the seat check. The callback may be retried.
async function inviteOne(req, item, bulk = false) {
  const email = studentEmail(item);
  if (!validator.isEmail(email)) {
    throw new SeatError(400, "Missing or invalid email address.");
  }
  if (!bulk && [item.departmentId, item.batchId].some((id) => id && !mongoose.isObjectIdOrHexString(id))) {
    throw new SeatError(400, "Invalid department or batch.");
  }
  const { institutionId } = req;
  return withStudentSeatTransaction(institutionId, async ({ institution, used, session }) => {
    let user = await User.findOne({ email }).select("name email").session(session);
    let link = user && await StudentInstitution.findOne({ userId: user._id, institutionId }).session(session);
    if (link?.status === "active") {
      throw new SeatError(409, "This student is already actively enrolled in your institution.");
    }
    assertStudentCapacity(institution, used, link?.status === "pending" ? 0 : 1, bulk ? "bulkImport" : undefined);

    if (!user) {
      user = new User({
        name: (typeof item.name === "string" && item.name.trim()) || email.split("@")[0],
        email,
        password: crypto.randomBytes(16).toString("hex") + "A1!",
        role: "user",
      });
      await user.save({ session });
    }
    let fields = item;
    if (bulk) {
      const campus = Institution.hydrate(institution);
      fields = resolveImportFields(campus, item, req.body);
      if (campus.isModified()) await campus.save({ session });
    }
    link ??= new StudentInstitution({ userId: user._id, institutionId });
    link.status = "pending";
    link.invitedBy = req.user.userId;
    link.invitedAt = new Date();
    link.inviteToken = crypto.randomBytes(32).toString("hex");
    link.inviteTokenExpires = new Date(Date.now() + (bulk ? 14 : 7) * 86400000);
    link.consentGiven = false;
    link.consentGivenAt = undefined;
    link.deactivatedAt = undefined;
    link.deactivatedReason = undefined;
    if (fields.departmentId) link.departmentId = fields.departmentId;
    if (fields.batchId) link.batchId = fields.batchId;
    if (fields.rollNumber) link.rollNumber = String(fields.rollNumber).trim();
    if (bulk && fields.section) link.section = fields.section;
    await link.save({ session });
    return {
      student: { userId: user._id, name: user.name, email: user.email },
      inviteToken: link.inviteToken,
      inviteLink: `/tpo/accept-invite?token=${link.inviteToken}`,
      expiresAt: link.inviteTokenExpires,
      ...(bulk && { branch: fields.matchedDeptName, batch: fields.matchedBatchName }),
    };
  });
}

export const inviteStudent = async (req, res) => {
  try {
    const data = await inviteOne(req, req.body);
    return res.status(201).json({
      success: true,
      message: `Invitation generated for ${data.student.email}`,
      data,
    });
  } catch (error) {
    return studentFailure(res, error, "Failed to invite student.");
  }
};

export const bulkImportStudents = async (req, res) => {
  try {
    const { students } = req.body || {};
    if (!Array.isArray(students) || !students.length) {
      throw new SeatError(400, "Please provide an array of student records to import.");
    }
    const results = {
      total: students.length,
      invited: 0,
      alreadyActive: 0,
      categorizedByBranch: Object.create(null),
      categorizedByBatch: Object.create(null),
      errors: [],
    };
    const invitedEmails = new Set();
    // Commit separately so a large file does not hold a transaction open
    // across hundreds of password hashes. Report errors against the input row.
    for (const [i, item] of students.entries()) {
      try {
        const email = studentEmail(item);
        if (invitedEmails.has(email)) {
          throw new SeatError(400, "Duplicate email in this import.");
        }
        const { branch, batch } = await inviteOne(req, item, true);
        invitedEmails.add(email);
        results.invited++;
        results.categorizedByBranch[branch] = (results.categorizedByBranch[branch] || 0) + 1;
        results.categorizedByBatch[batch] = (results.categorizedByBatch[batch] || 0) + 1;
      } catch (error) {
        if (error instanceof SeatError && error.status === 409) {
          results.alreadyActive++;
        } else if (error instanceof SeatError && (error.status === 400 || error.seatUsage)) {
          results.errors.push({ row: i + 1, email: item?.email, error: error.message });
        } else if (error instanceof mongoose.Error.ValidationError || error.code === 11000) {
          results.errors.push({ row: i + 1, email: item?.email, error: "Invalid or duplicate student record." });
        } else {
          throw error;
        }
      }
    }
    return res.json({
      success: true,
      message: `Bulk import completed: ${results.invited} students invited and categorized.`,
      results,
    });
  } catch (error) {
    return studentFailure(res, error, "Bulk import operation failed.");
  }
};

function pendingInvitation(token) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) {
    throw new SeatError(400, "Invalid invitation token.");
  }
  return { status: "pending", inviteToken: token, inviteTokenExpires: { $gt: new Date() } };
}

export const acceptInvite = async (req, res) => {
  try {
    const link = await StudentInstitution.findOne(pendingInvitation(req.body?.token))
      .populate("institutionId", "name shortName logoUrl status studentLimit campusSubscription")
      .populate("userId", "name email")
      .lean();
    if (!link?.institutionId || !link.userId) {
      throw new SeatError(400, "Invalid or expired invitation token.");
    }
    const { _id, name, shortName, logoUrl } = link.institutionId;
    assertStudentCapacity(link.institutionId, await countInstitutionStudentSeats(_id), 0);
    return res.json({
      success: true,
      data: {
        institution: { _id, name, shortName, logoUrl },
        student: { name: link.userId.name, email: link.userId.email, userId: link.userId._id },
        rollNumber: link.rollNumber,
      },
    });
  } catch (error) {
    return studentFailure(res, error, "Failed to verify invitation token.");
  }
};

export const giveConsent = async (req, res) => {
  try {
    const { token, institutionId } = req.body || {};
    const userId = req.user.userId;
    const query = { ...pendingInvitation(token), userId };
    if (institutionId !== undefined) {
      if (!mongoose.isObjectIdOrHexString(institutionId)) {
        throw new SeatError(400, "Invalid institution ID.");
      }
      query.institutionId = institutionId;
    }
    const pending = await StudentInstitution.findOne(query).select("institutionId").lean();
    if (!pending) throw new SeatError(404, "No valid pending invitation found for your account.");

    await withStudentSeatTransaction(pending.institutionId, async ({ institution, used, session }) => {
      assertStudentCapacity(institution, used, 0);
      const now = new Date();
      const result = await StudentInstitution.updateOne(
        { ...pendingInvitation(token), _id: pending._id, userId, institutionId: institution._id },
        {
          $set: { status: "active", consentGiven: true, consentGivenAt: now, linkedAt: now },
          $unset: { inviteToken: 1, inviteTokenExpires: 1 },
        },
        { session },
      );
      if (!result.matchedCount) throw new SeatError(404, "Invitation expired or no longer valid.");
    });
    return res.json({
      success: true,
      message: "Institution enrollment confirmed and consent recorded.",
      data: { institutionId: pending.institutionId, status: "active" },
    });
  } catch (error) {
    return studentFailure(res, error, "Failed to submit consent.");
  }
};

export const deactivateStudent = async (req, res) => {
  try {
    const { studentId } = req.params;
    if (!mongoose.isObjectIdOrHexString(studentId)) throw new SeatError(400, "Invalid student ID.");
    const result = await StudentInstitution.updateOne(
      { userId: studentId, institutionId: req.institutionId, status: { $in: SEAT_STATUSES } },
      {
        $set: {
          status: "deactivated",
          deactivatedAt: new Date(),
          deactivatedReason: req.body?.reason?.trim() || "Deactivated by TPO",
        },
        $unset: { inviteToken: 1, inviteTokenExpires: 1 },
      },
    );
    if (!result.matchedCount) throw new SeatError(404, "Student enrollment not found.");
    return res.json({ success: true, message: "Student deactivated successfully." });
  } catch (error) {
    return studentFailure(res, error, "Failed to deactivate student.");
  }
};

export const reactivateStudent = async (req, res) => {
  try {
    const { studentId } = req.params;
    if (!mongoose.isObjectIdOrHexString(studentId)) throw new SeatError(400, "Invalid student ID.");
    await withStudentSeatTransaction(req.institutionId, async ({ institution, used, session }) => {
      const link = await StudentInstitution.findOne({
        userId: studentId, institutionId: req.institutionId,
      }).session(session);
      if (!link) throw new SeatError(404, "Student enrollment not found.");
      if (link.status !== "deactivated" || !link.consentGiven) {
        throw new SeatError(409, "Only deactivated students who previously consented can be reactivated. Otherwise send an invitation.");
      }
      assertStudentCapacity(institution, used, 1);
      link.status = "active";
      link.deactivatedAt = undefined;
      link.deactivatedReason = undefined;
      link.inviteToken = undefined;
      link.inviteTokenExpires = undefined;
      await link.save({ session });
    });
    return res.json({ success: true, message: "Student reactivated successfully." });
  } catch (error) {
    return studentFailure(res, error, "Failed to reactivate student.");
  }
};

/**
 * Update student's department, batch, or roll number
 * PUT /api/tpo/students/:studentId
 */
export const updateStudentDepartmentBatch = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { departmentId, batchId, rollNumber } = req.body;

    const link = await StudentInstitution.findOne({
      userId: studentId,
      institutionId: req.institutionId,
    });

    if (!link) {
      return res.status(404).json({
        success: false,
        message: "Student enrollment not found.",
      });
    }

    if (departmentId !== undefined) {
      link.departmentId = departmentId
        ? new mongoose.Types.ObjectId(departmentId)
        : undefined;
    }
    if (batchId !== undefined) {
      link.batchId = batchId ? new mongoose.Types.ObjectId(batchId) : undefined;
    }
    if (rollNumber !== undefined) {
      link.rollNumber = rollNumber.trim();
    }

    await link.save();

    return res.json({
      success: true,
      message: "Student details updated.",
      data: { link },
    });
  } catch (error) {
    logger.error("updateStudentDepartmentBatch error", error, {}, "TPO_STUDENTS");
    return res.status(500).json({
      success: false,
      message: "Failed to update student details.",
    });
  }
};

/**
 * Track student activity (logins, resumes, interviews)
 * GET /api/tpo/students/:studentId/activity
 */
export const getStudentActivity = async (req, res) => {
  try {
    const { studentId } = req.params;

    const user = await User.findById(studentId)
      .select("name email lastLogin createdAt usage")
      .lean();
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const resumes = await Resume.find({ userId: studentId })
      .select("resumeTitle createdAt updatedAt templateId")
      .sort({ updatedAt: -1 })
      .lean();

    const interviews = await InterviewSession.find({ userId: studentId })
      .select("interviewType role status completedAt createdAt")
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      data: {
        lastLogin: user.lastLogin,
        joinedAt: user.createdAt,
        usage: user.usage,
        resumes: resumes.map((r) => ({
          id: r._id,
          title: r.resumeTitle || "Untitled Resume",
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        })),
        interviews: interviews.map((i) => ({
          id: i._id,
          role: i.role,
          type: i.interviewType,
          status: i.status,
          date: i.completedAt || i.createdAt,
        })),
      },
    });
  } catch (error) {
    logger.error("getStudentActivity error", error, {}, "TPO_STUDENTS");
    return res.status(500).json({
      success: false,
      message: "Failed to load student activity.",
    });
  }
};
