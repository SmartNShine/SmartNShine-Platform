import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import authRoutes from "../routes/auth.routes.js";
import tpoRoutes from "../routes/tpo.routes.js";
import User from "../models/User.model.js";
import TPO from "../models/TPO.model.js";
import {apiLimiter, loginLimiter} from "../middleware/rateLimiter.middleware.js";
import {normalizeClientIp, normalizeIp} from "../utils/clientIp.js";

process.env.JWT_SECRET ||= "test-only-jwt-secret-for-rate-limit-tests-0123456789";

let port = 20000;
/** Every request looks like a new connection from the same address, as on Azure. */
const from = (ip) => ({"x-forwarded-for": `${ip}:${++port}`});

async function start(t, configure) {
  const app = express();
  app.set("trust proxy", 1);
  app.use(normalizeClientIp);
  app.use(express.json());
  configure(app);
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  t.after(() => server.close());
  return async (path, headers = {}, body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: body ? "POST" : "GET",
      headers: {...headers, ...(body && {"content-type": "application/json"})},
      body: body && JSON.stringify(body),
    });
    return {status: response.status, headers: response.headers, text: await response.text()};
  };
}

test("the port is removed from every address format", () => {
  assert.equal(normalizeIp("203.0.113.9:62730"), "203.0.113.9");
  assert.equal(normalizeIp("203.0.113.9"), "203.0.113.9");
  assert.equal(normalizeIp("[2001:db8::1]:443"), "2001:db8::1");
  assert.equal(normalizeIp("2001:db8::1"), "2001:db8::1");
  assert.equal(normalizeIp("::ffff:203.0.113.9"), "203.0.113.9");
  assert.equal(normalizeIp("::1"), "::1");
  assert.equal(normalizeIp("unknown"), "unknown");
  assert.equal(normalizeIp(undefined), undefined);
});

test("only the address added by our own proxy is trusted", async (t) => {
  const request = await start(t, (app) => app.get("/ip", (req, res) => res.send(req.ip)));
  const {text} = await request("/ip", {"x-forwarded-for": "198.51.100.1, 203.0.113.9:62730"});
  assert.equal(text, "203.0.113.9");
});

for (const [name, path, model, mount] of [
  ["student", "/api/auth/login", User, (app) => app.use("/api/auth", authRoutes)],
  ["college", "/api/tpo/auth/login", TPO, (app) => app.use("/api/tpo", tpoRoutes)],
]) {
  test(`${name} login blocks repeated wrong passwords even when the port changes`, async (t) => {
    t.mock.method(model, "findOne", async () => null);
    if (model !== User) t.mock.method(User, "findOne", async () => null);
    const request = await start(t, mount);
    const ip = name === "student" ? "203.0.113.10" : "203.0.113.11";
    const attempt = (address, email) => request(path, from(address), {email, password: "Wrong-password1"});

    for (let index = 0; index < 10; index++) {
      assert.equal((await attempt(ip, "victim@example.com")).status, 401);
    }
    const blocked = await attempt(ip, "VICTIM@example.com");
    assert.equal(blocked.status, 429);
    assert.equal(JSON.parse(blocked.text).type, "AUTH_RATE_LIMIT_EXCEEDED");
    assert.equal((await attempt(ip, "classmate@example.com")).status, 401, "others on the network can still try");
    assert.equal((await attempt("203.0.113.99", "victim@example.com")).status, 401, "other networks are unaffected");
  });
}

test("guessing across many accounts from one address is blocked", async (t) => {
  const request = await start(t, (app) => app.post("/login", loginLimiter, (_req, res) => res.sendStatus(401)));
  for (let index = 0; index < 50; index++) {
    assert.equal((await request("/login", from("203.0.113.20"), {email: `user${index}@example.com`})).status, 401);
  }
  assert.equal((await request("/login", from("203.0.113.20"), {email: "next@example.com"})).status, 429);
});

test("a full computer lab can sign in from one address", async (t) => {
  const request = await start(t, (app) => app.post("/login", loginLimiter, (_req, res) => res.sendStatus(200)));
  for (let index = 0; index < 120; index++) {
    assert.equal((await request("/login", from("203.0.113.30"), {email: `student${index}@example.com`})).status, 200);
  }
});

test("general API traffic is counted by account when signed in, by address otherwise", async (t) => {
  const request = await start(t, (app) => {
    app.use("/api", apiLimiter);
    app.get("/api/thing", (_req, res) => res.sendStatus(204));
  });
  const ip = "203.0.113.40";
  const bearer = (userId, secret = process.env.JWT_SECRET) => ({
    ...from(ip), authorization: `Bearer ${jwt.sign({userId}, secret)}`,
  });
  const remaining = async (headers) => Number((await request("/api/thing", headers)).headers.get("ratelimit-remaining"));

  assert.equal(await remaining(from(ip)), 999);
  assert.equal(await remaining(from(ip)), 998, "a new port is the same visitor");
  assert.equal(await remaining(bearer("a")), 599);
  assert.equal(await remaining(bearer("a")), 598);
  assert.equal(await remaining(bearer("b")), 599, "classmates don't share a budget");
  assert.equal(await remaining(bearer("c", "forged-secret")), 997, "a forged token falls back to the address");
});

test("a signed-in account is stopped at its limit", async (t) => {
  const request = await start(t, (app) => {
    app.use("/api", apiLimiter);
    app.get("/api/thing", (_req, res) => res.sendStatus(204));
  });
  const authorization = `Bearer ${jwt.sign({userId: "busy"}, process.env.JWT_SECRET)}`;
  for (let index = 0; index < 600; index++) {
    assert.equal((await request("/api/thing", {...from("203.0.113.50"), authorization})).status, 204);
  }
  const blocked = await request("/api/thing", {...from("203.0.113.50"), authorization});
  assert.equal(blocked.status, 429);
  assert.equal(JSON.parse(blocked.text).limit, 600);
});
