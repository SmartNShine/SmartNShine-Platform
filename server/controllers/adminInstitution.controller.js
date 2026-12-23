import logger from "../utils/logger.js";
import mongoose from "mongoose";
import { campusAccess, campusPlanError } from "../utils/campusSubscription.js";
import AdminLog from "../models/AdminLog.model.js";
import StudentInstitution from "../models/StudentInstitution.model.js";
import { normalizeInstitutionStatus } from "../utils/institutionStatus.js";
import Institution from "../models/Institution.model.js";
import TPO from "../models/TPO.model.js";
import User from "../models/User.model.js";
import TPOAuditLog from "../models/TPOAuditLog.model.js";
import { parseStudentLimit, SeatError, SEAT_STATUSES, withStudentSeatTransaction } from "../utils/institutionStudentLimit.js";

const DEFAULT_DEPARTMENTS = [
  { name: "Computer Science & Engineering", code: "CSE", type: "Engineering" },
  { name: "Information Technology", code: "IT", type: "Engineering" },
  { name: "Electronics & Communication", code: "ECE", type: "Engineering" },
];

function readCampusPlan(value) {
  const error = campusPlanError(value);
  if (error) throw new SeatError(400, error);
  const { plan, amount, startDate, endDate, status, paymentStatus, features } = value;
  return { plan: plan.trim(), amount, startDate, endDate, status, paymentStatus, features: [...new Set(features)] };
}

export const listInstitutions = async (req, res) => {
  try {
    const [list, usage, officers, legacyOfficers] = await Promise.all([
      Institution.find().sort({ createdAt: -1 }).lean(),
      StudentInstitution.aggregate([
        { $match: { status: { $in: SEAT_STATUSES } } },
        { $group: { _id: "$institutionId", used: { $sum: 1 } } },
      ]),
      TPO.find({ isPrimary: true }).select("institutionId name email").lean(),
      User.find({ role: "tpo", "tpoProfile.isPrimary": true }).select("institutionId name email").lean(),
    ]);
    const usageMap = new Map(usage.map((row) => [String(row._id), row.used]));
    const contacts = new Map([...legacyOfficers, ...officers].map((officer) => [String(officer.institutionId), officer]));
    const institutions = list.map((inst) => ({
      ...inst,
      status: normalizeInstitutionStatus(inst.status),
      primaryTpo: contacts.get(String(inst._id)),
      studentSeatsUsed: usageMap.get(String(inst._id)) || 0,
      subscriptionStatus: campusAccess(inst).status,
    }));
    return res.json({ success: true, institutions });
  } catch (error) {
    logger.error("listInstitutions error", error, {}, "ADMIN_INSTITUTION");
    return res.status(500).json({ success: false, message: "Failed to load institutions." });
  }
};

/**
 * Admin provisions a campus and primary TPO with shared subscription terms.
 * POST /api/admin/institutions
 */
