import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import PDFDocument from "pdfkit";

Object.assign(process.env, {
  JWT_SECRET: "user-journey-integration-test-jwt-secret-00001",
  SESSION_SECRET: "user-journey-integration-test-session-secret-01",
  EMAIL_USER: "",
  EMAIL_PASSWORD: "",
  OPENAI_API_KEY: "test",
});

const { connectTestDatabase, mongoUnavailable } = await import("./helpers/mongo.js");
const { PLAN_LIMITS, PROMO_LIMIT_FIELDS } = await import("../config/plans.js");
const { generateToken } = await import("../middleware/auth.middleware.js");
const { trialPlan } = await import("../utils/campusSubscription.js");
const { default: Institution } = await import("../models/Institution.model.js");
const { default: PromoCampaign } = await import("../models/PromoCampaign.model.js");
const { default: Resume } = await import("../models/Resume.model.js");
const { default: StudentInstitution } = await import("../models/StudentInstitution.model.js");
const { default: Subscription } = await import("../models/Subscription.model.js");
const { default: TPO } = await import("../models/TPO.model.js");
const { default: User } = await import("../models/User.model.js");
const { default: adminRoutes } = await import("../routes/admin.routes.js");
const { buildFirstResume } = await import("../../client/src/components/dashboard/firstResumeDraft.js");
const { default: resumeRoutes } = await import("../routes/resume.routes.js");

const DAY = 24 * 60 * 60 * 1000;

test("a better plan never allows fewer resume uploads", () => {
  const [free, pass, pro] = ["free", "one-time", "pro"].map((tier) => PLAN_LIMITS[tier].aiResumeExtractionsPerDay);
  assert.ok(free > 0 && free <= pass && pass <= pro);
  assert.ok(free <= PROMO_LIMIT_FIELDS.aiResumeExtractionsPerDay.default, "a college offer isn't worse than free");
  assert.equal(pro, Infinity, "the pricing page sells Pro uploads as unlimited");
});

