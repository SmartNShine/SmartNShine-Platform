import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import mongoose from "mongoose";

Object.assign(process.env, {
  JWT_SECRET: "promo-sharing-integration-test-jwt-secret-0001",
  SESSION_SECRET: "promo-sharing-integration-test-session-secret-01",
  CLIENT_URL: "https://smartnshine.in",
  EMAIL_USER: "",
  EMAIL_PASSWORD: "",
});

const { connectTestDatabase, mongoUnavailable } = await import("./helpers/mongo.js");
const { generateToken } = await import("../middleware/auth.middleware.js");
const { default: InterviewResult } = await import("../models/InterviewResult.model.js");
const { default: InterviewSession } = await import("../models/InterviewSession.model.js");
const { default: Institution } = await import("../models/Institution.model.js");
const { default: PromoCampaign } = await import("../models/PromoCampaign.model.js");
const { default: PromoEvent } = await import("../models/PromoEvent.model.js");
const { default: PromoInvitation } = await import("../models/PromoInvitation.model.js");
const { default: PromoRedemption } = await import("../models/PromoRedemption.model.js");
const { default: ReadinessSnapshot } = await import("../models/ReadinessSnapshot.model.js");
const { default: Resume } = await import("../models/Resume.model.js");
const { default: StudentInstitution } = await import("../models/StudentInstitution.model.js");
const { default: Subscription } = await import("../models/Subscription.model.js");
const { default: User } = await import("../models/User.model.js");
const { default: adminRoutes } = await import("../routes/admin.routes.js");
const { default: offerRoutes } = await import("../routes/promoOffer.routes.js");
const { default: tpoRoutes } = await import("../routes/tpo.routes.js");
const { attachCampusPlan, resolveCampusPlan } = await import("../services/campusEntitlement.service.js");
const { getInterviewAccess } = await import("../services/interview-access.service.js");
const { hashToken, randomToken, redeemSeat } = await import("../services/promoCampaign.service.js");

const DAY = 24 * 60 * 60 * 1000;
const indiaDay = (offset = 0) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + offset * DAY));
const thisYear = Number(indiaDay().slice(0, 4));

