import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import crypto from "node:crypto";
import {once} from "node:events";
import {test} from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

Object.assign(process.env, {
  NODE_ENV: "production",
  JWT_SECRET: "oauth-login-integration-test-jwt-secret-000001",
  GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "test-google-secret",
  GITHUB_CLIENT_ID: "test-github-client",
  GITHUB_CLIENT_SECRET: "test-github-secret",
  SERVER_URL: "https://api.test.invalid",
  CLIENT_URL: "https://smartnshine.in",
  OAUTH_PREVIEW_ORIGINS: "https://our-preview.vercel.app",
  // Nothing listens here, so no test can send an email.
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: "1",
});

const {connectTestDatabase, mongoUnavailable} = await import("./helpers/mongo.js");
const {default: passport} = await import("../config/passport.config.js");
const {default: OAuthSignIn} = await import("../models/OAuthSignIn.model.js");
const {default: User} = await import("../models/User.model.js");
const {default: authRoutes} = await import("../routes/auth.routes.js");
const {getClientUrl, resolveClientOrigin} = await import("../utils/oauthRedirect.js");

const SITE = "https://smartnshine.in";
const PREVIEW = "https://our-preview.vercel.app";

/** Change environment settings for one test only. */
const withEnv = (t, values) => {
  const before = Object.fromEntries(
    Object.keys(values).map((name) => [name, process.env[name]])
  );
  Object.assign(process.env, values);
  t.after(() => {
    for (const [name, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
};

test("logins return only to the production site and listed previews", (t) => {
  withEnv(t, {
    OAUTH_PREVIEW_ORIGINS: `${PREVIEW}/, https://*.vercel.app, not-a-url`,
  });
  const cases = [
    [undefined, SITE],
    [SITE, SITE],
    [`${SITE}/login`, SITE],
    ["https://www.smartnshine.in/login", SITE],
    ["https://smartnshine.app", SITE],
    ["https://www.smartnshine.app/login", SITE],
    [PREVIEW, PREVIEW],

    ["https://attacker.vercel.app", null],
    ["https://our-preview.vercel.app.attacker.example", null],
    ["http://our-preview.vercel.app", null],
    ["https://our-preview.vercel.app:8443", null],
    ["https://interview.smartnshine.in", null],
    ["https://smartnshine.in.attacker.example", null],
    ["https://smartnshine.in@attacker.example", null],
    ["http://localhost:5173", null],
    ["http://127.0.0.1:5173", null],
    ["javascript://www.smartnshine.in", null],
    ["%malformed", null],
    [[SITE, "https://attacker.vercel.app"], null],
  ];
  for (const [origin, expected] of cases) {
    assert.equal(resolveClientOrigin(origin), expected, String(origin));
  }
});

test("localhost is allowed outside production", (t) => {
  withEnv(t, {NODE_ENV: "development"});
  assert.equal(resolveClientOrigin("http://localhost:5173/login"), "http://localhost:5173");
  assert.equal(resolveClientOrigin("http://127.0.0.1:5173"), "http://127.0.0.1:5173");
  assert.equal(resolveClientOrigin("http://localhost.attacker.example"), null);
  assert.equal(resolveClientOrigin("https://attacker.vercel.app"), null);
});

test("the configured website moves to the new domain and survives a bad setting", (t) => {
  withEnv(t, {CLIENT_URL: "https://www.smartnshine.app/"});
  assert.equal(getClientUrl(), SITE);
  process.env.CLIENT_URL = "invalid";
  assert.equal(getClientUrl(), SITE);
});

/**
 * Stands in for the network calls to Google and GitHub. The real passport strategies
 * still build the redirect, exchange the code and read the profile.
 */
function installFakeProviders(t) {
  const grants = new Map();
  for (const provider of ["google", "github"]) {
    const client = passport._strategy(provider)._oauth2;
    t.mock.method(client, "getOAuthAccessToken", (code, _params, done) => {
      const account = grants.get(code);
      grants.delete(code); // A provider accepts a code once.
      if (account?.provider !== provider) return done({statusCode: 400, data: "invalid_grant"});
      const accessToken = crypto.randomUUID();
      grants.set(accessToken, account);
      return done(null, accessToken, null, {});
    });
    t.mock.method(client, "get", (url, accessToken, done) => {
      const account = grants.get(accessToken);
      const {id, email, verified = true, name = "Test User"} = account;
      if (provider === "google") {
        return done(null, JSON.stringify({sub: id, name, email, email_verified: verified}));
      }
      return done(null, JSON.stringify(
        url.endsWith("/emails")
          ? [
              {email: "second@mail.test", primary: false, verified: true},
              {email, primary: true, verified},
            ]
          : {id: Number(id), login: "test-user", name}
      ));
    });
  }
  /** The visitor agrees. Returns the query the provider adds to the callback. */
  return (provider, state, account) => {
    const code = crypto.randomUUID();
    grants.set(code, {provider, ...account});
    return new URLSearchParams({code, ...(state && {state})});
  };
}

test("Google and GitHub login", {skip: mongoUnavailable}, async (t) => {
  await connectTestDatabase(t);
  await Promise.all([User.init(), OAuthSignIn.init()]);
  const consent = installFakeProviders(t);

  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRoutes);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const http = async (path, {body, headers} = {}) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/auth${path}`, {
      method: body ? "POST" : "GET",
      headers: {...(body && {"Content-Type": "application/json"}), ...headers},
      body: body && JSON.stringify(body),
      redirect: "manual",
    });
    const text = await response.text();
    const location = response.headers.get("location");
    return {
      status: response.status,
      data: response.headers.get("content-type")?.includes("json") ? JSON.parse(text) : text,
      url: location && new URL(location),
      setCookie: response.headers.get("set-cookie"),
    };
  };

  /** Press the login button, as the website does it. */
  const begin = async (provider = "google", origin = SITE) => {
    const verifier = crypto.randomBytes(32).toString("base64url");
    const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
    const response = await http(`/${provider}?${new URLSearchParams({origin, challenge})}`);
    return {
      provider,
      verifier,
      response,
      state: response.url?.searchParams.get("state"),
      cookie: response.setCookie?.split(";")[0],
    };
  };
  const callback = (provider, query, cookie) =>
    http(`/${provider}/callback?${query}`, {headers: cookie ? {cookie} : {}});
  const collect = (code, verifier) => http("/oauth/session", {body: {code, verifier}});
  const codeOf = ({url}) => new URLSearchParams(url.hash.slice(1)).get("code");
  /** The whole login. Returns the API's answer, or the error the login page would show. */
  const signIn = async (provider, account, origin) => {
    const trip = await begin(provider, origin);
    const back = await callback(provider, consent(provider, trip.state, account), trip.cookie);
    const error = back.url.searchParams.get("error");
    return error ? {error} : {...(await collect(codeOf(back), trip.verifier)).data, back};
  };
  const passwordLogin = async (email, password) =>
    (await http("/login", {body: {email, password}})).status;

  const ana = {id: "1001", email: "Ana@mail.test", name: "Ana"};
  const refusedAs = (response, error, origin = SITE) => {
    assert.equal(response.status, 303);
    assert.equal(response.url.href, `${origin}/login?error=${error}`);
  };

  for (const provider of ["google", "github"]) {
    await t.test(`${provider}: a normal login works, and the JWT never enters a URL`, async () => {
      const account = {...ana, email: `ana-${provider}@mail.test`};
      const {token, back, ...result} = await signIn(provider, account);
      assert.equal(back.status, 303);
      assert.equal(back.url.origin + back.url.pathname, `${SITE}/auth/callback`);
      assert.equal(back.url.search, "");
      assert.deepEqual([...new URLSearchParams(back.url.hash.slice(1)).keys()], ["code"]);
      assert.ok(!back.url.href.includes(token));
      assert.deepEqual(result, {provider, passwordRemoved: false});

      const user = await User.findOne({[`${provider}Id`]: account.id});
      assert.equal(user.email, account.email);
      const claims = jwt.verify(token, process.env.JWT_SECRET);
      assert.equal(claims.userId, user.id);
      assert.equal(claims.role, "user");
      const me = await http("/me", {headers: {authorization: `Bearer ${token}`}});
      assert.equal(me.data.user.email, account.email);

      await signIn(provider, account);
      assert.equal(await User.countDocuments({[`${provider}Id`]: account.id}), 1);
    });
  }

  await t.test("the state is random and its cookie is locked to this browser and host", async () => {
    const [first, second] = [await begin(), await begin()];
    assert.equal(first.response.url.origin, "https://accounts.google.com");
    assert.equal(
      first.response.url.searchParams.get("redirect_uri"),
      "https://api.test.invalid/api/auth/google/callback"
    );
    assert.match(first.state, /^[\w-]{43}$/);
    assert.notEqual(first.state, second.state);
    assert.ok(!first.cookie.includes(first.state));
    assert.match(first.response.setCookie, /^__Host-oauth=[\w-]{43}; Max-Age=600; Path=\/;.* HttpOnly; Secure; SameSite=Lax$/);
    const stored = JSON.stringify(await OAuthSignIn.find().lean());
    assert.ok(!stored.includes(first.state), "only a hash of the state is stored");
  });

  await t.test("a foreign vercel.app origin is refused before reaching Google", async () => {
    const before = await OAuthSignIn.countDocuments();
    for (const provider of ["google", "github"]) {
      const {response} = await begin(provider, "https://attacker.vercel.app");
      refusedAs(response, "origin_not_allowed");
      assert.equal(response.setCookie, null);
    }
    assert.equal(await OAuthSignIn.countDocuments(), before);
  });

  await t.test("an origin placed in the state, as before, is ignored", async () => {
    const {cookie} = await begin();
    const query = consent("google", encodeURIComponent("https://attacker.vercel.app"), ana);
    refusedAs(await callback("google", query, cookie), "sign_in_expired");
  });

  await t.test("a listed preview gets its own login back", async () => {
    const {back, token} = await signIn("google", ana, PREVIEW);
    assert.equal(back.url.origin, PREVIEW);
    assert.ok(token);
  });

  await t.test("a missing state is refused", async () => {
    const {cookie} = await begin();
    refusedAs(await callback("google", consent("google", null, ana), cookie), "sign_in_expired");
  });

  await t.test("a replayed state is refused, also when both arrive together", async () => {
    const {state, cookie} = await begin();
    const once = await callback("google", consent("google", state, ana), cookie);
    assert.ok(codeOf(once));
    refusedAs(await callback("google", consent("google", state, ana), cookie), "sign_in_expired");

    const race = await begin();
    const answers = await Promise.all(
      [1, 2, 3].map(() => callback("google", consent("google", race.state, ana), race.cookie))
    );
    assert.equal(answers.filter(codeOf).length, 1);
  });

  await t.test("another browser's state is refused", async () => {
    const attacker = await begin();
    const victim = await begin();
    const query = () => consent("google", attacker.state, {id: "666", email: "attacker@mail.test"});
    refusedAs(await callback("google", query(), victim.cookie), "sign_in_expired");
    refusedAs(await callback("google", query(), undefined), "sign_in_expired");
    assert.equal(await User.countDocuments({googleId: "666"}), 0);
    // The refused attempts did not use it up for the browser it belongs to.
    assert.ok(codeOf(await callback("google", query(), attacker.cookie)));
  });

  await t.test("an expired state, or one issued for the other provider, is refused", async () => {
    const github = await begin("github");
    refusedAs(await callback("google", consent("google", github.state, ana), github.cookie), "sign_in_expired");
    const late = await begin();
    await OAuthSignIn.updateMany({}, {$set: {expiresAt: new Date(Date.now() - 1000)}});
    refusedAs(await callback("google", consent("google", late.state, ana), late.cookie), "sign_in_expired");
  });

  await t.test("the result works once, and only for the tab that started the login", async () => {
    const [mine, other] = [await begin(), await begin()];
    const code = codeOf(await callback("google", consent("google", mine.state, ana), mine.cookie));
    for (const verifier of [other.verifier, undefined, "", {$ne: null}]) {
      const refused = await collect(code, verifier);
      assert.equal(refused.status, 410);
      assert.equal(refused.data.token, undefined);
    }
    assert.ok((await collect(code, mine.verifier)).data.token);
    assert.equal((await collect(code, mine.verifier)).status, 410);
    refusedAs(await http(`/google?origin=${SITE}`), "sign_in_expired");
  });

  await t.test("cancelling and provider failures go back to the login page", async () => {
    const cancelled = await begin("google", PREVIEW);
    const query = new URLSearchParams({error: "access_denied", state: cancelled.state});
    refusedAs(await callback("google", query, cancelled.cookie), "sign_in_cancelled", PREVIEW);
    const failed = await begin("github");
    const badCode = new URLSearchParams({code: "unknown", state: failed.state});
    refusedAs(await callback("github", badCode, failed.cookie), "github_auth_failed");
  });

  await t.test("linking removes a password nobody confirmed by email", async () => {
    for (const [provider, id] of [["google", "2001"], ["github", "2002"]]) {
      const email = `victim-${provider}@mail.test`;
      const existing = await User.create({email, password: "Attacker-knows-1", name: "Victim"});
      assert.equal(await passwordLogin(email, "Attacker-knows-1"), 200);

      const {token, passwordRemoved} = await signIn(provider, {id, email});
      assert.equal(passwordRemoved, true);
      assert.equal(jwt.decode(token).userId, existing.id, "same account, same data");
      assert.equal(await passwordLogin(email, "Attacker-knows-1"), 401);
    }
  });

  await t.test("a password set through an emailed link survives linking", async () => {
    const email = "owner@mail.test";
    const resetToken = crypto.randomBytes(32).toString("hex");
    await User.create({
      email,
      password: "Old-password-1",
      name: "Owner",
      resetPasswordToken: crypto.createHash("sha256").update(resetToken).digest("hex"),
      resetPasswordExpires: new Date(Date.now() + 60_000),
    });
    const reset = await http("/reset-password", {body: {token: resetToken, newPassword: "New-password-1"}});
    assert.equal(reset.status, 200);

    const {passwordRemoved} = await signIn("google", {id: "3001", email});
    assert.equal(passwordRemoved, false);
    assert.equal(await passwordLogin(email, "New-password-1"), 200);
  });

  await t.test("existing users keep every way in", async () => {
    await User.create({email: "password@mail.test", password: "Password-1", name: "Password"});
    assert.equal(await passwordLogin("password@mail.test", "Password-1"), 200);

    // Linked before this check existed: the password stays, whatever the email says now.
    const linked = {email: "linked@mail.test", password: "Password-1", name: "Linked"};
    await User.create({...linked, googleId: "4001", githubId: "4002", provider: "github"});
    for (const [provider, id] of [["google", "4001"], ["github", "4002"]]) {
      const result = await signIn(provider, {id, email: "changed@mail.test", verified: false});
      assert.equal(jwt.decode(result.token).email, linked.email);
      assert.equal(result.passwordRemoved, false);
    }
    assert.equal(await passwordLogin(linked.email, "Password-1"), 200);
  });

  await t.test("an email the provider hasn't verified opens and creates nothing", async () => {
    const email = "target@mail.test";
    await User.create({email, password: "Password-1", name: "Target"});
    for (const [provider, id] of [["google", "5001"], ["github", "5002"]]) {
      assert.equal((await signIn(provider, {id, email, verified: false})).error, "email_unverified");
    }
    assert.equal((await signIn("github", {id: "5003", email: "new@mail.test", verified: false})).error, "email_unverified");
    const target = await User.findOne({email});
    assert.equal(target.googleId ?? target.githubId, undefined);
    assert.equal(await User.countDocuments({email: "new@mail.test"}), 0);
    assert.equal(await passwordLogin(email, "Password-1"), 200);
  });

  await t.test("a second identity can't replace the one already linked", async () => {
    const email = "reassigned@mail.test";
    await User.create({email, name: "First owner", googleId: "6001", provider: "google"});
    assert.equal((await signIn("google", {id: "6002", email})).error, "account_conflict");
    assert.equal((await User.findOne({email})).googleId, "6001");
  });
});

test("deployment settings take precedence over local dotenv files", () => {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", `
    import ${JSON.stringify(new URL("../config/environment.js", import.meta.url).href)};
    import assert from "node:assert/strict";
    assert.equal(process.env.CLIENT_URL, "https://smartnshine.in");
    assert.equal(process.env.SERVER_URL, "https://api.smartnshine.in");
    assert.equal(process.env.NODE_ENV, "production");
  `], {
    env: {
      ...process.env,
      CLIENT_URL: "https://smartnshine.in",
      SERVER_URL: "https://api.smartnshine.in",
      NODE_ENV: "production",
    },
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
});