test("user journey and deleting a college", { skip: mongoUnavailable }, async (t) => {
  await connectTestDatabase(t);
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const app = express();
  app.use(express.json());
  app.use("/api/admin", adminRoutes);
  app.use("/api/resume", resumeRoutes);
  let readable = true; // whether the pretend AI can read the file
  app.post("/provider/chat/completions", (_req, res) => {
    if (!readable) return res.set("x-should-retry", "false").status(400).json({ error: { message: "no" } });
    res.json({ choices: [{ message: { content: JSON.stringify({ name: "Asha Rao", skills: [] }) } }], usage: { total_tokens: 1 } });
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${server.address().port}/provider`;
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const http = async (method, path, token, body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method,
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };

  let number = 0;
  const person = async ({ daysAgo = 1, ...fields } = {}) => {
    number += 1;
    const user = await User.create({ email: `person${number}@mail.test`, password: "password-1", name: "Person", ...fields });
    await User.collection.updateOne({ _id: user._id }, { $set: { createdAt: new Date(Date.now() - daysAgo * DAY) } });
    return { id: user._id, token: generateToken(user._id, user.email) };
  };
  const admin = await person({ role: "admin" });
  const college = (name) => Institution.create({ name, studentLimit: 100, contactEmail: `${number += 1}@college.test` });
  const payment = (userId, fields) => Subscription.create({
    userId, tier: "pro", plan: "monthly", status: "active", amount: 89, receiptId: `r${number += 1}`, paymentId: `pay_${number}`, ...fields,
  });

  await t.test("counts each step once per person, without staff or demo students", async () => {
    await person();
    const saver = await person();
    await Resume.create([{ userId: saver.id }, { userId: saver.id }]);
    const deleted = await person({ usage: { resumesCreated: 1, resumesDownloaded: 2 } });
    await payment(deleted.id);
    await payment(deleted.id, { status: "expired" });
    const unpaid = await person();
    await payment(unpaid.id, { status: "failed" });
    await payment(unpaid.id, { paymentMethod: "manual", isManualGrant: true });
    await person({ daysAgo: 60 });
    const student = await person({ usage: { resumesCreated: 1 } });
    await StudentInstitution.create({ userId: student.id, institutionId: (await college("SmartNShine Demo College"))._id });

    const recent = (await http("GET", "/admin/journey", admin.token)).data.data;
    assert.equal(recent.period, "week");
    assert.deepEqual(recent.total, { signedUp: 4, savedResume: 2, downloaded: 1, paid: 1 });
    const all = (await http("GET", "/admin/journey?days=all", admin.token)).data.data;
    assert.equal(all.period, "month");
    assert.equal(all.total.signedUp, 5);
    assert.ok(all.rows.length >= 2);
    assert.ok(all.rows[0].start > all.rows.at(-1).start, "newest first");
    assert.equal((await http("GET", "/admin/journey?days=7", admin.token)).status, 400);
    assert.equal((await http("GET", "/admin/journey", saver.token)).status, 403);
  });

  await t.test("records how a first resume was started", async () => {
    const user = await person();
    const saved = await http("POST", "/resume/save", user.token, { name: "Asha Rao", resumeTitle: "My resume", startedFrom: "guided" });
    assert.equal(saved.status, 201);
    assert.equal(saved.data.startedFrom, "guided");
    await Resume.create({ userId: admin.id, startedFrom: "upload" });
    const { data } = (await http("GET", "/admin/journey", admin.token)).data;
    assert.deepEqual(data.startedFrom, { upload: 0, guided: 1, checker: 0 });

    const draft = buildFirstResume({
      name: " Asha Rao ", email: "asha@mail.test", targetJobRole: "Data analyst", institution: "SGGS", degree: "B.Tech", endDate: "2027", gpa: "8.2",
      skills: "Python, SQL,, Excel ", projectName: "Library system", projectTools: "Java, MySQL", projectPoints: "- Built search\n\n• Added returns",
    });
    const full = await http("POST", "/resume/save", (await person()).token, draft);
    assert.equal(full.status, 201);
    assert.equal(full.data.name, "Asha Rao");
    assert.equal(full.data.resumeTitle, "Data analyst resume");
    assert.deepEqual(full.data.skills[0].items, ["Python", "SQL", "Excel"]);
    assert.deepEqual(full.data.projects[0].bullets, ["Built search", "Added returns"]);
    assert.equal(full.data.education[0].endDate, "2027");
    const nameOnly = await http("POST", "/resume/save", (await person()).token, buildFirstResume({ name: "Ravi" }));
    assert.equal(nameOnly.status, 201);
    assert.deepEqual([nameOnly.data.education.length, nameOnly.data.projects.length, nameOnly.data.skills.length], [0, 0, 0]);

    const wrong = await http("POST", "/resume/save", (await person()).token, { name: "Ravi", startedFrom: "elsewhere" });
    assert.equal(wrong.status, 400);
  });

  await t.test("uploads are counted for every plan, and only when the file was read", async () => {
    const pdf = new PDFDocument();
    const chunks = [];
    pdf.on("data", (chunk) => chunks.push(chunk));
    const ready = once(pdf, "end");
    pdf.text("Asha Rao. Built a library system in Java and MySQL, and added search and returns for the college library.");
    pdf.end();
    await ready;
    const upload = async (token) => {
      const body = new FormData();
      body.set("resume", new Blob(chunks, { type: "application/pdf" }), "asha.pdf");
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/resume/upload`, {
        method: "POST", headers: { authorization: `Bearer ${token}` }, body,
      });
      return { status: response.status, data: await response.json() };
    };

    const free = await person();
    readable = false;
    assert.equal((await upload(free.token)).status, 503);
    readable = true;
    for (let i = 0; i < PLAN_LIMITS.free.aiResumeExtractionsPerDay; i += 1) {
      const read = await upload(free.token);
      assert.equal(read.status, 200, JSON.stringify(read.data));
    }
    const refused = await upload(free.token);
    assert.equal(refused.status, 403);
    assert.match(refused.data.message, /uploaded 2 resumes today/);
    assert.equal((await User.findById(free.id)).usage.aiResumeExtractions, 2);

    // A placement officer's account lives in its own collection and has nothing to count.
    const campus = await college("Officer College");
    const startDate = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
    await Institution.updateOne({ _id: campus._id }, { campusSubscription: trialPlan(startDate) });
    const officer = await TPO.create({ name: "Officer", email: "uploads@college.test", password: "password-1", institutionId: campus._id });
    const officerToken = jwt.sign({ userId: officer._id, email: officer.email, role: "tpo", userType: "tpo" }, process.env.JWT_SECRET);
    const officerUpload = await upload(officerToken);
    assert.equal(officerUpload.status, 200, JSON.stringify(officerUpload.data));

    const today = { usage: { aiResumeExtractionsToday: 4 } };
    const endDate = new Date(Date.now() + DAY);
    const pass = await person({ ...today, subscription: { tier: "one-time", plan: "one-time", status: "active", endDate } });
    assert.deepEqual([(await upload(pass.token)).status, (await upload(pass.token)).status], [200, 403]);
    const pro = await person({ usage: { aiResumeExtractionsToday: 30 }, subscription: { tier: "pro", plan: "monthly", status: "active", endDate } });
    assert.equal((await upload(pro.token)).status, 200);

    // The admin page shows the same counts and limits, without counts left over from an earlier day.
    await person({ usage: { aiResumeExtractionsToday: 9, lastDailyReset: new Date(Date.now() - 2 * DAY) } });
    const { summary, users } = (await http("GET", "/admin/ai-extraction-usage", admin.token)).data.data;
    assert.deepEqual(summary, { uploads: 31 + 5 + 2, people: 3, atLimit: 2 });
    assert.deepEqual(users.map(({ tier, uploads, limit, atLimit }) => [tier, uploads, limit, atLimit]), [
      ["pro", 31, null, false], ["one-time", 5, 5, true], ["free", 2, 2, true],
    ]);
    const dashboard = (await http("GET", "/admin/dashboard/stats", admin.token)).data.data.stats;
    assert.deepEqual(dashboard.aiExtractions, { today: 38, activeUsers: 3, usersAtLimit: 2 });
  });

  await t.test("a college stays while a campaign that hasn't ended uses it", async () => {
    const { _id } = await college("SGGS");
    await TPO.create({ name: "Officer", email: "officer@college.test", password: "password-1", institutionId: _id });
    const campaign = await PromoCampaign.create({
      name: "SGGS offer", slug: "sggs", institutionName: "SGGS", institutionId: _id, allowedDomains: ["sggs.ac.in"],
      durationDays: 15, maxRedemptions: 100, status: "paused",
    });
    const remove = () => http("DELETE", `/admin/institutions/${_id}`, admin.token);
    const refused = await remove();
    assert.equal(refused.status, 409);
    assert.match(refused.data.message, /SGGS offer/);
    assert.ok(await Institution.exists({ _id }));
    assert.equal(await TPO.countDocuments({ institutionId: _id }), 1, "its officers are kept too");

    await PromoCampaign.updateOne({ _id: campaign._id }, { expiresAt: new Date(Date.now() - DAY) });
    assert.equal((await remove()).status, 200);
    assert.equal(await Institution.exists({ _id }), null);
  });
});
