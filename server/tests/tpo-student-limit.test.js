import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import net from "node:net";
import express from "express";
import mongoose from "mongoose";
import { authenticateToken, generateToken } from "../middleware/auth.middleware.js";
import { isAdmin } from "../middleware/admin.middleware.js";
import { createInstitution, listInstitutions, patchInstitution } from "../controllers/adminInstitution.controller.js";
import { campusAccess, CAMPUS_FEATURES, trialPlan } from "../utils/campusSubscription.js";
import subscriptionRoutes from "../routes/subscription.routes.js";
import { loadInterviewAccount } from "../middleware/interview.middleware.js";
import AdminLog from "../models/AdminLog.model.js";
import tpoRoutes from "../routes/tpo.routes.js";
import Institution from "../models/Institution.model.js";
import StudentInstitution from "../models/StudentInstitution.model.js";
import User from "../models/User.model.js";
import TPO from "../models/TPO.model.js";
import Announcement from "../models/Announcement.model.js";
import { countInstitutionStudentSeats, parseStudentLimit } from "../utils/institutionStudentLimit.js";

test("seat limits accept whole numbers from 1 to 500000 only", () => {
  for (const value of [1, "500", 500000]) assert.equal(parseStudentLimit(value), Number(value));
  for (const value of [null, undefined, 0, -1, true, {}, [1], "", " ", "5e2", "1.5", 1.5, "500x", 500001, Infinity, NaN]) {
    assert.equal(parseStudentLimit(value), null);
  }
});

const paidPlan = {
  plan: "Campus Pro", amount: 50000.25, status: "active", paymentStatus: "paid",
  startDate: "2020-01-01", endDate: "2099-12-31", features: Object.keys(CAMPUS_FEATURES),
};

test("campus dates include the whole first and last day in India", () => {
  const campus = { campusSubscription: { ...paidPlan, startDate: "2028-02-29", endDate: "2028-02-29" } };
  const status = (iso) => campusAccess(campus, new Date(iso)).status;
  assert.equal(status("2028-02-28T18:29:59.999Z"), "scheduled");
  assert.equal(status("2028-02-28T18:30:00.000Z"), "active");
  assert.equal(status("2028-02-29T18:29:59.999Z"), "active");
  assert.equal(status("2028-02-29T18:30:00.000Z"), "expired");
  assert.equal(campusAccess({ campusSubscription: null }).status, "invalid");
  assert.equal(campusAccess({ campusSubscription: { ...paidPlan, features: undefined } }).status, "invalid");
});

