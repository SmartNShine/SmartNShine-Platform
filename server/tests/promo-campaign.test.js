import assert from "node:assert/strict";
import crypto from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import mongoose from "mongoose";

Object.assign(process.env, {
  JWT_SECRET: "promo-campaign-integration-test-jwt-secret-0001",
  SESSION_SECRET: "promo-campaign-integration-test-session-secret-01",
  GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "test-client-secret",
  SERVER_URL: "https://api.test.invalid",
  CLIENT_URL: "https://smartnshine.in",
  EMAIL_USER: "",
  EMAIL_PASSWORD: "",
});

const { connectTestDatabase, mongoUnavailable } = await import("./helpers/mongo.js");
const { installFakeGoogle } = await import("./helpers/fakeGoogle.js");
const { generateToken } = await import("../middleware/auth.middleware.js");
const { checkAIQuota } = await import("../middleware/aiUsageTracker.middleware.js");
const { checkPortfolioPublishAccess, checkSubscription, checkUsageLimit, resetMonthlyUsageIfDue } = await import("../middleware/subscription.middleware.js");
const { authenticateToken } = await import("../middleware/auth.middleware.js");
const { OPENAI_MODEL_IDS } = await import("../config/openaiModels.js");
const { describePromoLimits } = await import("../config/plans.js");
const { default: AdminLog } = await import("../models/AdminLog.model.js");
const { default: AIUsage } = await import("../models/AIUsage.model.js");
const { default: Portfolio } = await import("../models/Portfolio.model.js");
const { default: PromoAuthTransaction } = await import("../models/PromoAuthTransaction.model.js");
const { default: PromoCampaign } = await import("../models/PromoCampaign.model.js");
const { default: PromoEvent } = await import("../models/PromoEvent.model.js");
const { default: PromoInvitation } = await import("../models/PromoInvitation.model.js");
const { default: PromoRedemption } = await import("../models/PromoRedemption.model.js");
const { default: Subscription } = await import("../models/Subscription.model.js");
const { default: User } = await import("../models/User.model.js");
const { default: adminRoutes } = await import("../routes/admin.routes.js");
const { default: authRoutes } = await import("../routes/auth.routes.js");
const { default: offerRoutes } = await import("../routes/promoOffer.routes.js");
const { default: subscriptionRoutes } = await import("../routes/subscription.routes.js");
const { getInterviewAccess } = await import("../services/interview-access.service.js");
const payments = await import("../services/payment.service.js");
const { readEmails, toCsv } = await import("../services/promoAdmin.service.js");
const { redeemSeat, resumePromoPlan } = await import("../services/promoCampaign.service.js");
const { checkEmailCode, OTP, sendEmailCode } = await import("../services/promoOffer.service.js");

const DAY = 24 * 60 * 60 * 1000;
const sha = (value) => crypto.createHash("sha256").update(value).digest("base64url");
const token = () => crypto.randomBytes(32).toString("base64url");

test("an admin's email list keeps only the college's addresses, and exports are safe to open", () => {
  const { emails, skipped } = readEmails(
    '\uFEFFName,Email\n"Asha R",asha@sggs.ac.in\nRavi;RAVI@sggs.ac.in\nasha@sggs.ac.in, x@gmail.com <y@mail.sggs.ac.in>', ["sggs.ac.in"],
  );
  assert.deepEqual(emails, ["asha@sggs.ac.in", "ravi@sggs.ac.in"]);
  assert.deepEqual(skipped, ["x@gmail.com", "y@mail.sggs.ac.in"]);
  assert.equal(toCsv(["Name"], [['=HYPERLINK("x")']]), '"Name"\r\n"\'=HYPERLINK(""x"")"');
});

