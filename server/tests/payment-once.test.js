import assert from "node:assert/strict";
import crypto from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import mongoose from "mongoose";
import nodemailer from "nodemailer";
import RazorpayApi from "razorpay/dist/api.js";

Object.assign(process.env, {
  JWT_SECRET: "payment-once-integration-test-jwt-secret-00001",
  SESSION_SECRET: "payment-once-integration-test-session-secret-01",
  RAZORPAY_KEY_ID: "rzp_test_fake",
  RAZORPAY_KEY_SECRET: "fake-key-secret",
  RAZORPAY_WEBHOOK_SECRET: "fake-webhook-secret",
  EMAIL_USER: "",
  EMAIL_PASSWORD: "",
});

const { connectTestDatabase, mongoUnavailable } = await import("./helpers/mongo.js");
const { generateToken } = await import("../middleware/auth.middleware.js");
const { default: AdminNotification } = await import("../models/AdminNotification.model.js");
const { default: Resume } = await import("../models/Resume.model.js");
const { default: Settings } = await import("../models/Settings.model.js");
const { default: Subscription } = await import("../models/Subscription.model.js");
const { default: User } = await import("../models/User.model.js");
const { default: adminRoutes } = await import("../routes/admin.routes.js");
const { default: subscriptionRoutes } = await import("../routes/subscription.routes.js");
const { handleWebhook } = await import("../controllers/subscription.controller.js");
const { getDynamicPricing } = await import("../services/payment.service.js");
const { migrate } = await import("../scripts/migratePaymentIndex.js");

const hmac = (secret, text) => crypto.createHmac("sha256", secret).update(text).digest("hex");

/** Stands in for Razorpay's servers. Like the real ones, it ignores anything after `?` or `#` in an id. */
function installFakeRazorpay(t) {
  const orders = new Map();
  const payments = new Map();
  const state = { down: false };
  t.mock.method(RazorpayApi.prototype, "post", async ({ url, data }) => {
    assert.equal(url, "/orders");
    const order = { id: `order_${orders.size + 1}`, ...data };
    orders.set(order.id, order);
    return order;
  });
  t.mock.method(RazorpayApi.prototype, "get", async ({ url }) => {
    if (state.down) throw new TypeError("Cannot read properties of undefined (reading 'status')"); // What the library throws.
    const [, kind, id] = new URL(url, "https://razorpay.test").pathname.split("/");
    const found = (kind === "orders" ? orders : payments).get(id);
    if (!found) throw { statusCode: 400, error: { description: "The id provided does not exist" } };
    return found;
  });
  return {
    state,
    pay(orderId, { status = "captured", secondsAgo = 0 } = {}) {
      const payment = {
        id: `pay_${payments.size + 1}`, order_id: orderId, status, amount: orders.get(orderId).amount, method: "card",
        created_at: Math.floor(Date.now() / 1000) - secondsAgo,
      };
      payments.set(payment.id, payment);
      return payment;
    },
    /** An order made elsewhere on the same Razorpay account, for something that isn't a plan. */
    otherOrder() {
      const order = { id: `order_${orders.size + 1}`, amount: 5000, currency: "INR", notes: [] };
      orders.set(order.id, order);
      return order.id;
    },
  };
}