// Use a disposable local replica set. Never connect to the application's database.
async function startDatabase(t) {
  const dir = await mkdtemp(join(tmpdir(), "tpo-seats-"));
  const probe = net.createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  const host = `127.0.0.1:${port}`;
  const proc = spawn("mongod", [
    "--replSet", "seatTests", "--bind_ip", "127.0.0.1", "--port", String(port),
    "--dbpath", dir, "--logpath", join(dir, "mongod.log"), "--nounixsocket",
  ]);
  t.after(async () => {
    await mongoose.disconnect();
    if (proc.exitCode === null && proc.kill()) await once(proc, "exit");
    await rm(dir, { recursive: true, force: true });
  });
  const client = new mongoose.mongo.MongoClient(`mongodb://${host}/?directConnection=true`, {
    serverSelectionTimeoutMS: 10000,
  });
  try {
    await client.db("admin").command({
      replSetInitiate: { _id: "seatTests", members: [{ _id: 0, host }] },
    });
  } finally {
    await client.close();
  }
  await mongoose.connect(`mongodb://${host}/tpo_test?replicaSet=seatTests`);
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

const hasMongo = spawnSync("mongod", ["--version"]).status === 0;
test("TPO seat enforcement through the HTTP API", {
  skip: !hasMongo && "Install mongod to run the isolated replica-set tests",
}, async (t) => {
  await startDatabase(t);
  process.env.JWT_SECRET = "local-tpo-test-secret";
  const app = express();
  app.use(express.json());
  app.use("/tpo", tpoRoutes);
  app.use("/subscription", subscriptionRoutes);
  app.get("/interview-test", authenticateToken, loadInterviewAccount, (req, res) => res.json({ success: true }));
  app.get("/admin", authenticateToken, isAdmin, listInstitutions);
  app.post("/admin", authenticateToken, isAdmin, createInstitution);
  app.patch("/admin/:id", authenticateToken, isAdmin, patchInstitution);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const request = async (id, path, body, method = body ? "POST" : "GET", token) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method, headers: {
        authorization: `Bearer ${token || generateToken(String(id), "test@example.test")}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    assert.ok(response.status < 500, JSON.stringify(data));
    return { status: response.status, ...data };
  };

  const oid = () => new mongoose.Types.ObjectId();
  const admin = oid();
  await User.collection.insertOne({ _id: admin, email: "admin@example.test", role: "admin", status: "active" });
  const campus = async (studentLimit) => {
    const { _id: id } = await Institution.create({
      name: "Test Campus", contactEmail: `${oid()}@example.test`, studentLimit,
    });
    const officer = oid();
    await TPO.collection.insertOne({
      _id: officer, institutionId: id, email: `${officer}@example.test`, role: "tpo", status: "active",
    });
    return {
      id, officer,
      invite: (email, more = {}) => request(officer, "/tpo/students/invite", { email, ...more }),
      bulk: (students) => request(officer, "/tpo/students/bulk-import", { students }),
      change: (user, action) => request(officer, `/tpo/students/${user}/${action}`, {}, "PUT"),
      update: (studentLimit, more = {}) => request(admin, `/admin/${id}`, { studentLimit, ...more }, "PATCH"),
      used: () => countInstitutionStudentSeats(id),
    };
  };
  const consent = (id, token, more = {}) => request(id, "/tpo/students/consent", { token, ...more });
  const preview = (token) => request(admin, "/tpo/students/accept-invite", { token });

  await t.test("plan dates, payment and suspension apply to all officers and previously issued tokens", async () => {
    const credentials = { email: "primary@paid.test", password: "local-test" };
    const created = await request(admin, "/admin", {
      institutionName: "Paid Campus", institutionEmail: "campus@paid.test",
      tpoName: "Primary Officer", tpoEmail: credentials.email, tpoPassword: credentials.password,
      studentLimit: 2, campusSubscription: paidPlan,
    });
    assert.equal(created.status, 201);
    const id = created.institution._id;
    const patch = (data) => request(admin, `/admin/${id}`, data, "PATCH");
    const login = () => request(admin, "/tpo/auth/login", credentials);
    const token = (await login()).token;
    assert.ok(token);
    const get = (url) => request(created.tpo._id, url, undefined, "GET", token);
    const other = await TPO.create({name: "Officer", email: "other@paid.test", password: "local-test", institutionId: id});
    const outsider = await campus(5);
    const initial = await get("/subscription/status");
    assert.equal(initial.subscription.plan, paidPlan.plan);
    assert.equal(initial.subscription.endDate, paidPlan.endDate);
    assert.equal(initial.subscription.amount, paidPlan.amount);
    const invited = await request(other._id, "/tpo/students/invite", {email: "paid-student@example.test"});
    const { student, inviteToken } = invited.data;
    const list = await request(admin, "/admin");
    const record = list.institutions.find((row) => row._id === id);
    assert.equal(record.primaryTpo.email, credentials.email);
    assert.equal(record.studentSeatsUsed, 1);
    assert.equal(record.subscriptionStatus, "active");
    assert.equal(record.campusSubscription.paymentStatus, "paid");

    for (const [change, expected] of [
      [{ endDate: "2020-02-01" }, "expired"],
      [{ startDate: "2099-01-01" }, "scheduled"],
      [{ paymentStatus: "pending" }, "pending"],
      [{ status: "paused" }, "paused"],
      [{ status: "cancelled" }, "cancelled"],
    ]) {
      assert.equal((await patch({ campusSubscription: { ...paidPlan, ...change } })).status, 200);
      for (const result of [
        await login(), await get("/tpo/auth/profile"), await get("/subscription/status"),
        await get("/interview-test"), await request(other._id, "/tpo/students"),
        await request(other._id, "/tpo/students/invite", { email: "blocked@paid.test" }),
      ]) {
        assert.equal(result.status, 403);
        assert.equal(result.subscriptionStatus, expected);
      }
      assert.equal((await preview(inviteToken)).status, 403);
      assert.equal((await consent(student.userId, inviteToken)).status, 403);
      assert.equal((await request(outsider.officer, "/tpo/students")).status, 200);
    }
    const upgrade = { ...paidPlan, plan: "Campus Plus", amount: 0, paymentStatus: "waived" };
    assert.equal((await patch({ campusSubscription: upgrade, studentLimit: 5 })).status, 200);
    assert.equal((await get("/subscription/status")).subscription.plan, upgrade.plan);
    assert.equal((await get("/tpo/auth/profile")).data.institution.studentLimit, 5);
    assert.equal((await consent(student.userId, inviteToken)).status, 200);
    assert.equal((await login()).status, 200);
    assert.equal((await get("/interview-test")).status, 200);
    assert.equal(await AdminLog.countDocuments({ targetId: id, adminId: admin }), 6);
  });

  await t.test("admin validation and failed downgrades preserve seat counts and terms", async () => {
    const a = await campus(2);
    await a.invite("plan1@example.test");
    await a.invite("plan2@example.test");
    for (const bad of [
      null, {}, { ...paidPlan, plan: "  " }, { ...paidPlan, amount: -1 }, { ...paidPlan, amount: 2.345 },
      { ...paidPlan, amount: "100" }, { ...paidPlan, features: ["invalid"] },
      { ...paidPlan, paymentStatus: "unknown" }, { ...paidPlan, status: "expired" },
      { ...paidPlan, startDate: "2026-02-29" }, { ...paidPlan, endDate: "2019-01-01" },
    ]) {
      assert.equal((await a.update(3, { campusSubscription: bad })).status, 400);
    }
    assert.equal((await a.update(1, { campusSubscription: paidPlan })).status, 400);
    const original = await Institution.findById(a.id);
    assert.equal(original.studentLimit, 2);
    assert.equal(original.campusSubscription, undefined);
    assert.equal((await a.update(2, { campusSubscription: paidPlan })).status, 200);
    await request(a.officer, "/tpo/settings", { campusSubscription: { ...paidPlan, amount: 0 } }, "PUT");
    assert.equal((await Institution.findById(a.id)).campusSubscription.amount, paidPlan.amount);
    assert.equal((await a.update(3)).institution.campusSubscription.amount, paidPlan.amount);
  });

  await t.test("a free trial cannot replace an unexpired paid plan until it is cancelled", async () => {
    const a = await campus(5);
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
    const trial = { campusSubscription: trialPlan(today) };
    const saved = async () => (await Institution.findById(a.id)).campusSubscription;
    for (const change of [{}, { paymentStatus: "waived", amount: 0 }, { status: "paused" }, { startDate: "2099-01-01" }]) {
      assert.equal((await a.update(5, { campusSubscription: { ...paidPlan, ...change } })).status, 200);
      const refused = await a.update(7, trial);
      assert.equal(refused.status, 409);
      assert.match(refused.message, /Cancel that plan/);
      assert.equal((await saved()).plan, paidPlan.plan);
      assert.equal((await Institution.findById(a.id)).studentLimit, 5);
    }
    for (const change of [{ status: "cancelled" }, { endDate: "2020-12-31" }, { paymentStatus: "pending" }]) {
      assert.equal((await a.update(5, { campusSubscription: { ...paidPlan, ...change } })).status, 200);
      assert.equal((await a.update(5, trial)).status, 200);
      assert.equal((await saved()).paymentStatus, "trial");
    }
    // Trials can still be extended and converted to paid.
    assert.equal((await a.update(5, trial)).status, 200);
    assert.equal((await a.update(5, { campusSubscription: paidPlan })).status, 200);
  });

  await t.test("feature settings block direct API paths and student announcements while keeping core features", async () => {
    const a = await campus(2);
    const { student, inviteToken } = (await a.invite("features@example.test")).data;
    await consent(student.userId, inviteToken);
    const post = await Announcement.create({institutionId: a.id, createdBy: a.officer, title: "Test", content: "Test"});
    const feed = () => request(student.userId, `/tpo/announcements/for-student/${student.userId}`);
    const limitFeatures = (features) => a.update(2, { campusSubscription: { ...paidPlan, features } });
    assert.equal((await limitFeatures([])).status, 200);
    for (const path of ["analytics/resume", "analytics/interview", "readiness", "assignments", "announcements",
      "reports/export/students", "reports/batch-performance", `students/${student.userId}/assignments`]) {
      const denied = await request(a.officer, "/tpo/" + path);
      assert.equal(denied.status, 403, path);
      assert.equal(denied.code, "CAMPUS_FEATURE_DISABLED");
    }
    assert.equal((await feed()).status, 404);
    assert.equal((await request(student.userId, `/tpo/announcements/${post._id}/read`, {})).status, 404);
    assert.equal((await a.bulk([{ email: "bulk-feature@example.test" }])).status, 403);
    assert.equal((await request(a.officer, "/tpo/reports/overview")).status, 200);
    assert.equal((await request(a.officer, "/tpo/students")).status, 200);
    await limitFeatures(["bulkImport", "announcements"]);
    assert.equal((await feed()).status, 200);
    assert.equal((await a.bulk([{ email: "bulk-feature@example.test" }])).results.invited, 1);
    assert.equal((await a.invite("above-plan@example.test")).status, 403);
  });

  await t.test("admin provisioning sets the shared cap and TPO settings cannot override it", async () => {
    const created = await request(admin, "/admin", {
      institutionName: "Provisioned Campus", institutionEmail: "campus@example.test",
      tpoName: "Officer", tpoEmail: "officer@example.test", tpoPassword: "local-test", studentLimit: "1",
    });
    assert.equal(created.status, 201);
    const officer = created.tpo._id;
    const settings = await request(officer, "/tpo/settings", {
      studentLimit: 500, settings: { studentLimit: 500 },
    }, "PUT");
    assert.equal(settings.status, 200);
    assert.equal(settings.data.institution.studentLimit, 1);
    const added = await request(officer, "/tpo/students/invite", { email: "only@example.test" });
    assert.equal(added.status, 201);
    const edit = await request(officer, `/tpo/students/${added.data.student.userId}`, {
      status: "deactivated", consentGiven: true, institutionId: oid(), studentLimit: 999,
    }, "PUT");
    assert.equal(edit.data.link.status, "pending");
    assert.equal(edit.data.link.consentGiven, false);
    const denied = await request(officer, "/tpo/students/invite", { email: "also@example.test" });
    assert.equal(denied.status, 403);
    assert.deepEqual(denied.seatUsage, { used: 1, limit: 1 });
  });

  await t.test("one-by-one invitations from an empty campus accept 1 through 500 and reject 501", async () => {
    const a = await campus(500);
    assert.equal(await a.used(), 0);
    for (let number = 1; number <= 500; number++) {
      const email = `individual-${number}@example.test`;
      const invited = await a.invite(email, { name: `Student ${number}` });
      assert.equal(invited.status, 201, `Invitation ${number}: ${invited.message}`);
      assert.equal(invited.data.student.email, email);
      assert.equal(await a.used(), number, `Seat count after invitation ${number}`);
    }

    const overflow = "individual-501@example.test";
    const denied = await a.invite(overflow);
    assert.equal(denied.status, 403);
    assert.deepEqual(denied.seatUsage, { used: 500, limit: 500 });
    assert.equal(await User.exists({ email: overflow }), null);
    assert.equal(await StudentInstitution.countDocuments({ institutionId: a.id }), 500);
    assert.equal(await a.used(), 500);
  });

  await t.test("499 existing seats, 500th invite, blocked 501st and independent campuses", async () => {
    const a = await campus(500);
    const b = await campus(1);
    await StudentInstitution.insertMany(Array.from({ length: 499 }, (_, i) => ({
      userId: oid(), institutionId: a.id, status: i % 2 ? "active" : "pending",
    })));
    assert.equal((await a.invite("last@example.test")).status, 201);
    const denied = await a.invite("extra@example.test", { studentLimit: 9999, institutionId: b.id });
    assert.equal(denied.status, 403);
    assert.deepEqual(denied.seatUsage, { used: 500, limit: 500 });
    assert.equal(await User.exists({ email: "extra@example.test" }), null);
    assert.equal((await b.invite("extra@example.test")).status, 201);
    const page = await request(a.officer, "/tpo/students?status=all&limit=100&page=5");
    assert.equal(page.data.students.length, 100);
    assert.deepEqual(page.data.seatUsage, denied.seatUsage);
    assert.equal(await a.used(), 500);
    assert.equal(await b.used(), 1);
  });

  await t.test("pending renewal, consent at capacity, user binding and single-use tokens", async () => {
    const a = await campus(1);
    const first = (await a.invite("student@example.test")).data;
    const { student: { userId }, inviteToken } = (await a.invite(" Student@Example.test ")).data;
    assert.notEqual(inviteToken, first.inviteToken);
    assert.equal((await preview(first.inviteToken)).status, 400);
    assert.equal((await preview(inviteToken)).status, 200);
    for (const token of [undefined, "", 1, [inviteToken], { $ne: null }]) {
      assert.equal((await consent(userId, token, { institutionId: a.id })).status, 400);
      assert.equal((await preview(token)).status, 400);
    }
    assert.equal((await consent(oid(), inviteToken)).status, 404);
    assert.equal((await consent(userId, inviteToken, { institutionId: oid() })).status, 404);
    assert.equal((await a.change(userId, "reactivate")).status, 409);
    assert.equal((await request(a.officer, `/tpo/students/${userId}/activity`)).status, 403);
    const attempts = await Promise.all([consent(userId, inviteToken), consent(userId, inviteToken)]);
    assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 404]);
    assert.equal((await a.invite("student@example.test")).status, 409);
    assert.equal(await a.used(), 1);
    assert.equal((await request(a.officer, `/tpo/students/${userId}/activity`)).status, 200);
  });

  await t.test("expiry, cancellation and rejection cannot grant access after a seat is reused", async () => {
    const a = await campus(1);
    const { student: { userId }, inviteToken } = (await a.invite("expired@example.test")).data;
    await StudentInstitution.updateOne({ userId }, { inviteTokenExpires: new Date(0) });
    assert.equal((await consent(userId, inviteToken)).status, 404);
    assert.equal((await preview(inviteToken)).status, 400);
    const renewed = (await a.invite("expired@example.test")).data;
    assert.equal((await a.change(userId, "deactivate")).status, 200);
    assert.equal((await a.change(userId, "reactivate")).status, 409);
    assert.equal(await a.used(), 0);
    await a.invite("replacement@example.test");
    assert.equal((await consent(userId, renewed.inviteToken)).status, 404);
    assert.equal((await a.invite("expired@example.test")).status, 403);
    await StudentInstitution.updateOne({ userId }, { status: "rejected", inviteToken, inviteTokenExpires: new Date(Date.now() + 60000) });
    assert.equal((await consent(userId, inviteToken)).status, 404);
    assert.equal((await a.change(userId, "reactivate")).status, 409);
    assert.equal(await a.used(), 1);
  });

  await t.test("bulk rows share seats, handle duplicates and leave no rejected accounts or categories", async () => {
    const a = await campus(2);
    const { student, inviteToken } = (await a.invite("active@example.test")).data;
    await consent(student.userId, inviteToken);
    const { results } = await a.bulk([
      null, { email: "bad" }, { email: "active@example.test" },
      { email: "bulk@example.test", branch: "CSE", batch: "2028" },
      { email: "BULK@example.test", branch: "CSE", batch: "2028" },
      { email: "overflow@example.test", branch: "Overflow", batch: "2029" },
    ]);
    assert.equal(results.invited, 1);
    assert.equal(results.alreadyActive, 1);
    assert.deepEqual(results.errors.map((r) => r.row), [1, 2, 5, 6]);
    assert.match(results.errors[2].error, /Duplicate/);
    assert.match(results.errors[3].error, /limit reached/);
    assert.equal(await User.exists({ email: "overflow@example.test" }), null);
    const record = await Institution.findById(a.id);
    assert.equal(record.departments.length, 1);
    assert.equal(record.batches.length, 1);
    assert.equal(await a.used(), 2);
  });

  await t.test("a 501-row file fills exactly 500 seats and reports the overflow row", async () => {
    const a = await campus(500);
    const students = Array.from({ length: 501 }, (_, i) => ({ email: `student-${i}@example.test` }));
    await User.collection.insertMany(students.map(({ email }) => ({ name: "Test", email })));
    const { results } = await a.bulk(students);
    assert.equal(results.invited, 500);
    assert.deepEqual(results.errors.map((r) => r.row), [501]);
    assert.equal(await a.used(), 500);
    const renewal = await a.bulk([students[0], students[500]]);
    assert.equal(renewal.results.invited, 1);
    assert.equal(renewal.results.errors[0].row, 2);
    assert.equal(await a.used(), 500);
  });

  await t.test("a failed enrollment rolls back the account and category and leaves the seat available", async (t) => {
    const a = await campus(1);
    const save = StudentInstitution.prototype.save;
    t.mock.method(StudentInstitution.prototype, "save", async function (options) {
      if (this.rollNumber === "invalid") throw new mongoose.Error.ValidationError(this);
      return save.call(this, options);
    });
    const { results } = await a.bulk([
      { email: "rollback@example.test", rollNumber: "invalid", branch: "Engineering" },
      { email: "next@example.test" },
    ]);
    assert.equal(results.invited, 1);
    assert.equal(results.errors[0].row, 1);
    assert.equal(await User.exists({ email: "rollback@example.test" }), null);
    assert.equal((await Institution.findById(a.id)).departments.length, 0);
    assert.equal(await a.used(), 1);
  });

  await t.test("cancellation racing consent cannot restore a released seat", async () => {
    const a = await campus(1);
    const { student: { userId }, inviteToken } = (await a.invite("race-cancel@example.test")).data;
    const [cancel, confirm] = await Promise.all([
      a.change(userId, "deactivate"), consent(userId, inviteToken),
    ]);
    assert.equal(cancel.status, 200);
    assert.ok([200, 404].includes(confirm.status));
    assert.equal(await a.used(), 0);
    assert.equal((await a.invite("after-cancel@example.test")).status, 201);
    assert.equal((await consent(userId, inviteToken)).status, 404);
    assert.equal(await a.used(), 1);
  });

  await t.test("simultaneous officers, bulk imports and reactivation compete for one seat", async () => {
    const a = await campus(1);
    const { student, inviteToken } = (await a.invite("returning@example.test")).data;
    await consent(student.userId, inviteToken);
    await a.change(student.userId, "deactivate");
    const legacy = oid();
    await User.collection.insertOne({ _id: legacy, email: "legacy@example.test", role: "tpo", institutionId: a.id });
    const results = await Promise.all([
      a.change(student.userId, "reactivate"),
      request(legacy, "/tpo/students/invite", { email: "legacyinvite@example.test" }),
      a.invite("race1@example.test"), a.invite("race2@example.test"),
      a.bulk([{ email: "race3@example.test" }, { email: "race4@example.test" }]),
      a.bulk([{ email: "race5@example.test" }]),
    ]);
    const admissions = results.map((r) => r.results ? r.results.invited : Number(r.success));
    assert.equal(admissions.reduce((sum, n) => sum + n), 1);
    assert.equal(await a.used(), 1);
    if (results[0].success) {
      await a.change(student.userId, "deactivate");
      await a.invite("fill@example.test");
    }
    assert.equal((await a.change(student.userId, "reactivate")).status, 403);
    assert.equal((await a.update(2)).status, 200);
    assert.equal((await a.change(student.userId, "reactivate")).status, 200);
    assert.equal(await a.used(), 2);
  });

  await t.test("admin validation, concurrent downgrade, suspension and campus isolation", async () => {
    const a = await campus(2);
    const b = await campus(10);
    const { student: { userId }, inviteToken } = (await a.invite("downgrade@example.test")).data;
    assert.equal((await b.change(userId, "deactivate")).status, 404);
    assert.equal((await request(a.officer, `/admin/${a.id}`, { studentLimit: 99 }, "PATCH")).status, 404);
    assert.equal((await request(userId, `/admin/${a.id}`, { studentLimit: 99 }, "PATCH")).status, 403);
    assert.equal((await Institution.findById(a.id)).studentLimit, 2);
    assert.equal((await request(userId, "/tpo/students/invite", { email: "foo@example.test" })).status, 403);
    for (const studentLimit of ["5abc", null, 0, -1, 1.5, 500001, [7]]) {
      assert.equal((await a.update(studentLimit, { status: "suspended" })).status, 400);
      assert.equal((await request(admin, "/admin", {
        institutionName: "Test", institutionEmail: "i@example.test", tpoName: "Officer",
        tpoEmail: "o@example.test", tpoPassword: "local-test", studentLimit,
      })).status, 400);
    }
    const race = await Promise.all([a.update(1), a.invite("downgrade2@example.test")]);
    assert.equal(race.filter((r) => r.success).length, 1);
    const used = await a.used();
    assert.equal((await Institution.findById(a.id)).studentLimit, used);
    await a.update(3, { status: "suspended" });
    assert.equal((await a.invite("suspended@example.test")).status, 403);
    assert.equal((await consent(userId, inviteToken)).status, 403);
    await a.update(used, { status: "active" });
    assert.equal((await consent(userId, inviteToken)).status, 200);
  });

  await t.test("invalid legacy limits and existing excess usage block new and student access", async () => {
    const a = await campus(2);
    const { student: { userId }, inviteToken } = (await a.invite("history@example.test")).data;
    await consent(userId, inviteToken);
    const pending = (await a.invite("existing@example.test")).data;
    await Announcement.create({ institutionId: a.id, createdBy: a.officer, title: "Test", content: "Test" });
    const feed = () => request(userId, `/tpo/announcements/for-student/${userId}`);
    assert.equal((await feed()).status, 200);
    for (const studentLimit of [null, "500", 0, -1, 2.5, 1]) {
      await Institution.collection.updateOne({ _id: a.id }, { $set: { studentLimit } });
      assert.equal((await a.invite("new@example.test")).status, 403);
      assert.equal((await consent(pending.student.userId, pending.inviteToken)).status, 403);
      assert.equal((await feed()).status, 404);
    }
    assert.equal((await a.update(1, { status: "suspended" })).status, 400);
    assert.equal((await TPO.findById(a.officer)).status, "active");
    assert.equal((await a.update(2)).status, 200);
    assert.equal((await feed()).status, 200);
    await a.change(userId, "deactivate");
    assert.equal((await feed()).status, 404);
  });
});
