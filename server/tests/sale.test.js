import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import mongoose from "mongoose";
import RazorpayApi from "razorpay/dist/api.js";

Object.assign(process.env, {
  JWT_SECRET: "sale-integration-test-jwt-secret-0000000001",
  RAZORPAY_KEY_ID: "rzp_test_fake",
  RAZORPAY_KEY_SECRET: "fake-key-secret",
});

const { connectTestDatabase, mongoUnavailable } = await import("./helpers/mongo.js");
const { adminSale, publicSale, saleOffers, saleState, validateSale } = await import("../utils/sale.js");

const HOUR = 3600000;
const now = Date.parse("2027-01-01T00:00:00Z");
const at = (hours, from = now) => new Date(from + hours * HOUR).toISOString();
const form = (fields = {}, from = now) => ({
  enabled: true, title: "New Year offer", badgeText: "New Year", ctaText: "Get Pro", theme: "new-year",
  proMonthlyPrice: 149, oneTimePrice: null, startDate: null, endDate: at(24, from), ...fields,
});

test("a sale runs only between its start and its end", () => {
  const { value } = validateSale(form({ startDate: at(2) }), now);
  assert.equal(saleState(value, now), "scheduled");
  assert.deepEqual(saleOffers(value, now), []);
  assert.equal(saleState(value, now + 2 * HOUR), "live");
  assert.deepEqual(saleOffers(value, now + 2 * HOUR), [{ tier: "pro", name: "Pro", price: 149, regularPrice: 199 }]);
  assert.equal(saleState(value, now + 24 * HOUR), "ended");
  assert.equal(publicSale(value, now + 24 * HOUR), null);
  assert.equal(saleState({ ...value, enabled: false }, now + 2 * HOUR), "off");
  assert.equal(saleState({ ...value, endDate: null }, now + 2 * HOUR), "ended");
});

test("sale prices must be whole rupees below the regular price", () => {
  for (const price of [0, -5, 199, 250, 149.5, "149", NaN]) {
    assert.ok(validateSale(form({ proMonthlyPrice: price }), now).errors?.proMonthlyPrice, `${price} must be refused`);
  }
  assert.ok(validateSale(form({ proMonthlyPrice: null }), now).errors.proMonthlyPrice, "a sale needs a discount");
  assert.equal(validateSale(form({ proMonthlyPrice: null, oneTimePrice: 29 }), now).value.oneTimePrice, 29);
});

test("dates and wording are checked", () => {
  assert.ok(validateSale(form({ endDate: at(-1) }), now).errors.endDate);
  assert.ok(validateSale(form({ endDate: "" }), now).errors.endDate);
  assert.ok(validateSale(form({ startDate: at(30) }), now).errors.endDate);
  assert.ok(validateSale(form({ startDate: "soon" }), now).errors.startDate);
  assert.ok(validateSale(form({ title: "  " }), now).errors.title);
  assert.ok(validateSale(form({ theme: "nope" }), now).errors.theme);
  assert.ok(validateSale(undefined, now).errors);
});

test("a stored sale from before, at regular prices, counts as no discount", () => {
  const old = { enabled: true, oneTimePrice: 49, proMonthlyPrice: 199, endDate: at(5) };
  assert.equal(publicSale(old, now), null);
  assert.equal(adminSale(old, now).proMonthlyPrice, null);
});

test("the admin's sale changes what is shown and charged", { skip: mongoUnavailable }, async (t) => {
  await connectTestDatabase(t);
  const { generateToken } = await import("../middleware/auth.middleware.js");
  const { default: AdminLog } = await import("../models/AdminLog.model.js");
  const { default: Resume } = await import("../models/Resume.model.js");
  const { default: User } = await import("../models/User.model.js");
  const { default: adminRoutes } = await import("../routes/admin.routes.js");
  const { default: subscriptionRoutes } = await import("../routes/subscription.routes.js");
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  t.mock.method(RazorpayApi.prototype, "post", async ({ data }) => ({ id: "order_1", ...data }));

  const app = express();
  app.use(express.json());
  app.use("/api/admin", adminRoutes);
  app.use("/api/subscription", subscriptionRoutes);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const [admin, customer] = await Promise.all(["admin", "user"].map((role) =>
    User.create({ email: `${role}@smartnshine.test`, name: role, password: "password-1", role })));
  const resume = await Resume.create({ userId: customer._id, name: "Resume" });
  const call = async (user, method, path, body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method, body: body && JSON.stringify(body),
      headers: { "content-type": "application/json", authorization: `Bearer ${generateToken(user._id, user.email)}` },
    });
    return { status: response.status, data: await response.json() };
  };
  const pricing = async () => (await call(customer, "GET", "/subscription/pricing")).data;
  const charged = async (tier, plan) =>
    (await call(customer, "POST", "/subscription/create-order", { tier, plan, resumeId: resume._id })).data.order.amountPaise;
  const path = "/admin/settings/promotion";
  const live = form({ oneTimePrice: 29 }, Date.now());

  assert.equal((await pricing()).promotion, null);
  assert.equal((await call(customer, "PATCH", path, live)).status, 403);
  const refused = await call(admin, "PATCH", path, { ...live, proMonthlyPrice: 500 });
  assert.equal(refused.status, 400);
  assert.ok(refused.data.errors.proMonthlyPrice);
  assert.equal(await charged("pro", "monthly"), 19900);

  const saved = await call(admin, "PATCH", path, live);
  assert.equal(saved.status, 200);
  assert.equal(saved.data.sale.state, "live");
  const during = await pricing();
  assert.deepEqual([during.pricing.pro.monthly.amount, during.pricing.pro.monthly.originalAmount], [149, 199]);
  assert.deepEqual([during.pricing["one-time"].amount, during.pricing["one-time"].originalAmount], [29, 49]);
  assert.equal(during.promotion.offers.length, 2);
  assert.equal(await charged("pro", "monthly"), 14900);
  assert.equal(await charged("one-time", "one-time"), 2900);
  assert.equal(await charged("pro", "yearly"), 199000);

  // The general settings page can neither change nor reset the sale.
  await call(admin, "PATCH", "/admin/settings", { siteName: "SmartNShine", promotion: { proMonthlyPrice: 1 } });
  assert.equal((await pricing()).pricing.pro.monthly.amount, 149);
  await call(admin, "POST", "/admin/settings/reset");
  assert.equal((await pricing()).pricing.pro.monthly.amount, 149);

  const scheduled = await call(admin, "PATCH", path, { ...live, startDate: at(1, Date.now()) });
  assert.equal(scheduled.data.sale.state, "scheduled");
  assert.equal(await charged("pro", "monthly"), 19900);

  await call(admin, "PATCH", path, live);
  const ended = await call(admin, "POST", `${path}/end`);
  assert.equal(ended.data.sale.state, "off");
  assert.equal(ended.data.sale.proMonthlyPrice, 149, "the form keeps its values");
  assert.equal(await charged("pro", "monthly"), 19900);
  assert.equal(await AdminLog.countDocuments({ action: "settings_updated" }), 4);

  // The sale is saved before the log entry, so a failed entry isn't a failed save.
  t.mock.method(AdminLog, "create", async () => { throw new Error("log unavailable"); });
  const unlogged = await call(admin, "PATCH", path, live);
  assert.deepEqual([unlogged.status, unlogged.data.sale.state], [200, "live"]);
});