export const createInstitution = async (req, res) => {
  try {
    const {
      institutionName,
      shortName,
      institutionEmail,
      contactPhone,
      website,
      address,
      emailDomain,
      tpoName,
      tpoEmail,
      tpoPassword,
      tpoDesignation,
      tpoPhone,
      departments,
      studentLimit,
    } = req.body;

    if (
      !institutionName ||
      !institutionEmail ||
      !tpoName ||
      !tpoEmail ||
      !tpoPassword
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Institution name, institution email, TPO name, TPO email, and TPO password are required.",
      });
    }

    if (tpoPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "TPO password must be at least 6 characters.",
      });
    }

    const parsedStudentLimit = parseStudentLimit(studentLimit);
    if (!parsedStudentLimit) {
      return res.status(400).json({
        success: false,
        message: "Student seat limit must be a whole number from 1 to 500,000.",
      });
    }

    const campusSubscription = req.body.campusSubscription === undefined
      ? undefined : readCampusPlan(req.body.campusSubscription);
    const normalizedTpoEmail = tpoEmail.toLowerCase().trim();
    const normalizedInstEmail = institutionEmail.toLowerCase().trim();

    const existingTpo =
      (await TPO.findOne({ email: normalizedTpoEmail })) ||
      (await User.findOne({ email: normalizedTpoEmail, role: "tpo" }));
    if (existingTpo) {
      return res.status(409).json({
        success: false,
        message: "A TPO account with this email already exists.",
      });
    }

    const existingInstitution = await Institution.findOne({
      contactEmail: normalizedInstEmail,
    });
    if (existingInstitution) {
      return res.status(409).json({
        success: false,
        message: `An institution with contact email ${normalizedInstEmail} already exists.`,
      });
    }

    let parsedDepartments = DEFAULT_DEPARTMENTS;
    if (Array.isArray(departments) && departments.length > 0) {
      parsedDepartments = departments.map((d) => ({
        name: typeof d === "string" ? d.trim() : d.name?.trim(),
        code: typeof d === "object" ? d.code?.trim() : undefined,
        type:
          typeof d === "object" ? d.type?.trim() || "Engineering" : "Engineering",
      }));
    }

    const year = new Date().getFullYear();

    const institution = new Institution({
      name: institutionName.trim(),
      shortName:
        shortName?.trim() || institutionName.trim().slice(0, 10).toUpperCase(),
      contactEmail: normalizedInstEmail,
      contactPhone: contactPhone?.trim(),
      website: website?.trim(),
      address: {
        street: address?.street || "",
        city: address?.city || "",
        state: address?.state || "",
        country: address?.country || "India",
        pincode: address?.pincode || "",
      },
      emailDomain: emailDomain?.toLowerCase().trim() || undefined,
      studentLimit: parsedStudentLimit,
      campusSubscription,
      status: "active",
      departments: parsedDepartments,
      batches: [
        {
          name: `${year}-${year + 4}`,
          startYear: year,
          endYear: year + 4,
          isActive: true,
        },
      ],
    });

    await institution.save();

    let tpoUser;
    try {
      tpoUser = new TPO({
        name: tpoName.trim(),
        email: normalizedTpoEmail,
        password: tpoPassword,
        role: "tpo",
        institutionId: institution._id,
        designation: tpoDesignation?.trim() || "Head of Training & Placement",
        phone: tpoPhone?.trim() || contactPhone?.trim() || "",
        isPrimary: true,
        status: "active",
      });
      await tpoUser.save();
    } catch (tpoErr) {
      await Institution.findByIdAndDelete(institution._id);
      throw tpoErr;
    }

    try {
      await TPOAuditLog.create({
        institutionId: institution._id,
        tpoUserId: tpoUser._id,
        tpoModel: "TPO",
        action: "institution.create",
        targetType: "institution",
        targetId: institution._id,
        description: `Campus provisioned by admin: ${institution.name}`,
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"],
      });
    } catch (auditErr) {
      console.warn("TPO audit log skipped:", auditErr.message);
    }

    return res.status(201).json({
      success: true,
      message: "Campus and primary TPO account created.",
      institution,
      tpo: {
        _id: tpoUser._id,
        name: tpoUser.name,
        email: tpoUser.email,
      },
    });
  } catch (error) {
    if (error instanceof SeatError) return res.status(error.status).json({ success: false, message: error.message });
    logger.error("createInstitution error", error, {}, "ADMIN_INSTITUTION");
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to create institution.",
    });
  }
};

/**
 * Update campus settings (e.g. student seat limit).
 * PATCH /api/admin/institutions/:id
 */
export const patchInstitution = async (req, res) => {
  try {
    const instId = req.params.id;
    if (!mongoose.Types.ObjectId.isValid(instId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid institution ID.",
      });
    }

    const { studentLimit, status } = req.body;
    const changes = {};
    if (req.body.campusSubscription !== undefined) {
      changes.campusSubscription = readCampusPlan(req.body.campusSubscription);
    }
    if (studentLimit !== undefined) {
      changes.studentLimit = parseStudentLimit(studentLimit);
      if (!changes.studentLimit) {
        throw new SeatError(400, "Student seat limit must be a whole number from 1 to 500,000.");
      }
    }
    if (status !== undefined) {
      if (!["active", "suspended"].includes(status)) {
        throw new SeatError(400, 'Status must be "active" or "suspended".');
      }
      changes.status = status;
    }

    const institution = await withStudentSeatTransaction(instId, async ({ institution: previous, used, session }) => {
      if (changes.campusSubscription && !parseStudentLimit(changes.studentLimit ?? previous.studentLimit)) {
        throw new SeatError(400, "Set a valid student limit with the subscription.");
      }
      if (changes.studentLimit !== undefined && changes.studentLimit < used) {
        throw new SeatError(400, `Cannot set limit below current seat usage (${used} students enrolled or invited).`);
      }
      const updated = await Institution.findByIdAndUpdate(
        instId, { $set: changes }, { session, new: true, runValidators: true },
      );
      if (status !== undefined) {
        const update = { $set: { status: status === "suspended" ? "disabled" : "active" } };
        await TPO.updateMany({ institutionId: instId }, update, { session });
        await User.updateMany({ institutionId: instId, role: "tpo" }, update, { session });
      }
      if (changes.campusSubscription || changes.studentLimit !== undefined) {
        await AdminLog.create([{
          adminId: req.user.userId,
          action: "settings_updated",
          targetType: "system",
          targetId: previous._id,
          description: `Updated campus subscription for ${previous.name}`,
          metadata: {
            previousPlan: previous.campusSubscription, previousLimit: previous.studentLimit,
            plan: updated.campusSubscription, studentLimit: updated.studentLimit,
          },
        }], { session });
      }
      return updated;
    });

    return res.json({
      success: true,
      message: "Institution updated.",
      institution,
    });
  } catch (error) {
    if (error instanceof SeatError) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    logger.error("patchInstitution error", error, {}, "ADMIN_INSTITUTION");
    return res.status(500).json({
      success: false,
      message: "Failed to update institution.",
    });
  }
};