test("each Razorpay payment works once", { skip: mongoUnavailable }, async (t) => {
  await connectTestDatabase(t);
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const razorpay = installFakeRazorpay(t);
  const receipts = [];
  t.mock.method(nodemailer, "createTransport", () => ({ sendMail: async ({ to }) => { receipts.push(to); return {}; } }));

  const app = express();
  app.set("trust proxy", 1);
  app.post("/api/subscription/webhook", express.raw({ type: "application/json" }), handleWebhook);
  app.use(express.json());
  app.use("/api/admin", adminRoutes);
  app.use("/api/subscription", subscriptionRoutes);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const post = async (path, body, { auth, headers = {} } = {}) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(auth ? { authorization: `Bearer ${auth}` } : {}), ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
    const text = await response.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* Express's own 404 page */ }
    return { status: response.status, data };
  };

  let number = 0;
  const newUser = async (fields = {}) => {
    number += 1;
    const user = await User.create({ email: `user${number}@smartnshine.test`, name: "User", password: "password-1", ...fields });
    return { id: user._id, auth: generateToken(user._id, user.email) };
  };
  const order = async ({ auth }, plan = "monthly") => {
    const { status, data } = await post("/subscription/create-order", { tier: "pro", plan }, { auth });
    assert.equal(status, 200);
    return data.order.orderId;
  };
  const signed = (payment, plan = "monthly") => ({
    orderId: payment.order_id, paymentId: payment.id, tier: "pro", plan,
    signature: hmac("fake-key-secret", `${payment.order_id}|${payment.id}`),
  });
  const verify = ({ auth }, body) => post("/subscription/verify-payment", body, { auth });
  /** Razorpay's own message to the server. */
  const webhook = (event, payment, secret = "fake-webhook-secret") => {
    const body = JSON.stringify({ event, payload: { payment: { entity: payment } } });
    return post("/subscription/webhook", body, { headers: { "x-razorpay-signature": hmac(secret, body) } });
  };
  const receiptsFor = async ({ id }) => {
    const { email } = await User.findById(id);
    return receipts.filter((to) => to === email).length;
  };
  /** What the admins were told about a payment that started no plan. */
  const reported = ({ id }) => AdminNotification.findOne({ "metadata.paymentId": id }).lean();
  /** A user who bought Pro through the normal flow and has used some of it. */
  const buyer = async () => {
    const user = await newUser();
    const payment = razorpay.pay(await order(user));
    const bought = await verify(user, signed(payment));
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    await User.updateOne({ _id: user.id }, { "usage.atsScansThisMonth": 7 });
    return { ...user, payment };
  };
  /** Everything a replay or a fake renewal could change. */
  const access = async ({ id }) => {
    const user = await User.findById(id).lean();
    return {
      plan: user.subscription,
      scans: user.usage.atsScansThisMonth,
      rows: await Subscription.find({ userId: id }).select("status endDate paymentId orderId").sort({ _id: 1 }).lean(),
    };
  };

  await t.test("a normal purchase works, and so does buying again with a new payment", async () => {
    const user = await buyer();
    const first = await access(user);
    assert.equal(first.plan.tier, "pro");
    assert.equal(first.plan.status, "active");
    assert.equal(first.plan.paymentId, user.payment.id);
    assert.ok(first.plan.endDate > new Date(Date.now() + 27 * 24 * 60 * 60 * 1000));
    assert.equal(first.rows.length, 1);

    const second = razorpay.pay(await order(user, "yearly"));
    assert.equal((await verify(user, signed(second, "yearly"))).status, 200);
    const after = await access(user);
    assert.equal(after.plan.plan, "yearly");
    assert.equal(after.scans, 0, "a new purchase resets usage");
    assert.equal(after.rows.length, 2);
  });

  const DAY = 24 * 60 * 60 * 1000;
  const get = async (path, { auth }) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, { headers: { authorization: `Bearer ${auth}` } });
    return response.json();
  };
  const monthAfter = (date) => { const end = new Date(date); end.setMonth(end.getMonth() + 1); return end.getTime(); };
  const buyPro = async (user) => assert.equal((await verify(user, signed(razorpay.pay(await order(user))))).status, 200);

  await t.test("buying Pro again early keeps the days left, also after cancelling", async () => {
    const user = await buyer();
    const first = (await access(user)).plan.endDate;
    assert.equal((await get("/subscription/status", user)).subscription.canAddTime, true);
    await buyPro(user);
    const second = (await access(user)).plan.endDate;
    assert.equal(second.getTime(), monthAfter(first));

    assert.equal((await post("/subscription/cancel", { reason: "test" }, user)).status, 200);
    const cancelled = await access(user);
    assert.equal(cancelled.plan.status, "cancelled");
    assert.equal(cancelled.plan.tier, "pro");
    assert.deepEqual(cancelled.rows.map(({ status }) => status), ["cancelled", "cancelled"]);
    assert.equal(new Date((await get("/subscription/status", user)).subscription.endDate).getTime(), second.getTime());
    assert.equal((await User.findById(user.id)).hasActiveSubscription(), true);

    // An older purchase still marked active must not show in place of the cancelled plan.
    await Subscription.collection.insertOne({ userId: user.id, tier: "one-time", plan: "one-time", status: "active", endDate: new Date(Date.now() + DAY), createdAt: new Date(0) });
    assert.equal((await get("/subscription/status", user)).subscription.tier, "pro");

    await buyPro(user);
    const third = (await access(user)).plan;
    assert.equal(third.status, "active");
    assert.equal(third.endDate.getTime(), monthAfter(second));
  });

  await t.test("an ended plan and a free college offer add no days to a purchase", async () => {
    for (const fields of [{ endDate: new Date(Date.now() - DAY) }, { endDate: new Date(Date.now() + 10 * DAY), source: "college_promotion" }]) {
      const user = await newUser({ subscription: { tier: "pro", plan: "monthly", status: "active", startDate: new Date(Date.now() - 40 * DAY), ...fields } });
      await buyPro(user);
      assert.ok(Math.abs((await access(user)).plan.endDate - monthAfter(new Date())) < 60000);
    }
  });

  await t.test("the one-time pass can't replace a running Pro plan", async () => {
    const user = await buyer();
    const resumeId = new mongoose.Types.ObjectId();
    await Resume.collection.insertOne({ _id: resumeId, userId: user.id, resumeTitle: "Mine" });
    const pass = () => post("/subscription/create-order", { tier: "one-time", plan: "one-time", resumeId: String(resumeId) }, user);
    const refused = await pass();
    assert.equal(refused.status, 400);
    assert.match(refused.data.message, /already includes/);

    // A pass ordered before Pro and paid after it leaves Pro alone and is reported for a refund.
    const late = await newUser();
    const lateResume = new mongoose.Types.ObjectId();
    await Resume.collection.insertOne({ _id: lateResume, userId: late.id, resumeTitle: "Mine" });
    const ordered = await post("/subscription/create-order", { tier: "one-time", plan: "one-time", resumeId: String(lateResume) }, late);
    assert.equal(ordered.status, 200);
    await buyPro(late);
    const before = await access(late);
    const paid = razorpay.pay(ordered.data.order.orderId);
    assert.notEqual((await verify(late, { ...signed(paid, "one-time"), tier: "one-time", resumeId: String(lateResume) })).status, 200);
    assert.equal((await webhook("payment.captured", paid)).status, 200);
    assert.deepEqual(await access(late), before);
    assert.match((await reported(paid)).message, /already includes the One-Time Pass\. Refund it/);
    await User.updateOne({ _id: user.id }, { "subscription.endDate": new Date(Date.now() - 1000) });
    assert.equal((await pass()).status, 200);
  });

  await t.test("a one-time purchase unlocks its resume, once", async () => {
    const user = await newUser();
    const resumeId = new mongoose.Types.ObjectId();
    await Resume.collection.insertOne({ _id: resumeId, userId: user.id, resumeTitle: "Mine" });
    const choice = { tier: "one-time", plan: "one-time", resumeId: String(resumeId) };
    const created = await post("/subscription/create-order", choice, { auth: user.auth });
    const body = { ...signed(razorpay.pay(created.data.order.orderId)), ...choice };
    const bought = await verify(user, body);
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    const [subscription] = await Subscription.find({ userId: user.id });
    assert.equal(String(subscription.unlockedResumeId), String(resumeId));
    const resume = await Resume.findById(resumeId).lean();
    assert.equal(String(resume.subscriptionInfo.subscriptionId), String(subscription._id));
    const before = await access(user);
    assert.equal((await verify(user, body)).status, 200);
    assert.deepEqual(await access(user), before);
  });

  await t.test("a fake renewal is refused", async () => {
    const user = await buyer();
    const before = await access(user);
    const renewal = await post("/subscription/renew", { paymentId: "pay_made_up", orderId: "order_made_up" }, { auth: user.auth });
    assert.equal(renewal.status, 404);
    assert.equal((await verify(user, { ...signed(user.payment), paymentId: "pay_made_up", signature: undefined })).status, 400);
    assert.deepEqual(await access(user), before);
  });

  await t.test("an uncaptured payment, another plan's payment and another user's payment are refused", async () => {
    const user = await newUser();
    assert.equal((await verify(user, signed(razorpay.pay(await order(user), { status: "authorized" })))).status, 400);
    assert.equal((await verify(user, signed(razorpay.pay(await order(user)), "yearly"))).status, 400);
    const { payment } = await buyer();
    assert.equal((await verify(user, signed(payment))).status, 400);
    assert.equal((await access(user)).rows.length, 0);
  });

  await t.test("a replayed payment changes nothing", async () => {
    const user = await buyer();
    const before = await access(user);
    // The browser may simply be asking again, so it is told about the plan it already has.
    const replay = await verify(user, signed(user.payment));
    assert.equal(replay.status, 200);
    assert.equal(+new Date(replay.data.subscription.endDate), +before.plan.endDate);
    assert.deepEqual(await access(user), before);

    // Razorpay finds the same payment under these ids; the database would see new ones.
    for (const suffix of ["?again=1", "#again", "/"]) {
      const disguised = await verify(user, { ...signed(user.payment), paymentId: user.payment.id + suffix, signature: "UPI_PAYMENT" });
      assert.equal(disguised.status, 400, suffix);
    }
    assert.deepEqual(await access(user), before);
  });

  await t.test("a payment stays used after its plan ended", async () => {
    const user = await buyer();
    const past = new Date(Date.now() - 1000);
    await Subscription.updateOne({ userId: user.id }, { endDate: past });
    await User.updateOne({ _id: user.id }, { "subscription.endDate": past });
    const replay = await verify(user, signed(user.payment));
    assert.equal(replay.status, 409);
    assert.equal(replay.data.code, "PAYMENT_ALREADY_USED");
    assert.equal((await webhook("payment.captured", user.payment)).status, 200);
    assert.equal((await access(user)).plan.tier, "free");
  });

  await t.test("the same payment sent many times at once activates one plan", async () => {
    const user = await newUser();
    const payment = razorpay.pay(await order(user));
    const replies = await Promise.all(Array.from({ length: 8 }, (_, i) =>
      i % 2 ? webhook("payment.captured", payment) : verify(user, signed(payment))));
    assert.deepEqual(replies.map(({ status }) => status), Array(8).fill(200));
    assert.equal((await access(user)).rows.length, 1);
    assert.equal(await receiptsFor(user), 1, "one receipt is sent");
  });

  await t.test("a payment isn't used up when the plan can't be saved", async () => {
    const user = await newUser();
    const body = signed(razorpay.pay(await order(user)));
    const save = t.mock.method(User.prototype, "save", async () => { throw new Error("database went away"); });
    const failed = await verify(user, body);
    save.mock.restore();
    assert.equal(failed.status, 500);
    assert.equal((await access(user)).rows.length, 0);
    assert.equal((await verify(user, body)).status, 200, "trying again works");
  });

  await t.test("the browser closed after paying: the webhook starts the plan, once", async () => {
    const user = await newUser();
    const payment = razorpay.pay(await order(user, "yearly"));
    assert.equal((await webhook("payment.captured", payment, "wrong")).status, 400);
    assert.equal((await access(user)).rows.length, 0);

    assert.equal((await webhook("payment.captured", payment)).status, 200);
    await User.updateOne({ _id: user.id }, { "usage.atsScansThisMonth": 7 });
    const started = await access(user);
    assert.equal(started.plan.tier, "pro");
    assert.equal(started.plan.plan, "yearly");
    assert.equal(started.plan.paymentId, payment.id);
    assert.equal(await receiptsFor(user), 1);

    assert.equal((await webhook("payment.captured", payment)).status, 200);
    const late = await verify(user, signed(payment, "yearly"));
    assert.equal(late.status, 200, "a browser that comes second sees the plan, not an error");
    assert.equal(late.data.user.subscription.paymentId, payment.id);
    assert.deepEqual(await access(user), started);
  });

  await t.test("the webhook also unlocks the resume of a one-time purchase", async () => {
    const user = await newUser();
    const resumeId = new mongoose.Types.ObjectId();
    await Resume.collection.insertOne({ _id: resumeId, userId: user.id, resumeTitle: "Mine" });
    const { data } = await post("/subscription/create-order", { tier: "one-time", plan: "one-time", resumeId: String(resumeId) }, { auth: user.auth });
    const payment = razorpay.pay(data.order.orderId);
    assert.equal((await webhook("payment.captured", payment)).status, 200);
    const [subscription] = await Subscription.find({ userId: user.id });
    assert.equal(subscription.tier, "one-time");
    assert.equal(String(subscription.unlockedResumeId), String(resumeId));

    // They used the plan and deleted the resume. A repeated message is no reason for an alert.
    await Resume.deleteOne({ _id: resumeId });
    assert.equal((await webhook("payment.captured", payment)).status, 200);
    assert.equal(await AdminNotification.countDocuments({ "metadata.paymentId": payment.id }), 0);
  });

  await t.test("a price change between ordering and paying doesn't cost the customer their plan", async () => {
    const [inBrowser, closed] = [await newUser(), await newUser()];
    const payments = [razorpay.pay(await order(inBrowser)), razorpay.pay(await order(closed))];
    const settings = await Settings.getSettings();
    const { promotion } = settings.toObject();
    await Settings.updateOne({ _id: settings._id }, {
      "promotion.enabled": true, "promotion.proMonthlyPrice": 149, "promotion.endDate": new Date(Date.now() + 3600000),
    });
    assert.equal((await getDynamicPricing()).pricing.pro.monthly.amount, 149);
    assert.equal((await verify(inBrowser, signed(payments[0]))).status, 200);
    assert.equal((await webhook("payment.captured", payments[1])).status, 200);
    await Settings.updateOne({ _id: settings._id }, { promotion });
    for (const user of [inBrowser, closed]) {
      const [{ amount }] = await Subscription.find({ userId: user.id });
      assert.equal(amount, payments[0].amount / 100, "what they really paid is recorded");
    }
  });

  await t.test("the webhook starts nothing for payments that aren't a finished plan purchase", async () => {
    const user = await newUser();
    const count = await Subscription.countDocuments();
    const refunded = { ...razorpay.pay(await order(user), { status: "refunded" }), status: "captured" };
    for (const payment of [refunded, razorpay.pay(razorpay.otherOrder()), { id: "pay_link", status: "captured", amount: 100 }]) {
      assert.equal((await webhook("payment.captured", payment)).status, 200);
    }
    assert.equal(await Subscription.countDocuments(), count);
  });

  await t.test("when Razorpay or the database is down, the webhook asks to be sent again", async () => {
    const user = await newUser();
    const payment = razorpay.pay(await order(user));
    razorpay.state.down = true;
    assert.equal((await webhook("payment.captured", payment)).status, 400);
    const browser = await verify(user, signed(payment));
    assert.equal(browser.status, 500);
    assert.doesNotMatch(browser.data.message, /undefined/);
    razorpay.state.down = false;
    const save = t.mock.method(User.prototype, "save", async () => { throw new Error("database went away"); });
    assert.equal((await webhook("payment.captured", payment)).status, 400);
    save.mock.restore();
    assert.equal((await access(user)).rows.length, 0);
    assert.equal((await webhook("payment.captured", payment)).status, 200);
    assert.equal((await access(user)).plan.paymentId, payment.id);
  });

  await t.test("a paid order that can't become a plan is reported to the admins instead of retried", async () => {
    const gone = await newUser();
    const orphan = razorpay.pay(await order(gone));
    await User.deleteOne({ _id: gone.id });
    assert.equal((await webhook("payment.captured", orphan)).status, 200);
    assert.match((await reported(orphan)).message, /User not found/);

    // Paid twice: the late message about the first payment must not replace the newer plan.
    const user = await newUser();
    const first = razorpay.pay(await order(user), { secondsAgo: 600 });
    assert.equal((await verify(user, signed(razorpay.pay(await order(user, "yearly")), "yearly"))).status, 200);
    const before = await access(user);
    assert.equal((await webhook("payment.captured", first)).status, 200);
    assert.deepEqual(await access(user), before);
    assert.match((await reported(first)).message, /newer plan/);
  });

  await t.test("a late failure notice never ends a paid plan", async () => {
    const user = await buyer();
    const before = await access(user);
    // Razorpay sends events out of order, and a payment can fail before it goes through.
    for (const id of ["pay_first_try", user.payment.id]) {
      assert.equal((await webhook("payment.failed", { ...user.payment, id, status: "failed" })).status, 200);
    }
    assert.deepEqual(await access(user), before);
  });

  await t.test("a payment whose id the old /renew endpoint overwrote can't be used again", async () => {
    for (const paymentMethod of ["razorpay", "manual"]) {
      const user = await newUser();
      const original = razorpay.pay(await order(user), { secondsAgo: 7200 });
      const renewal = razorpay.pay(await order(user), { secondsAgo: 3700 });
      const { insertedId } = await Subscription.collection.insertOne({
        userId: user.id, tier: "pro", plan: "monthly", status: "active", amount: 199, paymentMethod, receiptId: crypto.randomUUID(),
        paymentId: "pay_made_up", endDate: new Date(Date.now() + 1e9), createdAt: new Date(Date.now() - 7190_000),
        lastBillingDate: new Date(Date.now() - 3600_000),
      });
      const before = await access(user);
      for (const payment of [original, renewal]) {
        assert.equal((await verify(user, signed(payment))).status, 409, paymentMethod);
        assert.equal((await webhook("payment.captured", payment)).status, 200);
      }
      assert.deepEqual(await access(user), before);

      assert.equal((await verify(user, signed(razorpay.pay(await order(user))))).status, 200, "a new payment works");
      await Subscription.collection.deleteOne({ _id: insertedId });
    }
  });

  await t.test("admin grants keep working", async () => {
    const admin = await newUser({ role: "admin" });
    const user = await newUser();
    for (let i = 0; i < 2; i += 1) {
      const grant = await post(`/admin/users/${user.id}/subscription/activate`, { tier: "pro", plan: "monthly" }, { auth: admin.auth });
      assert.equal(grant.status, 200, JSON.stringify(grant.data));
    }
    const { plan, rows } = await access(user);
    assert.equal(plan.tier, "pro");
    assert.equal(rows.length, 2);
    assert.ok(rows.every(({ paymentId, orderId }) => paymentId && paymentId === orderId));
  });

  const row = (paymentId, fields = {}) => ({
    userId: new mongoose.Types.ObjectId(), tier: "pro", plan: "monthly", status: "active", amount: 199,
    paymentMethod: "razorpay", receiptId: crypto.randomUUID(), createdAt: new Date(), ...(paymentId ? { paymentId } : {}), ...fields,
  });

  await t.test("the database itself refuses a second plan for one payment", async () => {
    await Subscription.create(row("pay_unique"));
    await assert.rejects(Subscription.create(row("pay_unique")), { code: 11000 });
    await Subscription.create([row("pay_unique", { paymentMethod: "manual" }), row("RCP-1", { paymentMethod: "manual" })]);
    await Subscription.create([row(), row()]); // Rows without a payment id are not compared.
  });

  await t.test("the index migration reports duplicates, refuses to run over them, then adds the index", async () => {
    const lines = [];
    const run = (apply = false) => { lines.length = 0; return migrate({ apply, log: (line) => lines.push(line) }); };
    const unique = async () => (await Subscription.collection.indexes()).filter(({ key, unique: only }) => key.paymentId && only);

    // A database from before this change: the old plain index and a replayed payment.
    await Subscription.collection.dropIndex((await unique())[0].name);
    await Subscription.collection.createIndex({ paymentId: 1 });
    const user = await buyer();
    await Promise.all(Array.from({ length: 4 }, () => verify(user, signed(user.payment))));
    assert.equal((await access(user)).rows.length, 1, "replays start nothing even without the index");
    const { insertedIds } = await Subscription.collection.insertMany([
      row("pay_twice"), row("pay_twice"), row("pay_renewed", { lastBillingDate: new Date() }),
    ]);

    await run();
    assert.match(lines.join("\n"), /pay_twice/);
    assert.match(lines.join("\n"), new RegExp(insertedIds[1]));
    assert.match(lines.join("\n"), /pay_renewed/);
    await assert.rejects(run(true), /1 payment/);
    assert.equal((await unique()).length, 0);
    assert.equal(await Subscription.countDocuments({ paymentId: "pay_twice" }), 2, "nothing is deleted");

    await Subscription.collection.updateOne({ _id: insertedIds[1] }, { $unset: { paymentId: "" } });
    await run();
    assert.equal((await unique()).length, 0, "a preview changes nothing");
    await run(true);
    await run(true);
    assert.equal((await unique()).length, 1);
    await assert.rejects(Subscription.create(row("pay_twice")), { code: 11000 });
  });
});
