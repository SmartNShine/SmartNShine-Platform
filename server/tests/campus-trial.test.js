import test from "node:test";
import assert from "node:assert/strict";
import { Types } from "mongoose";
import User from "../models/User.model.js";
import InterviewSession from "../models/InterviewSession.model.js";
import StudentInstitution from "../models/StudentInstitution.model.js";
import {
  CAMPUS_FEATURES, TRIAL_SLOT_DAYS, campusAccess, campusPlanError, extendTrialPlan, trialPlan,
} from "../utils/campusSubscription.js";
import {
  CAMPUS_STUDENT_LIMITS, attachCampusPlan, resolveCampusPlan,
} from "../services/campusEntitlement.service.js";
import { getInterviewAccess } from "../services/interview-access.service.js";
import { getResumeAccess } from "../middleware/subscription.middleware.js";

const at = (iso) => new Date(`${iso}T12:00:00+05:30`);

test("a trial is one free 15-day slot, inclusive of both dates in IST", () => {
  const plan = trialPlan("2027-01-01");
  assert.equal(TRIAL_SLOT_DAYS, 15);
  assert.deepEqual(
    { amount: plan.amount, startDate: plan.startDate, endDate: plan.endDate, paymentStatus: plan.paymentStatus },
    { amount: 0, startDate: "2027-01-01", endDate: "2027-01-15", paymentStatus: "trial" },
  );
  assert.deepEqual(plan.features, Object.keys(CAMPUS_FEATURES));
  assert.equal(campusPlanError(plan), null);

  const campus = { campusSubscription: plan };
  assert.equal(campusAccess(campus, at("2027-01-15")).status, "active");
  assert.equal(campusAccess(campus, at("2027-01-15")).trial, true);
  const ended = campusAccess(campus, at("2027-01-16"));
  assert.equal(ended.status, "expired");
  assert.match(ended.message, /free trial ended on 2027-01-15/);
});

test("trials extend in 15-day slots; an ended trial restarts from today", () => {
  const plan = trialPlan("2027-01-01");
  const extended = extendTrialPlan(plan, "2027-01-10");
  assert.equal(extended.startDate, "2027-01-01");
  assert.equal(extended.endDate, "2027-01-30");
  assert.equal(campusPlanError(extended), null);
  assert.equal(extendTrialPlan(extended, "2027-01-20").endDate, "2027-02-14");

  const restarted = extendTrialPlan(plan, "2027-03-01");
  assert.equal(restarted.startDate, "2027-03-01");
  assert.equal(restarted.endDate, "2027-03-15");
});

test("trial terms must be free and a whole number of slots", () => {
  const plan = trialPlan("2027-01-01");
  assert.match(campusPlanError({ ...plan, amount: 10 }), /amount of 0/);
  assert.match(campusPlanError({ ...plan, endDate: "2027-01-20" }), /15-day slots/);
  assert.equal(campusPlanError({ ...plan, endDate: "2027-01-30" }), null);
});

const studentLinks = (t, institutions) => t.mock.method(StudentInstitution, "find", () => ({
  select() { return this; },
  populate() { return this; },
  lean: async () => institutions.map((institutionId) => ({ institutionId })),
}));

const campus = (subscription, status = "active") => ({
  _id: new Types.ObjectId(), name: "Test College", status, campusSubscription: subscription,
});

test("students get campus limits only while the campus plan is active", async (t) => {
  const trial = campus(trialPlan("2027-01-01"));
  const link = studentLinks(t, [trial]);
  const plan = await resolveCampusPlan(new Types.ObjectId(), at("2027-01-05"));
  assert.equal(plan.kind, "trial");
  assert.equal(plan.institutionName, "Test College");
  assert.equal(plan.limits, CAMPUS_STUDENT_LIMITS.trial);
  assert.equal(link.mock.calls[0].arguments[0].status, "active");

  assert.equal(await resolveCampusPlan(new Types.ObjectId(), at("2027-01-16")), null);

  link.mock.restore();
  studentLinks(t, [campus(trialPlan("2027-01-01"), "suspended")]);
  assert.equal(await resolveCampusPlan(new Types.ObjectId(), at("2027-01-05")), null);
});

test("paid and legacy campuses grant the paid student plan", async (t) => {
  studentLinks(t, [campus(undefined)]);
  const plan = await resolveCampusPlan(new Types.ObjectId());
  assert.equal(plan.kind, "paid");
  assert.equal(plan.limits.aiGenerationsPerMonth, Infinity);
});

