import CareerProfile from "../models/CareerProfile.model.js";
import assert from "node:assert/strict";
import test from "node:test";
import { analyzeResume } from "../controllers/ats.controller.js";
import { tailorScannedResume } from "../controllers/atsTailoring.controller.js";
import AdminNotification from "../models/AdminNotification.model.js";
import AIUsage from "../models/AIUsage.model.js";
import ATSScan from "../models/ATSScan.model.js";
import Resume from "../models/Resume.model.js";
import UsageLog from "../models/UsageLog.model.js";
import { getOpenAIClient } from "../services/openai.service.js";
import logger from "../utils/logger.js";

const resumeId = "000000000000000000000001";
const userId = "000000000000000000000002";
const jobDescription = "Write Python tools to automate reporting.";
const source = { summary: "Built reporting tools using Python.", skills: ["Python"] };

function response() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function mockProviderFailure(t, error) {
  t.mock.method(CareerProfile, "findOne", () => ({ lean: async () => null }));
  const savedKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "ats-provider-error-fixture";
  t.after(() => {
    if (savedKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = savedKey;
  });
  t.mock.method(UsageLog, "logUsage", async () => {});
  t.mock.method(AIUsage, "create", async () => {});
  t.mock.method(AdminNotification, "create", async () => {});
  t.mock.method(logger, "error", () => {});
  return t.mock.method(getOpenAIClient().chat.completions, "create", async () => { throw error; });
}

test("ATS scans distinguish inactive provider billing from a retryable rate limit", async (t) => {
  const error = Object.assign(new Error("Provider request rejected"), {
    status: 429, code: "billing_not_active", headers: { "retry-after": "30" },
  });
  mockProviderFailure(t, error);
  t.mock.method(Resume, "findOne", () => ({ lean: async () => ({ ...source, _id: resumeId }) }));
  const request = { body: { resumeId, jobDescription }, user: { _id: userId, role: "admin", subscription: {} } };

  const billing = response();
  await analyzeResume(request, billing);
  assert.equal(billing.statusCode, 503);
  assert.equal(billing.body.type, "ATS_PROVIDER_BILLING_INACTIVE");
  assert.match(billing.body.error, /OpenAI API billing is inactive/);
  assert.deepEqual(billing.headers, {});

  error.code = "rate_limit_exceeded";
  const throttled = response();
  await analyzeResume(request, throttled);
  assert.equal(throttled.statusCode, 429);
  assert.equal(throttled.body.type, "ATS_PROVIDER_RATE_LIMIT_EXCEEDED");
  assert.equal(throttled.headers["Retry-After"], "30");
});

test("tailoring reports inactive provider billing and releases the scan for use after recovery", async (t) => {
  mockProviderFailure(t, Object.assign(new Error("Provider request rejected"), {
    status: 429, error: { code: "billing_not_active" },
  }));
  t.mock.method(ATSScan, "findOneAndUpdate", async () => ({}));
  const update = t.mock.method(ATSScan, "updateOne", async () => ({}));
  const res = response();

  await tailorScannedResume({
    atsScan: { _id: "scan", userId, source, jobDescription },
    user: { _id: userId, role: "user" },
  }, res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.type, "ATS_PROVIDER_BILLING_INACTIVE");
  assert.match(res.body.error, /contact support/);
  assert.equal(update.mock.callCount(), 1);
  assert.deepEqual(update.mock.calls[0].arguments[1], { $unset: { attemptId: "", leaseUntil: "" } });
});
