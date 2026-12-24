import assert from "node:assert/strict";
import test from "node:test";
import {Types} from "mongoose";
import {
  checkPortfolioPublishAccess,
  checkTemplateAccess,
  checkUsageLimit,
} from "../middleware/subscription.middleware.js";
import Portfolio from "../models/Portfolio.model.js";
import Template from "../models/Template.model.js";
import User from "../models/User.model.js";
import atsRoutes from "../routes/ats.routes.js";
import portfolioRoutes from "../routes/portfolio.routes.js";
import resumeRoutes from "../routes/resume.routes.js";

const future = new Date(Date.now() + 7 * 864e5);
const account = (tier, extra = {}) => new User({
  _id: new Types.ObjectId(),
  email: `${tier}@example.test`,
  subscription: {tier, status: "active", ...(tier !== "free" && {startDate: new Date(), endDate: future})},
  ...extra,
});
const campusStudent = () => {
  const user = account("free");
  user.$locals.campusPlan = {features: ["portfolio", "all-templates"], limits: {atsScansPerMonth: 20}};
  return user;
};

async function run(middleware, req) {
  let status = 200;
  let body;
  let passed = false;
  const res = {status(code) { status = code; return this; }, json(data) { body = data; return this; }};
  await middleware(req, res, () => { passed = true; });
  return {status, body, passed};
}

const lean = (value) => ({select: () => ({lean: async () => value})});

test("premium templates export only on plans with all templates", async (t) => {
  const templates = {classic: {name: "Classic", isPremium: false}, executive: {name: "Executive", isPremium: true}};
  t.mock.method(Template, "findOne", ({templateId}) => lean(templates[templateId] ?? null));

  const free = account("free");
  assert.equal((await run(checkTemplateAccess, {user: free, body: {template: "classic"}})).passed, true);
  const locked = await run(checkTemplateAccess, {user: free, body: {template: "executive"}});
  assert.equal(locked.status, 403);
  assert.equal(locked.body.code, "TEMPLATE_LOCKED");
  // The saved template is checked when the request names none.
  assert.equal((await run(checkTemplateAccess, {user: free, body: {}, resume: {templateId: "executive"}})).status, 403);

  for (const user of [account("one-time"), account("pro"), campusStudent(), account("free", {role: "admin"})]) {
    assert.equal((await run(checkTemplateAccess, {user, body: {template: "executive"}})).passed, true);
  }
});

test("portfolio publishing: free previews only, one-time gets one live site, pro and campus unlimited", async (t) => {
  let live = 0;
  t.mock.method(Portfolio, "countDocuments", async () => live);
  const params = {id: String(new Types.ObjectId())};

  const free = await run(checkPortfolioPublishAccess, {user: account("free"), params});
  assert.equal(free.status, 403);
  assert.equal(free.body.code, "PORTFOLIO_PUBLISH_LOCKED");

  const oneTime = account("one-time");
  assert.equal((await run(checkPortfolioPublishAccess, {user: oneTime, params})).passed, true);
  live = 1;
  const second = await run(checkPortfolioPublishAccess, {user: oneTime, params});
  assert.equal(second.body.code, "PORTFOLIO_LIMIT_REACHED");

  const expired = account("one-time");
  expired.subscription.endDate = new Date(Date.now() - 1000);
  live = 0;
  assert.equal((await run(checkPortfolioPublishAccess, {user: expired, params})).status, 403);

  live = 5;
  assert.equal((await run(checkPortfolioPublishAccess, {user: account("pro"), params})).passed, true);
  assert.equal((await run(checkPortfolioPublishAccess, {user: campusStudent(), params})).passed, true);
});

test("ATS scans are limited per plan and the campus allowance applies", async () => {
  const gate = checkUsageLimit("atsScansPerMonth");
  const free = account("free");
  assert.equal((await run(gate, {user: free})).passed, true);
  free.usage.atsScansThisMonth = 1;
  assert.equal((await run(gate, {user: free})).status, 403);

  const student = campusStudent();
  student.usage.atsScansThisMonth = 19;
  assert.equal((await run(gate, {user: student})).passed, true);
  student.usage.atsScansThisMonth = 20;
  assert.equal((await run(gate, {user: student})).status, 403);

  const pro = account("pro");
  pro.usage.atsScansThisMonth = 500;
  assert.equal((await run(gate, {user: pro})).passed, true);
});

test("usage is counted atomically", async (t) => {
  const user = account("free");
  const update = t.mock.method(User, "updateOne", async () => ({acknowledged: true}));
  await user.incrementUsage("ats");
  assert.deepEqual(update.mock.calls[0].arguments[1], {$inc: {"usage.atsScans": 1, "usage.atsScansThisMonth": 1}});
  assert.equal(user.usage.atsScansThisMonth, 1);
});

test("the gates are wired into the ATS, download and publish routes", () => {
  const names = (router, path) =>
    router.stack.find((layer) => layer.route?.path === path).route.stack.map((layer) => layer.name);
  const ats = names(atsRoutes, "/analyze-resume");
  assert.ok(ats.indexOf("checkSubscription") < ats.indexOf("checkUsageLimit:atsScansPerMonth"));
  assert.ok(ats.includes("trackUsage:ats"));
  for (const path of ["/track-download", "/export-pdf"]) {
    assert.ok(names(resumeRoutes, path).includes("checkTemplateAccess"), path);
  }
  assert.ok(names(portfolioRoutes, "/:id/publish").includes("checkPortfolioPublishAccess"));
});