test("a student gets the more generous of their own plan and the campus plan", async (t) => {
  const student = new User({ email: "student@example.test", subscription: { tier: "free", status: "active" } });
  assert.equal(student.getUsageLimit("resumesPerMonth"), 1);
  assert.equal(student.canAccessFeature("portfolio"), false);

  studentLinks(t, [campus(trialPlan("2027-01-01"))]);
  await attachCampusPlan(student, at("2027-01-05"));
  assert.equal(student.getUsageLimit("resumesPerMonth"), Infinity);
  assert.equal(student.getUsageLimit("aiGenerationsPerMonth"), 100);
  assert.equal(student.getUsageLimit("atsScansPerMonth"), 20);
  assert.equal(student.canAccessFeature("portfolio"), true);
  assert.equal(student.isPremiumUser(), true);

  const pro = new User({ email: "pro@example.test", subscription: { tier: "pro", status: "active" } });
  await attachCampusPlan(pro, at("2027-01-05"));
  assert.equal(pro.getUsageLimit("aiGenerationsPerMonth"), Infinity);

  const access = await getResumeAccess(student, { _id: new Types.ObjectId() });
  assert.equal(access.accessTier, "campus");
  assert.equal(access.canDownload, true);
});

test("a failed campus lookup falls back to the student's own plan", async (t) => {
  t.mock.method(StudentInstitution, "find", () => { throw new Error("db down"); });
  const student = new User({ email: "s2@example.test", subscription: { tier: "free", status: "active" } });
  await attachCampusPlan(student);
  assert.equal(student.$locals.campusPlan, null);
  assert.equal(student.getUsageLimit("resumesPerMonth"), 1);
});

test("campus students get a monthly interview allowance", async (t) => {
  const query = (value) => ({ session: async () => value });
  t.mock.method(InterviewSession, "exists", () => query(null));
  const counted = t.mock.method(InterviewSession, "countDocuments", () => query(2));
  studentLinks(t, [campus(trialPlan("2027-01-01"))]);

  const student = new User({ email: "s3@example.test", subscription: { tier: "free", status: "active" } });
  const now = at("2027-01-05");
  await attachCampusPlan(student, now);
  const access = await getInterviewAccess(student, { now });
  assert.equal(access.tier, "campus");
  assert.equal(access.monthlyLimit, 3);
  assert.equal(access.remainingInterviews, 1);
  assert.equal(access.canStart, true);
  assert.equal(counted.mock.calls[0].arguments[0].accessTier, "campus");

  counted.mock.mockImplementation(() => query(3));
  const exhausted = await getInterviewAccess(student, { now });
  assert.equal(exhausted.canStart, false);
  assert.equal(exhausted.code, "CAMPUS_INTERVIEW_LIMIT_REACHED");
});

test("admins start and extend a campus trial through the API handler", async (t) => {
  const { updateCampusTrial } = await import("../controllers/adminInstitution.controller.js");
  const Institution = (await import("../models/Institution.model.js")).default;
  const AdminLog = (await import("../models/AdminLog.model.js")).default;
  const record = { _id: new Types.ObjectId(), name: "Test College", status: "active", campusSubscription: undefined,
    save: async () => record };
  t.mock.method(Institution, "findById", async () => record);
  const logs = t.mock.method(AdminLog, "create", async () => ({}));
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());

  const call = async (action) => {
    let status = 200;
    let body;
    const res = { status(code) { status = code; return this; }, json(data) { body = data; return this; } };
    await updateCampusTrial({ params: { id: String(record._id) }, body: { action }, user: { userId: new Types.ObjectId() } }, res);
    return { status, body };
  };

  assert.equal((await call("extend")).status, 409);
  assert.equal((await call("start")).status, 200);
  assert.equal(record.campusSubscription.paymentStatus, "trial");
  assert.equal(record.campusSubscription.startDate, today);
  const firstEnd = record.campusSubscription.endDate;
  assert.equal((await call("start")).status, 409);

  assert.equal((await call("extend")).status, 200);
  assert.equal(campusPlanError(record.campusSubscription), null);
  assert.equal(
    (Date.parse(record.campusSubscription.endDate) - Date.parse(firstEnd)) / 86400000,
    TRIAL_SLOT_DAYS,
  );
  assert.equal(logs.mock.callCount(), 2);

  record.campusSubscription = { ...record.campusSubscription, paymentStatus: "paid", amount: 100 };
  assert.equal((await call("extend")).status, 409);
  record.campusSubscription.status = "paused";
  assert.equal((await call("start")).status, 409);
  assert.equal(record.campusSubscription.paymentStatus, "paid");
  assert.equal((await call("bogus")).status, 400);
});

