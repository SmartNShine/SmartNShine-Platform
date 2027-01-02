// Run with node client/tests/auth-session-recovery.mjs.
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {createServer} from "vite";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
process.env.VITE_API_URL = "/api";
const vite = await createServer({server: {host: "127.0.0.1", port: 5247}});
const user = {_id: "auth-test-user", name: "Test Student", role: "user"};
let browser;

try {
  await vite.listen();
  const origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
  browser = await chromium.launch({
    channel: !existsSync(chromium.executablePath()) && existsSync("/usr/bin/google-chrome")
      ? "chrome"
      : undefined,
  });

  async function openSession(token) {
    const page = await browser.newPage();
    const requests = [];
    await page.addInitScript(({token, user}) => {
      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
      localStorage.setItem("resume_draft", "keep-this-draft");
      window.inlineHandlerViolations = [];
      document.addEventListener("securitypolicyviolation", (event) => {
        if (event.effectiveDirective === "script-src-attr") {
          window.inlineHandlerViolations.push(event.blockedURI);
        }
      });
    }, {token, user});
    await page.route((url) => url.origin !== origin, (route) =>
      new URL(route.request().url()).hostname === "fonts.googleapis.com"
        ? route.fulfill({contentType: "text/css", body: ":root { --test-font-css: applied; }"})
        : route.abort()
    );
    await page.route((url) => url.origin === origin && url.pathname.startsWith("/api/"), (route) => {
      const path = new URL(route.request().url()).pathname;
      requests.push(path);
      if (path === "/api/auth/login") return route.abort();
      if (path === "/api/auth/me") {
        return token === "valid-test-token"
          ? route.fulfill({json: {user}})
          : route.fulfill({status: 403, json: {code: "INVALID_TOKEN", error: "Invalid token"}});
      }
      if (path === "/api/resume/list") {
        const code = new URL(route.request().url()).searchParams.get("code");
        return route.fulfill({status: 403, json: {code}});
      }
      return route.fulfill({json: {success: true, data: []}});
    });
    return {page, requests};
  }

  const offline = await openSession("dev_offline_token");
  await offline.page.goto(`${origin}/dashboard`);
  await offline.page.waitForURL("**/login");
  await offline.page.waitForFunction(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--test-font-css").trim() === "applied"
  );
  assert.deepEqual(await offline.page.evaluate(() => window.inlineHandlerViolations), []);
  assert.ok(!offline.requests.includes("/api/auth/me"));
  await offline.page.getByPlaceholder("name@example.com").fill("test@example.com");
  await offline.page.getByPlaceholder("Enter your password").fill("a-test-password");
  await offline.page.locator("form").getByRole("button", {name: "Sign In", exact: true}).click();
  await offline.page.getByText("Network error. Please check your connection.", {exact: true}).waitFor();
  assert.equal(await offline.page.evaluate(() => localStorage.getItem("token")), null);
  await offline.page.close();

  const stale = await openSession("stale-test-token");
  await stale.page.goto(`${origin}/dashboard`);
  await stale.page.waitForURL("**/login");
  assert.equal(stale.requests.filter((path) => path === "/api/auth/me").length, 1);
  for (const path of ["/api/resume/list", "/api/career/profile", "/api/portfolio", "/api/offers/sharing"]) {
    assert.ok(!stale.requests.includes(path), `${path} ran before the session check finished`);
  }
  assert.deepEqual(await stale.page.evaluate(() => [
    localStorage.getItem("token"),
    localStorage.getItem("user"),
    localStorage.getItem("resume_draft"),
  ]), [null, null, "keep-this-draft"]);
  await stale.page.close();

  const valid = await openSession("valid-test-token");
  await valid.page.goto(`${origin}/templates`);
  await valid.page.getByRole("button", {name: "Core Engineering", exact: true}).waitFor();
  await valid.page.evaluate(async () => {
    const {default: api} = await import("/src/api/api.js");
    await api.get("/resume/list?code=FORBIDDEN").catch(() => {});
  });
  assert.equal(await valid.page.evaluate(() => localStorage.getItem("token")), "valid-test-token");
  await valid.page.evaluate(async () => {
    const {default: api} = await import("/src/api/api.js");
    await api.get("/resume/list?code=INVALID_TOKEN").catch(() => {});
  });
  assert.equal(await valid.page.evaluate(() => localStorage.getItem("token")), null);
  assert.equal(new URL(valid.page.url()).pathname, "/templates");
  console.log("Auth recovery passed for offline, revoked, and permission-denied sessions. Font CSS applied without inline handlers.");
} finally {
  await browser?.close();
  await vite.close();
}