test("college campaign", { skip: mongoUnavailable }, async (t) => {
  await connectTestDatabase(t);
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const google = installFakeGoogle(t);

  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json(), express.urlencoded({ extended: true }));
  app.use("/api/auth", authRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/offers", offerRoutes);
  app.use("/api/subscription", subscriptionRoutes);
  const gate = (path, ...middleware) => app.post(path, authenticateToken, ...middleware, (_req, res) => res.json({ success: true }));
  gate("/gate/ats", checkSubscription, checkUsageLimit("atsScansPerMonth"));
  gate("/gate/resume", checkSubscription, checkUsageLimit("resumesPerMonth"));
  gate("/gate/portfolio/:id", checkSubscription, checkPortfolioPublishAccess);
  gate("/gate/ai", checkAIQuota);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;

  // Every call comes from its own address, like real visitors, so rate limits don't mix tests up.
  let caller = 0;
  const http = async (path, { method = "POST", body, auth, headers = {}, form } = {}) => {
    caller += 1;
    const response = await fetch(base + path, {
      method,
      redirect: "manual",
      headers: {
        "x-forwarded-for": `10.${(caller >> 16) & 255}.${(caller >> 8) & 255}.${caller & 255}`,
        ...(form || method === "GET" ? {} : { "content-type": "application/json" }),
        ...(auth ? { authorization: `Bearer ${auth}` } : {}),
        ...headers,
      },
      body: method === "GET" ? undefined : form ? new URLSearchParams(form) : JSON.stringify(body ?? {}),
    });
    const text = await response.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* redirects and CSV */ }
    return { status: response.status, data, text, headers: response.headers };
  };

  const admin = await User.create({ email: "admin@smartnshine.test", password: "password-1", name: "Admin", role: "admin" });
  const adminToken = generateToken(admin._id, admin.email);
  const adminCall = (path, options) => http(`/api/admin/campaigns${path}`, { auth: adminToken, ...options });

  let number = 0;
  /** A campaign made and opened through the admin API, with a shared link. */
  const openCampaign = async (overrides = {}) => {
    number += 1;
    const created = await adminCall("", {
      body: {
        name: "SGGS Exclusive Student Offer", institutionName: "SGGS Institute", slug: `sggs-${number}`,
        allowedDomains: "sggs.ac.in", durationDays: 15, maxRedemptions: 100, ...overrides,
      },
    });
    assert.equal(created.status, 201, created.text);
    const id = created.data.campaign._id;
    const { data } = await adminCall(`/${id}/shared-link`);
    assert.equal((await adminCall(`/${id}/status`, { body: { status: "active" } })).status, 200);
    const link = new URL(data.link);
    return { id, slug: created.data.campaign.slug, invite: link.searchParams.get("invite"), link };
  };

  const fragment = (response) => {
    const url = new URL(response.headers.get("location"));
    return { url, ...Object.fromEntries(new URLSearchParams(url.hash.slice(1))) };
  };
  const begin = async ({ slug, invite }) => {
    const verifier = token();
    const response = await http(`/api/offers/${slug}/sign-in`, { form: { invite, challenge: sha(verifier) } });
    return { verifier, response, cookie: response.headers.get("set-cookie")?.split(";")[0] };
  };
  /** The whole trip to Google and back, as the browser makes it. */
  const signIn = async (campaign, account, options) => {
    const { verifier, response, cookie } = await begin(campaign);
    assert.equal(response.status, 303);
    const location = response.headers.get("location");
    if (!location.startsWith("https://accounts.google.com/")) return { ...fragment(response), verifier };
    const query = google.consent(location, account, options);
    const back = await http(`/api/offers/auth/callback?${query}`, { method: "GET", headers: { cookie } });
    assert.equal(back.status, 303);
    return { ...fragment(back), verifier, query, cookie };
  };
  const claim = ({ session, verifier }) => http("/api/offers/claim", { body: { session, verifier } });
  const claimAs = async (campaign, email, options) => claim(await signIn(campaign, { email }, options));
  const seats = async (id) => (await PromoCampaign.findById(id)).redeemedCount;

  await t.test("a verified SGGS account gets the plan, its caps, and no payment record", async () => {
    const campaign = await openCampaign();
    const view = await http(`/api/offers/${campaign.slug}/view`, { body: { invite: campaign.invite } });
    assert.equal(view.data.offer.state, "open");
    assert.equal(view.data.offer.seatsLeft, 100);
    assert.equal(await seats(campaign.id), 0, "opening the link uses no seat");

    const { response } = await begin(campaign);
    const url = new URL(response.headers.get("location"));
    assert.equal(url.searchParams.get("hd"), "sggs.ac.in");
    assert.equal(url.searchParams.get("code_challenge_method"), "S256");
    assert.equal(url.searchParams.get("redirect_uri"), "https://api.test.invalid/api/offers/auth/callback");
    assert.match(response.headers.get("set-cookie"), /HttpOnly; SameSite=Lax/);
    assert.equal(await seats(campaign.id), 0, "starting sign-in uses no seat");

    const session = await signIn(campaign, { email: "Asha@sggs.ac.in", name: "Asha" });
    assert.equal(session.url.origin + session.url.pathname, `https://smartnshine.in/offer/${campaign.slug}`);
    assert.equal(await seats(campaign.id), 0, "signing in uses no seat");
    const { status, data } = await claim(session);
    assert.equal(status, 200);
    assert.equal(data.status, "claimed");
    assert.equal(data.seatNumber, 1);
    assert.equal(data.user.email, "asha@sggs.ac.in");
    assert.equal(data.user.password, undefined);
    assert.equal(data.user.googleId, undefined);

    const user = await User.findOne({ email: "asha@sggs.ac.in" });
    assert.equal(user.subscription.tier, "pro");
    assert.equal(user.subscription.source, "college_promotion");
    assert.ok(Math.abs(user.subscription.endDate - Date.now() - 15 * DAY) < 60_000);
    const subscription = await Subscription.findOne({ userId: user._id });
    assert.equal(subscription.amount, 0);
    assert.equal(subscription.paymentMethod, "manual");
    assert.equal(subscription.autoRenew, false);
    assert.equal(subscription.orderId, undefined);
    assert.equal(subscription.paymentId, undefined);

    const mine = await http("/api/subscription/status", { method: "GET", auth: data.token });
    assert.equal(mine.data.subscription.promotion.state, "active", mine.text);
    assert.equal(mine.data.subscription.promotion.inUse, true);
    assert.equal(mine.data.subscription.promotion.limits.find(({ key }) => key === "interviewsPerMonth").value, 3);
  });

  await t.test("only verified accounts of the college are accepted", async () => {
    const campaign = await openCampaign();
    const cases = [
      [{ email: "student@gmail.com" }, {}, "personal_account"],
      [{ email: "student@coep.ac.in" }, {}, "wrong_domain"],
      [{ email: "student@mail.sggs.ac.in" }, {}, "wrong_domain"],
      [{ email: "student@sggs.ac.in.evil.com" }, {}, "wrong_domain"],
      // A personal Google account can be registered on any address, also a college one.
      [{ email: "student@sggs.ac.in" }, { claims: { hd: undefined } }, "personal_account"],
      [{ email: "student@sggs.ac.in" }, { claims: { hd: "evil.com" } }, "wrong_domain"],
      [{ email: "student@sggs.ac.in" }, { claims: { email_verified: false } }, "email_unverified"],
    ];
    for (const [account, options, expected] of cases) {
      const result = await signIn(campaign, account, options);
      assert.equal(result.error, expected, account.email);
      assert.equal(result.session, undefined);
    }
    assert.equal(await seats(campaign.id), 0);
    assert.equal(await User.countDocuments({ email: "student@sggs.ac.in" }), 0);
  });

  await t.test("invalid Google responses are rejected", async () => {
    const campaign = await openCampaign();
    const account = { email: "invalid@sggs.ac.in" };
    const expired = Math.floor(Date.now() / 1000) - 7200;
    for (const options of [
      { forge: true },
      { claims: { aud: "someone-else.apps.googleusercontent.com" } },
      { claims: { azp: "someone-else.apps.googleusercontent.com" } },
      { claims: { iss: "https://evil.example" } },
      { claims: { nonce: "replayed" } },
      { claims: { iat: expired - 3600, exp: expired } },
      { claims: { sub: undefined } },
    ]) {
      assert.equal((await signIn(campaign, account, options)).error, "auth_failed", JSON.stringify(options));
    }
    const { response, cookie } = await begin(campaign);
    const { state } = Object.fromEntries(new URL(response.headers.get("location")).searchParams);
    const cancelled = await http(`/api/offers/auth/callback?error=access_denied&state=${state}`, { method: "GET", headers: { cookie } });
    assert.equal(fragment(cancelled).error, "auth_cancelled");
    assert.equal(await seats(campaign.id), 0);
  });

  await t.test("a sign-in works once, only in the browser that started it", async () => {
    const campaign = await openCampaign();
    const first = await begin(campaign);
    const other = await begin(campaign);
    const query = google.consent(first.response.headers.get("location"), { email: "csrf@sggs.ac.in" });
    const callback = (cookie) => http(`/api/offers/auth/callback?${query}`, { method: "GET", headers: cookie ? { cookie } : {} });
    assert.equal(fragment(await callback()).error, "session_expired", "no cookie");
    assert.equal(fragment(await callback(other.cookie)).error, "session_expired", "another browser's cookie");

    const { session } = fragment(await callback(first.cookie));
    assert.ok(session);
    assert.equal(fragment(await callback(first.cookie)).error, "session_expired", "replayed callback");
    assert.equal((await claim({ session, verifier: token() })).status, 410, "a stolen session alone is useless");
    assert.equal((await claim({ session: { $ne: null }, verifier: first.verifier })).status, 410, "query operators are refused");
    assert.equal((await claim({ session, verifier: first.verifier })).data.status, "claimed");

    const again = await claim({ session, verifier: first.verifier });
    assert.equal(again.data.status, "claimed", "a lost answer can be fetched again");
    assert.equal(await seats(campaign.id), 1);
  });

  await t.test("normal sign-up with a college email gets no promotion", async () => {
    await openCampaign();
    const response = await http("/api/auth/register", { body: { email: "normal@sggs.ac.in", password: "Password-123", name: "Normal" } });
    assert.ok([200, 201].includes(response.status), response.text);
    const user = await User.findOne({ email: "normal@sggs.ac.in" });
    assert.equal(user.subscription.tier, "free");
    assert.equal(user.promoSubscriptionId, undefined);
    assert.equal(await PromoRedemption.countDocuments({ email: user.email }), 0);
  });

  await t.test("expired, replaced, unknown, paused and ended links are refused before Google", async () => {
    const campaign = await openCampaign();
    const problem = async (invite = campaign.invite) => {
      const view = await http(`/api/offers/${campaign.slug}/view`, { body: { invite } });
      const start = await begin({ slug: campaign.slug, invite });
      const error = fragment(start.response).error;
      assert.equal(view.data.code ?? view.data.offer.state, error);
      return error;
    };
    assert.equal(await problem(token()), "invalid_invitation");
    assert.equal(await problem("short"), "invalid_invitation");

    await PromoInvitation.updateOne({ campaignId: campaign.id }, { expiresAt: new Date(Date.now() - 1000) });
    assert.equal(await problem(), "invitation_expired");

    const { data } = await adminCall(`/${campaign.id}/shared-link`);
    assert.equal(await problem(), "invitation_revoked", "a new shared link replaces the old one");
    const fresh = new URL(data.link).searchParams.get("invite");
    await adminCall(`/${campaign.id}/status`, { body: { status: "paused" } });
    assert.equal(await problem(fresh), "campaign_paused");
    await adminCall(`/${campaign.id}/status`, { body: { status: "expired" } });
    assert.equal(await problem(fresh), "campaign_expired");

    const other = await openCampaign();
    const view = await http(`/api/offers/${campaign.slug}/view`, { body: { invite: other.invite } });
    assert.equal(view.data.code, "invalid_invitation", "a token works only for its own campaign");
  });

  await t.test("a link revoked during sign-in cannot be claimed", async () => {
    const campaign = await openCampaign();
    const session = await signIn(campaign, { email: "late@sggs.ac.in" });
    await adminCall(`/${campaign.id}/shared-link`);
    assert.equal((await claim(session)).data.code, "invitation_revoked");
    assert.equal(await seats(campaign.id), 0);
  });

  await t.test("individual invitations work only for their own email", async () => {
    const campaign = await openCampaign({ invitedEmailsOnly: true });
    const { data } = await adminCall(`/${campaign.id}/invitations`, { body: { emails: "a1@sggs.ac.in\na2@sggs.ac.in\nx@gmail.com" } });
    assert.equal(data.links.length, 2);
    assert.equal(data.skippedCount, 1);
    const own = { slug: campaign.slug, invite: new URL(data.links[0].link).searchParams.get("invite") };
    assert.equal((await claimAs(own, "a2@sggs.ac.in")).data.code, "email_mismatch");
    assert.equal((await claimAs(own, "a1@sggs.ac.in")).data.status, "claimed");
    assert.equal((await claimAs(campaign, "stranger@sggs.ac.in")).data.code, "not_invited");
    assert.equal((await claimAs(campaign, "a2@sggs.ac.in")).data.status, "claimed", "listed emails can use the shared link");

    const repeat = await adminCall(`/${campaign.id}/invitations`, { body: { emails: ["a1@sggs.ac.in", "a3@sggs.ac.in"] } });
    assert.equal(repeat.data.links.length, 1);
    assert.equal(repeat.data.alreadyInvited, 1);
  });

  await t.test("the email code must be right, fresh and used once", async () => {
    const campaign = await openCampaign({ additionalVerification: "email_otp" });
    const session = await signIn(campaign, { email: "otp@sggs.ac.in" });
    assert.equal((await claim(session)).data.status, "code_required");

    let sent;
    const deliver = async (mail) => { sent = mail; };
    const start = Date.now();
    const at = (seconds) => new Date(start + seconds * 1000);
    await sendEmailCode({ ...session, now: at(0), deliver });
    assert.match(sent.code, /^\d{6}$/);
    assert.equal(sent.email, "otp@sggs.ac.in");
    const stored = await PromoAuthTransaction.findOne({ "identity.email": "otp@sggs.ac.in" }).lean();
    assert.ok(!JSON.stringify(stored).includes(sent.code), "the code is stored only as a hash");
    await assert.rejects(sendEmailCode({ ...session, now: at(10), deliver }), { code: "otp_cooldown" });

    const wrong = sent.code === "000000" ? "111111" : "000000";
    const guesses = await Promise.allSettled(Array.from({ length: 12 }, () => checkEmailCode({ ...session, code: wrong, now: at(20) })));
    assert.equal(guesses.filter(({ reason }) => reason?.code === "otp_wrong").length, OTP.attempts, "parallel guesses share one limit");
    await assert.rejects(checkEmailCode({ ...session, code: sent.code, now: at(21) }), { code: "otp_expired" });
    assert.equal((await claim(session)).data.status, "code_required", "failed verification gives nothing");
    assert.equal(await seats(campaign.id), 0);

    await sendEmailCode({ ...session, now: at(70), deliver });
    await assert.rejects(checkEmailCode({ ...session, code: sent.code, now: at(70 + 301) }), { code: "otp_expired" });
    await sendEmailCode({ ...session, now: at(400), deliver });
    assert.deepEqual(await checkEmailCode({ ...session, code: sent.code, now: at(410) }), { verified: true });
    assert.equal((await claim(session)).data.status, "claimed");
  });

  await t.test("one student cannot claim twice", async () => {
    const campaign = await openCampaign();
    assert.equal((await claimAs(campaign, "twice@sggs.ac.in")).data.status, "claimed");
    const again = await claimAs(campaign, "twice@sggs.ac.in");
    assert.equal(again.data.status, "already_claimed");
    assert.ok(again.data.token, "they are still signed in");
    const renamed = await signIn(campaign, { email: "twice.new@sggs.ac.in", sub: "google-twice@sggs.ac.in" });
    assert.equal((await claim(renamed)).data.status, "already_claimed", "a renamed Google account is the same person");
    assert.equal(await seats(campaign.id), 1);

    const sessions = [];
    for (let i = 0; i < 4; i += 1) sessions.push(await signIn(campaign, { email: "tabs@sggs.ac.in" }));
    const results = await Promise.all([...sessions, sessions[0]].map(claim));
    assert.ok(results.every(({ status }) => status === 200), JSON.stringify(results.map(({ data }) => data)));
    assert.equal(await PromoRedemption.countDocuments({ email: "tabs@sggs.ac.in" }), 1);
    assert.equal(await Subscription.countDocuments({ campaignId: campaign.id }), 2);
    assert.equal(await seats(campaign.id), 2);
  });

  await t.test("an existing free account is linked, and an unproven password stops working", async () => {
    const campaign = await openCampaign();
    const existing = await User.create({ email: "existing@sggs.ac.in", password: "attacker-knows-this", name: "Existing" });
    const { data } = await claimAs(campaign, "existing@sggs.ac.in");
    assert.equal(data.status, "claimed");
    assert.equal(data.passwordRemoved, true);
    const user = await User.findOne({ email: "existing@sggs.ac.in" });
    assert.equal(String(user._id), String(existing._id));
    assert.equal(user.googleId, "google-existing@sggs.ac.in");
    assert.equal(user.password, undefined);
    const login = await http("/api/auth/login", { body: { email: "existing@sggs.ac.in", password: "attacker-knows-this" } });
    assert.notEqual(login.status, 200);

    await User.create({ email: "other@sggs.ac.in", name: "Other", googleId: "a-different-google-account", provider: "google" });
    assert.equal((await claimAs(campaign, "other@sggs.ac.in")).data.code, "account_conflict");
    await User.create({ email: "tpo@sggs.ac.in", name: "TPO", password: "password-1", role: "tpo" });
    assert.equal((await claimAs(campaign, "tpo@sggs.ac.in")).data.code, "staff_account");
    await User.create({ email: "off@sggs.ac.in", name: "Off", password: "password-1", status: "disabled" });
    assert.equal((await claimAs(campaign, "off@sggs.ac.in")).data.code, "account_blocked");
    assert.equal(await seats(campaign.id), 1);
  });

  const paidUser = (email, endDate) => User.create({
    email, name: "Paid", googleId: `google-${email}`, provider: "google",
    subscription: { tier: "pro", plan: "monthly", status: "active", startDate: new Date(), endDate, paymentId: "pay_1" },
  });

  await t.test("a paid plan is never replaced", async () => {
    const endDate = new Date(Date.now() + 10 * DAY);
    await paidUser("paid@sggs.ac.in", endDate);
    const keep = await openCampaign();
    assert.equal((await claimAs(keep, "paid@sggs.ac.in")).data.code, "existing_plan");
    assert.equal(await seats(keep.id), 0, "no seat is used");

    const later = await openCampaign({ existingPlanPolicy: "start_after_existing" });
    const { data } = await claimAs(later, "paid@sggs.ac.in");
    assert.equal(data.startsLater, true);
    let user = await User.findOne({ email: "paid@sggs.ac.in" });
    assert.equal(user.subscription.paymentId, "pay_1");
    assert.equal(user.subscription.source, undefined);
    assert.equal(+user.subscription.endDate, +endDate);

    // The paid plan ends: the full promotional period starts then.
    await User.updateOne({ _id: user._id }, { "subscription.endDate": new Date(Date.now() - 1000) });
    const status = await http("/api/subscription/status", { method: "GET", auth: data.token });
    assert.equal(status.data.subscription.promotion.state, "active");
    user = await User.findById(user._id);
    assert.equal(user.subscription.source, "college_promotion");
    assert.ok(Math.abs(user.subscription.endDate - Date.now() - 15 * DAY) < 60_000);
  });

  await t.test("100 seats: simultaneous claims never go over, the 100th works and the 101st is refused", async () => {
    const campaign = await openCampaign();
    const invitation = await PromoInvitation.findOne({ campaignId: campaign.id });
    const redeem = (i) => redeemSeat({
      campaignId: campaign.id, invitationId: invitation._id,
      identity: { sub: `rush-${i}`, email: `rush${i}@sggs.ac.in`, name: `Rush ${i}` },
    });
    const results = await Promise.allSettled(Array.from({ length: 99 }, (_, i) => redeem(i)));
    assert.deepEqual(results.filter(({ status }) => status === "rejected").map(({ reason }) => reason.message), []);
    assert.equal(await seats(campaign.id), 99);

    const late = [];
    for (let i = 0; i < 5; i += 1) late.push(await signIn(campaign, { email: `last${i}@sggs.ac.in` }));
    const last = await Promise.all(late.map(claim));
    const winners = last.filter(({ data }) => data.status === "claimed");
    assert.equal(winners.length, 1, "only one student gets the last seat");
    assert.equal(winners[0].data.seatNumber, 100);
    for (const { status, data } of last.filter((result) => result !== winners[0])) {
      assert.equal(status, 403);
      assert.equal(data.code, "seats_full");
      assert.equal(data.message, "All 100 exclusive free subscriptions have been claimed. You can still continue with SmartNShine by choosing one of our regular plans.");
    }
    assert.equal(await seats(campaign.id), 100);
    assert.equal(await PromoRedemption.countDocuments({ campaignId: campaign.id }), 100);
    assert.deepEqual(
      (await PromoRedemption.distinct("seatNumber", { campaignId: campaign.id })).sort((a, b) => a - b),
      Array.from({ length: 100 }, (_, i) => i + 1),
    );
    assert.equal(await Subscription.countDocuments({ campaignId: campaign.id }), 100);
    assert.equal(await User.countDocuments({ email: /^last/ }), 1, "refused students leave no account behind");

    const view = await http(`/api/offers/${campaign.slug}/view`, { body: { invite: campaign.invite } });
    assert.equal(view.data.offer.state, "seats_full");
    assert.equal(view.data.offer.seatsLeft, 0);
    assert.equal(fragment((await begin(campaign)).response).error, "seats_full");
  });

  await t.test("a failure while activating the plan gives the seat back", async (st) => {
    const campaign = await openCampaign();
    const session = await signIn(campaign, { email: "rollback@sggs.ac.in" });
    const failing = st.mock.method(PromoRedemption, "create", async () => { throw new Error("database went away"); });
    assert.equal((await claim(session)).status, 500);
    failing.mock.restore();
    assert.equal(await seats(campaign.id), 0);
    assert.equal(await User.countDocuments({ email: "rollback@sggs.ac.in" }), 0);
    assert.equal(await Subscription.countDocuments({ campaignId: campaign.id }), 0);
    assert.equal((await claim(session)).data.status, "claimed", "the student can simply try again");
    assert.equal(await seats(campaign.id), 1);
  });

  await t.test("the campaign's caps are enforced on every feature", async () => {
    const campaign = await openCampaign({
      limits: { interviewsPerMonth: 2, atsScansPerMonth: 4, resumesPerMonth: 3, livePortfolios: 1, aiGenerationsPerMonth: 5 },
    });
    const { data } = await claimAs(campaign, "caps@sggs.ac.in");
    const auth = data.token;
    const user = await User.findOne({ email: "caps@sggs.ac.in" });
    const passes = async (path) => (await http(path, { auth })).status;

    assert.equal(await passes("/gate/ats"), 200);
    await User.updateOne({ _id: user._id }, { "usage.atsScansThisMonth": 4, "usage.resumesThisMonth": 3 });
    const blocked = await http("/gate/ats", { auth });
    assert.equal(blocked.status, 403);
    assert.match(blocked.text, /college offer includes 4, and/, "a 15-day plan has totals, not monthly limits");
    assert.equal(await passes("/gate/resume"), 403);

    const [live] = await Portfolio.create([{
      userId: user._id, slug: "caps-one", title: "One", status: "published", templateId: "tech",
    }], { validateBeforeSave: false });
    assert.equal(await passes(`/gate/portfolio/${live._id}`), 200, "the live one can be published again");
    assert.equal(await passes(`/gate/portfolio/${new mongoose.Types.ObjectId()}`), 403);

    const use = (feature, n) => AIUsage.insertMany(Array.from({ length: n }, () => ({
      userId: user._id, aiProvider: "openai", aiModel: OPENAI_MODEL_IDS[0], feature, tokensUsed: 1,
    })));
    await use("ai_interview", 9);
    assert.equal(await passes("/gate/ai"), 200, "interview calls have their own cap");
    await use("resume_enhancement", 5);
    assert.equal(await passes("/gate/ai"), 429);

    const access = await getInterviewAccess(await User.findById(user._id));
    assert.equal(access.monthlyLimit, 2);
    assert.equal(access.remainingInterviews, 2);

    const tooHigh = await adminCall(`/${campaign.id}`, { method: "PATCH", body: { limits: { interviewsPerMonth: 11 } } });
    assert.equal(tooHigh.status, 400, "a cap can't go above the Pro plan itself");
    await adminCall(`/${campaign.id}`, { method: "PATCH", body: { limits: { atsScansPerMonth: 9 } } });
    assert.equal(await passes("/gate/ats"), 403, "claimed plans keep their caps by default");
    await adminCall(`/${campaign.id}`, { method: "PATCH", body: { limits: { atsScansPerMonth: 9 }, applyLimitsToClaimed: true } });
    assert.equal(await passes("/gate/ats"), 200);
  });

  await t.test("a short plan gets its limits once, even when it runs over the 1st", async (st) => {
    const plan = {
      tier: "pro", plan: "monthly", status: "active", source: "college_promotion",
      startDate: new Date("2026-12-20T09:00:00Z"), endDate: new Date("2027-01-04T09:00:00Z"),
      limits: { atsScansPerMonth: 15 },
    };
    const student = new User({
      email: "short@sggs.ac.in", name: "Short", subscription: plan,
      usage: { atsScansThisMonth: 1, lastResetDate: new Date("2026-12-02T09:00:00Z") },
    });
    st.mock.method(student, "save", async () => student);
    assert.equal(await resetMonthlyUsageIfDue(student, new Date("2026-12-20T09:01:00Z")), true, "scans made on the free plan don't count");
    student.usage.atsScansThisMonth = 15;
    student.usage.lastResetDate = new Date("2026-12-20T09:01:00Z");
    assert.equal(await resetMonthlyUsageIfDue(student, new Date("2027-01-02T09:00:00Z")), false);
    assert.equal(student.hasReachedLimit("atsScansPerMonth"), true);

    // AI requests are counted from their own records: from the start of the plan too.
    const startDate = new Date(Date.now() - 10 * DAY);
    const count = st.mock.method(AIUsage, "countDocuments", async () => 5);
    const running = { ...plan, startDate, endDate: new Date(Date.now() + 5 * DAY), limits: { aiGenerationsPerMonth: 5 } };
    const answer = {};
    const res = { status: (code) => { answer.status = code; return res; }, json: (body) => { answer.body = body; } };
    await checkAIQuota({ user: { _id: student._id, subscription: running, $locals: { campusPlan: null } } }, res, () => {});
    assert.equal(answer.status, 429);
    assert.ok(count.mock.calls.some(({ arguments: [filter] }) => +filter.createdAt.$gte === +startDate));
    assert.equal(answer.body.quota.resetsAt, running.endDate.toISOString());

    const shown = (days) => describePromoLimits({}, days).find(({ key }) => key === "interviewsPerMonth").per;
    assert.equal(shown(15), null);
    assert.equal(shown(90), "month");
  });

  await t.test("the plan ends by itself: free limits, nothing deleted, nothing charged", async () => {
    const campaign = await openCampaign();
    const { data } = await claimAs(campaign, "ends@sggs.ac.in");
    const user = await User.findOne({ email: "ends@sggs.ac.in" });
    await Portfolio.create([{ userId: user._id, slug: "ends-one", title: "Mine", status: "draft", templateId: "tech" }], { validateBeforeSave: false });
    await Promise.all([
      User.updateOne({ _id: user._id }, { "subscription.endDate": new Date(Date.now() - 1000) }),
      Subscription.updateOne({ userId: user._id }, { endDate: new Date(Date.now() - 1000) }),
    ]);
    const status = await http("/api/subscription/status", { method: "GET", auth: data.token });
    assert.equal(status.data.subscription.promotion.state, "ended");
    const after = await User.findById(user._id);
    assert.equal(after.subscription.tier, "free");
    assert.equal(after.subscription.source, undefined);
    assert.equal(after.promoSubscriptionId, undefined);
    assert.equal(await Portfolio.countDocuments({ userId: user._id }), 1);
    assert.equal(await Subscription.countDocuments({ userId: user._id }), 1);
  });

  await t.test("a promotion can't be renewed for free, and buying Pro removes the caps", async () => {
    const campaign = await openCampaign();
    const { data } = await claimAs(campaign, "buys@sggs.ac.in");
    const user = await User.findOne({ email: "buys@sggs.ac.in" });
    const renewal = await http("/api/subscription/renew", { auth: data.token, body: { paymentId: "pay_made_up", orderId: "order_made_up" } });
    assert.equal(renewal.status, 404, "nothing can be renewed without buying a plan");
    assert.equal(+(await User.findById(user._id)).subscription.endDate, +user.subscription.endDate);
    await assert.rejects(payments.cancelSubscription(user._id), /college offer/);

    await payments.createSubscription(user._id, "pro", "monthly", "pay_real", "order_real", 199);
    let bought = await User.findById(user._id);
    assert.equal(bought.subscription.tier, "pro");
    assert.equal(bought.subscription.source, undefined);
    const paid = await http("/api/subscription/status", { method: "GET", auth: data.token });
    assert.equal(paid.data.subscription.promotion.inUse, false);
    assert.equal(bought.getUsageLimit("atsScansPerMonth"), Infinity);
    assert.equal((await getInterviewAccess(bought)).monthlyLimit, 10);

    // The paid month runs out first: the rest of the college plan comes back.
    await User.updateOne({ _id: user._id }, { "subscription.endDate": new Date(Date.now() - 1000) });
    await http("/api/subscription/status", { method: "GET", auth: data.token });
    bought = await User.findById(user._id);
    assert.equal(bought.subscription.source, "college_promotion");
    assert.equal(bought.subscription.tier, "pro");
    assert.equal(await resumePromoPlan(bought), false);
  });

  await t.test("campaign admin needs an admin", async () => {
    const campaign = await openCampaign();
    const student = await User.create({ email: "student@x.test", name: "Student", password: "password-1" });
    const auth = generateToken(student._id, student.email);
    for (const [path, method] of [
      ["", "GET"], ["", "POST"], [`/${campaign.id}`, "GET"], [`/${campaign.id}`, "PATCH"], [`/${campaign.id}/status`, "POST"],
      [`/${campaign.id}/shared-link`, "POST"], [`/${campaign.id}/invitations`, "POST"], [`/${campaign.id}/redemptions`, "GET"],
      [`/${campaign.id}/redemptions/export`, "GET"], [`/${campaign.id}/revoke-access`, "POST"],
    ]) {
      assert.equal((await http(`/api/admin/campaigns${path}`, { method, auth })).status, 403, `${method} ${path} as student`);
      assert.equal((await http(`/api/admin/campaigns${path}`, { method })).status, 401, `${method} ${path} signed out`);
    }
  });

  await t.test("an admin can follow and manage a campaign", async () => {
    const campaign = await openCampaign({ maxRedemptions: 5 });
    await claimAs(campaign, "m1@sggs.ac.in");
    const { data: second } = await claimAs(campaign, "m2@sggs.ac.in");
    await signIn(campaign, { email: "nope@gmail.com" });

    const { data: detail } = await adminCall(`/${campaign.id}`, { method: "GET" });
    assert.deepEqual([detail.stats.seats, detail.stats.claimed, detail.stats.left], [5, 2, 3]);
    assert.deepEqual(detail.stats.signIns, { started: 3, succeeded: 2, failed: 1 });
    assert.equal(detail.stats.plans.running, 2);
    assert.deepEqual(detail.stats.refusals, [{ reason: "personal_account", count: 1 }]);

    assert.equal((await adminCall(`/${campaign.id}`, { method: "PATCH", body: { maxRedemptions: 1 } })).status, 400);
    assert.equal((await adminCall(`/${campaign.id}`, { method: "PATCH", body: { slug: "new", name: "Renamed" } })).data.campaign.slug, campaign.slug);
    assert.equal((await adminCall("", { body: { name: "x", institutionName: "x", slug: "gm", allowedDomains: "gmail.com", durationDays: 1, maxRedemptions: 1 } })).status, 400);

    const { data: list } = await adminCall(`/${campaign.id}/redemptions`, { method: "GET" });
    assert.deepEqual(list.rows.map(({ email, seatNumber, state }) => [email, seatNumber, state]), [["m2@sggs.ac.in", 2, "active"], ["m1@sggs.ac.in", 1, "active"]]);
    assert.ok(!JSON.stringify(list).includes("google-"), "Google account ids stay private");
    const csv = await adminCall(`/${campaign.id}/redemptions/export`, { method: "GET" });
    assert.equal(csv.text.split("\r\n").length, 3);

    // Ending the campaign leaves given plans alone.
    await adminCall(`/${campaign.id}/status`, { body: { status: "expired" } });
    assert.equal((await User.findOne({ email: "m2@sggs.ac.in" })).subscription.tier, "pro");

    const before = (await User.findOne({ email: "m1@sggs.ac.in" })).subscription.endDate;
    assert.equal((await adminCall(`/${campaign.id}/redemptions/${list.rows[1]._id}/extend`, { body: { days: 10 } })).status, 200);
    assert.equal((await User.findOne({ email: "m1@sggs.ac.in" })).subscription.endDate - before, 10 * DAY);

    assert.equal((await adminCall(`/${campaign.id}/redemptions/${list.rows[0]._id}/revoke`)).status, 200);
    const status = await http("/api/subscription/status", { method: "GET", auth: second.token });
    assert.equal(status.data.subscription.promotion.state, "ended");
    assert.equal((await User.findOne({ email: "m2@sggs.ac.in" })).subscription.tier, "free");
    assert.equal(await seats(campaign.id), 2, "a removed student's seat stays used");

    assert.equal((await adminCall(`/${campaign.id}/revoke-access`)).status, 400, "needs typed confirmation");
    assert.equal((await adminCall(`/${campaign.id}/revoke-access`, { body: { confirm: campaign.slug } })).data.revoked, 1);
    assert.equal((await User.findOne({ email: "m1@sggs.ac.in" })).subscription.tier, "free");
  });

  await t.test("no tokens, codes or plain emails end up in the logs we keep", async () => {
    const campaign = await openCampaign();
    await claimAs(campaign, "private@sggs.ac.in");
    const kept = JSON.stringify([
      await AdminLog.find().lean(), await PromoEvent.find().lean(), await PromoInvitation.find().select("+tokenHash").lean(),
    ]);
    assert.ok(!kept.includes(campaign.invite));
    assert.ok(!JSON.stringify(await PromoEvent.find().lean()).includes("private@"));
    const indexes = await PromoAuthTransaction.collection.indexes();
    assert.ok(indexes.some(({ expireAfterSeconds }) => expireAfterSeconds === 0), "sign-in records delete themselves");
  });
});