test("trial reminders go out 3 days and 1 day before the end, and once on ending", async () => {
  const { dueTrialReminder } = await import("../services/campusTrialReminder.service.js");
  const plan = trialPlan("2027-01-01"); // ends 2027-01-15
  assert.equal(dueTrialReminder(plan, at("2027-01-12")), null);
  assert.deepEqual(dueTrialReminder(plan, at("2027-01-13")), { key: "2027-01-15:3d", daysLeft: 3 });
  assert.equal(dueTrialReminder(plan, at("2027-01-14")), null);
  assert.deepEqual(dueTrialReminder(plan, at("2027-01-15")), { key: "2027-01-15:1d", daysLeft: 1 });
  assert.deepEqual(dueTrialReminder(plan, at("2027-01-16")), { key: "2027-01-15:ended", daysLeft: 0 });
  assert.equal(dueTrialReminder(plan, at("2027-02-01")), null);
  assert.equal(dueTrialReminder({ ...plan, paymentStatus: "paid" }, at("2027-01-13")), null);
  // Extending the trial changes the end date, so the next reminders are new keys.
  assert.equal(dueTrialReminder(extendTrialPlan(plan, "2027-01-10"), at("2027-01-28")).key, "2027-01-30:3d");
});

test("each trial reminder is claimed once, then emailed and logged for admins", async (t) => {
  const { runTrialReminders } = await import("../services/campusTrialReminder.service.js");
  const Institution = (await import("../models/Institution.model.js")).default;
  const TPO = (await import("../models/TPO.model.js")).default;
  const AdminNotification = (await import("../models/AdminNotification.model.js")).default;
  const nodemailer = (await import("nodemailer")).default;

  const institution = {
    _id: new Types.ObjectId(), name: "Trial College", contactEmail: "office@college.test",
    campusSubscription: trialPlan("2027-01-01"), trialRemindersSent: [],
  };
  const lean = (value) => ({ select() { return this; }, lean: async () => value });
  t.mock.method(Institution, "find", () => lean([institution]));
  let claimed = false;
  const claims = t.mock.method(Institution, "updateOne", async () => {
    const modifiedCount = claimed ? 0 : 1;
    claimed = true;
    return { modifiedCount };
  });
  t.mock.method(TPO, "find", () => lean([{ email: "Officer@College.test" }, { email: "office@college.test" }]));
  t.mock.method(User, "find", () => lean([]));
  const mails = [];
  t.mock.method(nodemailer, "createTransport", () => ({ sendMail: async (mail) => { mails.push(mail); } }));
  const notes = t.mock.method(AdminNotification, "create", async (doc) => doc);

  assert.deepEqual(await runTrialReminders(at("2027-01-13")), { checked: 1, sent: 1 });
  assert.deepEqual(claims.mock.calls[0].arguments[1], { $addToSet: { trialRemindersSent: "2027-01-15:3d" } });
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, "office@college.test, officer@college.test");
  assert.match(mails[0].subject, /3 days left/);
  assert.match(notes.mock.calls[0].arguments[0].title, /ends in 3 days: Trial College/);

  // Another server (or a second run) loses the claim and sends nothing.
  assert.deepEqual(await runTrialReminders(at("2027-01-13")), { checked: 1, sent: 0 });
  assert.equal(mails.length, 1);

  // A failed send releases the claim, so a later run retries it.
  claimed = false;
  nodemailer.createTransport.mock.mockImplementation(() => ({ sendMail: async () => { throw new Error("smtp down"); } }));
  assert.deepEqual(await runTrialReminders(at("2027-01-15")), { checked: 1, sent: 0 });
  const release = claims.mock.calls.at(-1).arguments[1];
  assert.deepEqual(release, { $pull: { trialRemindersSent: "2027-01-15:1d" } });
  assert.equal(notes.mock.callCount(), 1);
});

test("every access check reads its limits from the single plans table", async () => {
  const plans = await import("../config/plans.js");
  const { config } = await import("../middleware/aiUsageTracker.middleware.js");
  const interviewAccess = await import("../services/interview-access.service.js");
  for (const tier of ["free", "one-time", "pro"]) {
    const user = new User({ email: `${tier}@plans.test`, subscription: { tier, status: "active" } });
    for (const [limit, value] of Object.entries(plans.PLAN_LIMITS[tier])) {
      assert.equal(user.getUsageLimit(limit), value, `${tier} ${limit}`);
    }
    for (const feature of plans.PLAN_FEATURES[tier]) assert.equal(user.canAccessFeature(feature), true);
  }
  assert.equal(config.QUOTA_LIMITS.free.monthly, plans.PLAN_LIMITS.free.aiGenerationsPerMonth);
  assert.equal(config.QUOTA_LIMITS["one-time"].periodLimit, plans.PLAN_LIMITS["one-time"].aiGenerationsPerMonth);
  assert.equal(interviewAccess.PRO_INTERVIEWS_PER_MONTH, plans.PRO_INTERVIEWS_PER_MONTH);
  assert.equal(CAMPUS_STUDENT_LIMITS, plans.CAMPUS_STUDENT_LIMITS);
  assert.equal(plans.PLAN_LIMITS.free.atsScansPerMonth, 1);
});