test("college offer shared with the placement cell", { skip: mongoUnavailable }, async (t) => {
  await connectTestDatabase(t);
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));

  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  app.use("/api/admin", adminRoutes);
  app.use("/api/offers", offerRoutes);
  app.use("/api/tpo", tpoRoutes);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  let caller = 0;
  const http = async (method, path, auth, body) => {
    caller += 1;
    const response = await fetch(base + path, {
      method,
      headers: {
        "x-forwarded-for": `10.1.${caller >> 8}.${caller & 255}`,
        "content-type": "application/json",
        ...(auth ? { authorization: `Bearer ${auth}` } : {}),
      },
      body: body && JSON.stringify(body),
    });
    const text = await response.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* CSV */ }
    return { status: response.status, data, text };
  };

  const admin = await User.create({ email: "admin@smartnshine.test", password: "password-1", name: "Admin", role: "admin" });
  const adminToken = generateToken(admin._id, admin.email);

  let number = 0;
  /** A college with an officer, and an open campaign linked to it. Every step goes through the admin API. */
  const setUp = async ({ studentLimit = 100, trial = false, seats = 100 } = {}) => {
    number += 1;
    const email = `tpo${number}@college.test`;
    const campus = await http("POST", "/admin/institutions", adminToken, {
      institutionName: `SGGS ${number}`, shortName: "SGGS", institutionEmail: `office${number}@college.test`,
      tpoName: "Officer", tpoEmail: email, tpoPassword: "first-password", studentLimit, startTrial: trial,
    });
    assert.equal(campus.status, 201, campus.text);
    const institutionId = campus.data.institution._id;
    const created = await http("POST", "/admin/campaigns", adminToken, {
      name: "SGGS offer", institutionName: "SGGS", slug: `sggs-${number}`, allowedDomains: "sggs.ac.in",
      durationDays: 15, maxRedemptions: seats, institutionId,
    });
    assert.equal(created.status, 201, created.text);
    const campaignId = created.data.campaign._id;
    assert.equal((await http("POST", `/admin/campaigns/${campaignId}/status`, adminToken, { status: "active" })).status, 200);
    const invitation = await PromoInvitation.create({ campaignId, type: "shared", tokenHash: hashToken(randomToken()) });
    return { institutionId, campaignId, invitationId: invitation._id, email, branch: campus.data.institution.departments[0]._id };
  };
  const officer = async ({ email }, password = "first-password") => {
    const login = await http("POST", "/tpo/auth/login", null, { email, password });
    assert.equal(login.status, 200, login.text);
    return login.data.token;
  };
  let students = 0;
  const claim = async ({ campaignId, invitationId }, name = "Asha") => {
    students += 1;
    const email = `student${students}@sggs.ac.in`;
    const { user } = await redeemSeat({ campaignId, invitationId, identity: { sub: `google-${students}`, email, name } });
    return { id: user._id, email, token: generateToken(user._id, user.email) };
  };
  const answer = (student, body) => http("POST", "/offers/sharing", student.token, body);
  const agree = (student, extra) => answer(student, { share: true, passingYear: thisYear + 1, ...extra });
  const card = async (student) => (await http("GET", "/offers/sharing", student.token)).data.sharing;
  const listed = async (token, query = "") => (await http("GET", `/tpo/students${query}`, token)).data.data;
  const campaign = async ({ campaignId }) => (await http("GET", `/admin/campaigns/${campaignId}`, adminToken)).data;

  await t.test("claiming shares nothing until the student agrees", async () => {
    const college = await setUp({ trial: true });
    const tpo = await officer(college);
    const student = await claim(college, "Asha Rao");

    assert.equal((await listed(tpo, "?status=all")).students.length, 0);
    const asked = await card(student);
    assert.equal(asked.state, "ask");
    assert.equal(asked.shortName, "SGGS");
    assert.deepEqual(asked.years, [0, 1, 2, 3, 4, 5].map((n) => thisYear + n));
    assert.ok(asked.branches.some(({ id }) => id === college.branch));
    const before = (await http("GET", "/tpo/reports/overview", tpo)).data.data.offer;
    assert.deepEqual([before.claimed, before.sharing, before.unanswered], [1, 0, 1]);

    const agreed = await agree(student, { branchId: college.branch, rollNumber: "2023BEC042" });
    assert.equal(agreed.status, 200, agreed.text);
    assert.equal(agreed.data.sharing.state, "on");
    assert.equal((await agree(student)).data.sharing.state, "on", "agreeing twice is fine");

    const { students: rows, seatUsage } = await listed(tpo);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].name, "Asha Rao");
    assert.equal(rows[0].rollNumber, "2023BEC042");
    assert.match(rows[0].departmentName, /Computer Science/);
    assert.equal(rows[0].batchName, `${thisYear - 3}-${thisYear + 1}`);
    assert.equal(seatUsage.used, 1);
    const link = await StudentInstitution.findOne({ userId: student.id });
    assert.equal(link.consentGiven, true);
    assert.ok(link.consentGivenAt);
    assert.equal(link.source, "college_promotion");
    assert.equal((await http("GET", `/tpo/students/${student.id}`, tpo)).status, 200);
  });

  await t.test("saying no keeps the plan and hides the student", async () => {
    const college = await setUp({ trial: true });
    const tpo = await officer(college);
    const student = await claim(college);
    assert.equal((await answer(student, { share: false })).data.sharing.state, "off");
    assert.equal((await User.findById(student.id)).subscription.tier, "pro");
    assert.equal(await StudentInstitution.countDocuments({ userId: student.id }), 0);
    assert.equal((await http("GET", `/tpo/students/${student.id}`, tpo)).status, 403);
    assert.equal((await http("GET", "/tpo/reports/overview", tpo)).data.data.offer.declined, 1);
    assert.equal((await agree(student)).data.sharing.state, "on", "they can change their mind");
  });

  await t.test("stopping hides the student at once, and only the student can turn it on again", async () => {
    const college = await setUp({ trial: true });
    const tpo = await officer(college);
    const student = await claim(college);
    await agree(student);
    await http("GET", "/tpo/reports/overview", tpo);
    assert.equal(await ReadinessSnapshot.countDocuments({ userId: student.id }), 1);

    assert.equal((await answer(student, { share: false })).data.sharing.state, "off");
    assert.equal((await listed(tpo, "?status=all")).students.length, 0);
    assert.equal((await http("GET", `/tpo/students/${student.id}`, tpo)).status, 403);
    assert.equal(await ReadinessSnapshot.countDocuments({ userId: student.id }), 0);
    assert.equal((await http("PUT", `/tpo/students/${student.id}/reactivate`, tpo)).status, 404);
    assert.deepEqual(await PromoEvent.find({ userId: student.id }).sort({ createdAt: 1 }).distinct("type"), ["sharing_started", "sharing_stopped"]);
    assert.equal((await agree(student)).data.sharing.state, "on");
    assert.equal((await listed(tpo)).students.length, 1);

    // The other way round: the college removed them, so only the college can undo it.
    assert.equal((await http("PUT", `/tpo/students/${student.id}/deactivate`, tpo, {})).status, 200);
    assert.equal((await card(student)).state, "removed");
    assert.equal((await agree(student)).status, 409);
  });

  await t.test("a newer claim never hides a college the student shares with", async () => {
    const [first, second] = [await setUp({ trial: true }), await setUp({ trial: true })];
    const student = await claim(first);
    await agree(student);
    // A second offer can be claimed once the first plan is over. Sharing with the first college is still on.
    const over = new Date(Date.now() - DAY);
    await Subscription.updateOne({ userId: student.id }, { endDate: over });
    await User.updateOne({ _id: student.id }, { "subscription.endDate": over });
    await redeemSeat({
      campaignId: second.campaignId, invitationId: second.invitationId,
      identity: { sub: `google-${students}`, email: student.email, name: "Asha" },
    });

    const shared = (institutionId) => StudentInstitution.countDocuments({ userId: student.id, institutionId, status: "active" });
    assert.equal((await card(student)).state, "on");
    assert.equal((await answer(student, { share: false })).status, 200);
    assert.deepEqual([await shared(first.institutionId), await shared(second.institutionId)], [0, 0], "stopped with the first college");
    assert.equal((await card(student)).state, "ask", "now asked about the second");
  });

  await t.test("bad answers are refused and strangers are never asked", async () => {
    const college = await setUp({ trial: true });
    const student = await claim(college);
    for (const body of [
      {}, { share: "yes" }, { share: true }, { share: true, passingYear: thisYear + 9 },
      { share: true, passingYear: thisYear, rollNumber: "=HYPERLINK(1)" },
      { share: true, passingYear: thisYear, branchId: String(new mongoose.Types.ObjectId()) },
      { share: true, passingYear: thisYear, branchId: { $ne: null } },
    ]) assert.equal((await answer(student, body)).status, 400, JSON.stringify(body));
    assert.equal(await StudentInstitution.countDocuments({ userId: student.id }), 0);
    assert.equal((await http("GET", "/offers/sharing")).status, 401);

    const outsider = await User.create({ email: "someone@example.test", password: "password-1", name: "Someone" });
    const token = generateToken(outsider._id, outsider.email);
    assert.equal((await http("GET", "/offers/sharing", token)).data.sharing, null);
    assert.equal((await http("POST", "/offers/sharing", token, { share: true, passingYear: thisYear })).status, 404);

    await Subscription.updateOne({ userId: student.id }, { endDate: new Date(Date.now() - DAY) });
    assert.equal(await card(student), null, "nothing to ask once the plan is over");
  });

  await t.test("sharing never lifts the offer's limits, unless the college buys a plan", async () => {
    const college = await setUp({ trial: true });
    const student = await claim(college);
    await agree(student);
    const limits = async () => {
      const user = await attachCampusPlan(await User.findById(student.id));
      const { monthlyLimit } = await getInterviewAccess(user);
      return [user.getUsageLimit("resumesPerMonth"), user.getUsageLimit("atsScansPerMonth"), monthlyLimit];
    };
    assert.deepEqual(await limits(), [5, 15, 3], "college on a trial");
    assert.equal((await card(student)).collegePlan, false);
    await Institution.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(college.institutionId) }, { $unset: { campusSubscription: 1 } },
    );
    assert.deepEqual(await limits(), [5, 15, 3], "college without any plan set");

    const trialing = await setUp({ trial: true });
    const invited = await User.create({ email: "invited@sggs.ac.in", password: "password-1", name: "Invited" });
    await StudentInstitution.create({ userId: invited._id, institutionId: trialing.institutionId, status: "active", consentGiven: true });
    assert.equal((await resolveCampusPlan(invited._id)).kind, "trial", "students the college invites itself still get its trial");

    const paid = await http("PATCH", `/admin/institutions/${college.institutionId}`, adminToken, {
      campusSubscription: { plan: "Campus Pro", amount: 50000, status: "active", paymentStatus: "paid", startDate: indiaDay(), endDate: indiaDay(365), features: ["analytics"] },
    });
    assert.equal(paid.status, 200, paid.text);
    assert.deepEqual(await limits(), [Infinity, Infinity, 10], "college with a paid plan");
    assert.equal((await card(student)).collegePlan, true, "the card warns that stopping ends the college's plan");
  });

  await t.test("a full college list refuses sharing but never the claim", async () => {
    const college = await setUp({ studentLimit: 2, trial: true });
    const claimed = [];
    for (let i = 0; i < 6; i += 1) claimed.push(await claim(college));
    const results = await Promise.all(claimed.map((student) => agree(student)));
    assert.equal(results.filter(({ status }) => status === 200).length, 2);
    assert.ok(results.filter(({ status }) => status !== 200).every(({ status, data }) => status === 409 && data.code === "college_full"));
    assert.equal(await StudentInstitution.countDocuments({ institutionId: college.institutionId }), 2);
    const { batches } = await Institution.findById(college.institutionId);
    assert.equal(batches.filter(({ endYear }) => endYear === thisYear + 1).length, 1, "one batch for each passing year");
  });

  await t.test("the officer's 15 days start and stop with the trial, and students can agree before it", async () => {
    const college = await setUp();
    const student = await claim(college);
    const id = college.institutionId;
    const trial = (action) => http("POST", `/admin/institutions/${id}/trial`, adminToken, { action });
    assert.equal((await campaign(college)).college.access.legacy, true, "no plan set yet");
    assert.equal((await trial("start")).status, 200);
    let { access } = (await campaign(college)).college;
    assert.deepEqual([access.status, access.trial, access.endDate], ["active", true, indiaDay(14)]);
    const tpo = await officer(college);

    await Institution.updateOne({ _id: id }, { "campusSubscription.startDate": indiaDay(-15), "campusSubscription.endDate": indiaDay(-1) });
    const blocked = await http("GET", "/tpo/reports/overview", tpo);
    assert.equal(blocked.status, 403);
    assert.equal(blocked.data.subscriptionStatus, "expired");
    assert.equal((await agree(student)).data.sharing.state, "on");
    assert.equal((await answer(student, { share: false })).data.sharing.state, "off", "stopping works after the trial too");
    await agree(student);

    assert.equal((await trial("extend")).status, 200);
    ({ access } = (await campaign(college)).college);
    assert.equal(access.status, "active");
    assert.equal((await http("GET", "/tpo/reports/overview", tpo)).data.data.offer.sharing, 1);
  });

  await t.test("the admin links a real college, and can't switch it under students who agreed", async () => {
    const college = await setUp({ trial: true });
    const other = await setUp({ trial: true });
    const link = (institutionId) => http("PATCH", `/admin/campaigns/${college.campaignId}`, adminToken, { institutionId });
    assert.equal((await link("nonsense")).status, 400);
    assert.equal((await link(String(new mongoose.Types.ObjectId()))).status, 400);
    assert.equal((await link(other.institutionId)).status, 200, "free to change before anyone agrees");
    assert.equal((await link(college.institutionId)).status, 200);

    const student = await claim(college);
    await agree(student);
    await answer(await claim(college), { share: false });
    await claim(college);
    assert.equal((await link(other.institutionId)).status, 400);
    assert.equal((await link(null)).status, 400);
    assert.equal((await link(college.institutionId)).status, 200, "saving the form without a change is fine");

    const { college: summary } = await campaign(college);
    assert.equal(summary.officers, 1);
    assert.deepEqual(summary.studentSeats, { used: 1, limit: 100 });
    assert.deepEqual([summary.sharing.claimed, summary.sharing.sharing, summary.sharing.declined, summary.sharing.unanswered], [3, 1, 1, 1]);
    const csv = (await http("GET", `/admin/campaigns/${college.campaignId}/redemptions/export`, adminToken)).text.split("\r\n");
    assert.deepEqual(csv.map((row) => row.split(",").at(-1)), ['"Shares progress"', '"Yes"', '"No"', '"Not answered"']);

    assert.equal((await http("DELETE", `/admin/institutions/${college.institutionId}`, adminToken)).status, 409, "a college in use stays");
    // Colleges deleted before that rule existed still leave campaigns to repair.
    await Institution.deleteOne({ _id: college.institutionId });
    assert.deepEqual((await campaign(college)).college, { missing: true });
    assert.equal(await card(student), null);
    assert.equal((await link(other.institutionId)).status, 200, "a deleted college can be replaced");
    assert.equal((await card(student)).state, "ask", "a new college needs a new yes");
  });

  await t.test("the dashboard scores all 60 students, keeps scores current, and searches every page", async () => {
    const college = await setUp({ trial: true });
    const tpo = await officer(college);
    const users = await User.insertMany(Array.from({ length: 60 }, (_, i) => ({
      email: `bulk${i}@sggs.ac.in`, name: `Student ${String(i).padStart(2, "0")}`, provider: "google", googleId: `bulk-${i}`,
    })));
    await StudentInstitution.insertMany(users.map(({ _id }, i) => ({
      userId: _id, institutionId: college.institutionId, status: "active", consentGiven: true, rollNumber: `ROLL-${i}`,
    })));
    const overview = async () => (await http("GET", "/tpo/reports/overview", tpo)).data.data;
    const first = await overview();
    assert.ok(first.kpis.avgReadiness > 0, "a score without opening the Readiness page first");
    assert.equal(Object.values(first.readinessDistribution).reduce((a, b) => a + b), 60);
    await overview();
    const snapshots = (query = {}) => ReadinessSnapshot.countDocuments({ institutionId: college.institutionId, ...query });
    assert.equal(await snapshots(), 60, "nothing changed, so nothing is scored again");

    // The last student builds a resume an hour after being scored.
    const last = users.at(-1)._id;
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
    await ReadinessSnapshot.updateMany({ institutionId: college.institutionId }, { computedAt: hourAgo });
    await Resume.create({ userId: last, name: "Student 59", summary: "Final year student who builds small web tools.", education: [{}] });
    await overview();
    assert.equal(await snapshots(), 61);
    assert.equal(await snapshots({ userId: last }), 2);

    const all = (await http("GET", "/tpo/readiness?refresh=true", tpo)).data.data;
    assert.deepEqual(all.refreshed, { updated: 60, remaining: 0 });
    assert.equal(all.students.length, 60);

    const found = await listed(tpo, "?search=student%2059");
    assert.equal(found.students.length, 1);
    assert.equal(found.pagination.total, 1);
    assert.equal((await listed(tpo, "?search=ROLL-58")).students[0].name, "Student 58");
    assert.equal((await listed(tpo, "?search=.*")).students.length, 0, "search text is not a pattern");

    const session = await InterviewSession.collection.insertOne({ userId: last, status: "completed", createdAt: new Date() });
    await InterviewResult.collection.insertOne({ userId: last, sessionId: session.insertedId, overallScore: 70, createdAt: new Date() });
    const row = (await http("GET", "/tpo/reports/export/students", tpo)).text.split("\n").find((line) => line.includes("Student 59"));
    assert.equal(row.split(",").at(-2), "1", "the export counts finished interviews");
  });

  await t.test("an officer can change their password, and older logins stop", async () => {
    const college = await setUp({ trial: true });
    const old = await officer(college);
    const change = (auth, currentPassword, newPassword) => http("PUT", "/tpo/auth/password", auth, { currentPassword, newPassword });
    assert.equal((await change(old, "wrong", "second-password")).status, 400);
    assert.equal((await change(old, "first-password", "short")).status, 400);
    assert.equal((await change(old, "first-password", "first-password")).status, 400);
    await new Promise((resolve) => setTimeout(resolve, 1100)); // Login times have one-second precision.
    const changed = await change(old, "first-password", "second-password");
    assert.equal(changed.status, 200, changed.text);
    assert.equal((await http("GET", "/tpo/students", old)).status, 401);
    assert.equal((await http("GET", "/tpo/students", changed.data.token)).status, 200);
    assert.equal((await http("POST", "/tpo/auth/login", null, { email: college.email, password: "first-password" })).status, 401);
    await officer(college, "second-password");
  });
});
