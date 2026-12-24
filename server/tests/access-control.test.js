import assert from "node:assert/strict";
import {once} from "node:events";
import test from "node:test";
import express from "express";
import {Types} from "mongoose";
import {generateToken} from "../middleware/auth.middleware.js";
import {checkAIQuota} from "../middleware/aiUsageTracker.middleware.js";
import {resetMonthlyUsageIfDue} from "../middleware/subscription.middleware.js";
import AIUsage from "../models/AIUsage.model.js";
import StudentInstitution from "../models/StudentInstitution.model.js";
import {trialPlan} from "../utils/campusSubscription.js";
import CareerApplication from "../models/CareerApplication.model.js";
import User from "../models/User.model.js";
import careerApplicationRoutes from "../routes/careerApplication.routes.js";

const query = (value) => ({select: () => ({lean: async () => value}), then: (r) => r(value)});

async function serve(t, app) {
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
}

function withSecret(t) {
  const original = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "access-control-test";
  t.after(() => {
    if (original === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = original;
  });
}

test("career applications are readable and deletable only by admins", async (t) => {
  withSecret(t);
  const member = new User({_id: new Types.ObjectId(), role: "user", email: "member@example.test"});
  const admin = new User({_id: new Types.ObjectId(), role: "admin", email: "admin@example.test"});
  t.mock.method(User, "findById", (id) => query([member, admin].find((u) => u._id.equals(id))));
  t.mock.method(CareerApplication, "find", () => ({
    sort: () => ({skip: () => ({limit: () => ({lean: async () => []})})}),
    lean: async () => [],
  }));
  t.mock.method(CareerApplication, "countDocuments", async () => 0);
  t.mock.method(CareerApplication, "aggregate", async () => []);
  const deleted = t.mock.method(CareerApplication, "findByIdAndDelete", async () => null);

  const app = express();
  app.use(express.json());
  app.use("/api/career-applications", careerApplicationRoutes);
  const base = await serve(t, app);
  const auth = (user) => ({Authorization: `Bearer ${generateToken(user._id, user.email)}`});

  for (const [method, path] of [["GET", ""], ["GET", `/${new Types.ObjectId()}`], ["DELETE", `/${new Types.ObjectId()}`]]) {
    const res = await fetch(`${base}/api/career-applications${path}`, {method, headers: auth(member)});
    assert.equal(res.status, 403, `${method} ${path} must be admin-only`);
  }
  assert.equal(deleted.mock.callCount(), 0);

  const list = await fetch(`${base}/api/career-applications`, {headers: auth(admin)});
  assert.notEqual(list.status, 403);
});

test("AI quota rates a JWT-only request by the stored plan, not as free", async (t) => {
  const pro = {_id: new Types.ObjectId(), role: "user", subscription: {tier: "pro", status: "active"}};
  const free = {_id: new Types.ObjectId(), role: "user", subscription: {tier: "free", status: "active"}};
  t.mock.method(User, "findById", (id) => query([pro, free].find((u) => u._id.equals(id))));
  t.mock.method(AIUsage, "countDocuments", async () => 50);
  const campusLinks = t.mock.method(StudentInstitution, "find", () => ({
    select() { return this; }, populate() { return this; }, lean: async () => [],
  }));

  const run = async (user) => {
    let status = 200;
    let passed = false;
    const res = {status(code) { status = code; return this; }, json() { return this; }};
    await checkAIQuota({user: {userId: user._id, email: "x@example.test"}}, res, () => { passed = true; });
    return {status, passed};
  };

  assert.deepEqual(await run(pro), {status: 200, passed: true});
  assert.deepEqual(await run(free), {status: 429, passed: false});

  // The same free student is within the 100/month quota while their campus trial runs.
  const today = new Intl.DateTimeFormat("sv-SE", {timeZone: "Asia/Kolkata"}).format(new Date());
  const campus = {_id: new Types.ObjectId(), name: "Trial College", status: "active", campusSubscription: trialPlan(today)};
  campusLinks.mock.mockImplementation(() => ({
    select() { return this; }, populate() { return this; }, lean: async () => [{institutionId: campus}],
  }));
  assert.deepEqual(await run(free), {status: 200, passed: true});
});

test("monthly usage counters reset once a new calendar month starts", async (t) => {
  const user = new User({
    _id: new Types.ObjectId(),
    email: "free@example.test",
    subscription: {tier: "free", status: "active"},
    usage: {resumesThisMonth: 1, resumesDownloadedThisMonth: 1, aiGenerationsThisMonth: 10,
      lastResetDate: new Date("2026-11-30T23:00:00Z")},
  });
  t.mock.method(user, "save", async () => user);

  assert.equal(await resetMonthlyUsageIfDue(user, new Date("2026-11-30T23:30:00Z")), false);
  assert.equal(user.usage.resumesThisMonth, 1);

  assert.equal(await resetMonthlyUsageIfDue(user, new Date("2026-12-01T00:10:00Z")), true);
  assert.equal(user.usage.resumesThisMonth, 0);
  assert.equal(user.usage.resumesDownloadedThisMonth, 0);
  assert.equal(user.usage.aiGenerationsThisMonth, 0);

  const oneTime = new User({
    email: "once@example.test",
    subscription: {tier: "one-time", status: "active"},
    usage: {resumesThisMonth: 1, lastResetDate: new Date("2026-11-20T00:00:00Z")},
  });
  t.mock.method(oneTime, "save", async () => oneTime);
  assert.equal(await resetMonthlyUsageIfDue(oneTime, new Date("2026-12-02T00:00:00Z")), false);
  assert.equal(oneTime.usage.resumesThisMonth, 1);
});
