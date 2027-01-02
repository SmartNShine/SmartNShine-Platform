// Run with node tests/resume-check.mjs from client/. Uses the free resume check in the real app with a pretend API.
// SHOTS=/some/folder also saves screenshots.
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {createServer} from "vite";

const vite = await createServer({
  root: fileURLToPath(new URL("..", import.meta.url)),
  logLevel: "error",
  server: {port: 0, host: "127.0.0.1", hmr: false},
});
await vite.listen();
const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
const user = {_id: "u1", name: "Asha Rao", email: "asha@mail.test", role: "user", subscription: {tier: "free", status: "active"}};
const pdf = {name: "asha-resume.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 the words of Asha")};
const checks = [
  {id: "text", ok: true, title: "The words in your file can be read"},
  {id: "email", ok: true, title: "Your email address can be read"},
  {id: "phone", ok: false, title: "We couldn't find your phone number", advice: "Write it as text under your name."},
  {id: "results", ok: false, title: "None of the points about your work has a number", advice: "Where it is true, say how many, how much or how fast."},
];
const browser = await chromium.launch({executablePath: process.env.TEST_CHROME_PATH});

async function visit({signedIn = false, width = 1280, dark = false} = {}) {
  const api = {answer: {json: {readable: true, checks}}, uploads: [], saves: []};
  const context = await browser.newContext({viewport: {width, height: 900}});
  await context.addInitScript(([account, darkMode]) => {
    if (account) {
      localStorage.setItem("token", "test-token");
      localStorage.setItem("user", JSON.stringify(account));
    }
    localStorage.setItem("darkMode", String(darkMode));
  }, [signedIn ? user : null, dark]);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const request = route.request();
    const {pathname} = new URL(request.url());
    const send = (json, status = 200) => route.fulfill({status, json, headers: {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}});
    if (request.method() === "OPTIONS") return send({});
    if (pathname === "/api/ats/quick-check") return send(api.answer.json, api.answer.status);
    if (pathname === "/api/auth/register") return send({token: "test-token", user}, 201);
    if (pathname === "/api/auth/me") return signedIn || api.registered ? send({user}) : send({error: "Sign in"}, 401);
    if (pathname === "/api/resume/upload") {
      api.uploads.push(request.postDataBuffer().toString("latin1"));
      return send({data: {name: "Asha Rao", contact: {}, skills: [], education: [], projects: [{name: "Library system"}], experience: []}, aiUsed: "openai", message: "ok"});
    }
    if (pathname === "/api/resume/save") {
      api.saves.push(request.postDataJSON());
      return send({...request.postDataJSON(), _id: "r1", access: {canEdit: true}}, 201);
    }
    if (pathname === "/api/resume/r1") return send({...api.saves[0], _id: "r1", access: {canEdit: true}});
    return send({success: true});
  });
  await page.route((url) => !["127.0.0.1", "localhost"].includes(url.hostname), (route) => route.abort());
  await page.goto(`${base}/ats-resume-checker`);
  return {page, api, close: async () => {
    assert.deepEqual(errors, []);
    await context.close();
  }};
}
const shot = async (page, name) => {
  if (!process.env.SHOTS) return;
  await page.waitForTimeout(900);
  await page.screenshot({path: `${process.env.SHOTS}/${name}.png`});
};

/** From the result to a saved resume in the editor, without choosing the file again. */
async function fix({page, api}, signUp) {
  await page.getByLabel("Resume file").setInputFiles(pdf);
  await page.getByRole("heading", {name: "2 of 4 checks passed"}).waitFor();
  await page.getByRole("button", {name: "Fix it in the editor"}).click();
  if (signUp) await signUp();
  await page.waitForURL("**/editor");
  await page.getByText("Library system").first().waitFor();
  assert.equal(api.uploads.length, 1, "uploaded once");
  assert.ok(api.uploads[0].includes("asha-resume.pdf") && api.uploads[0].includes("the words of Asha"), "the same file arrives");
  assert.equal(api.saves.length, 1);
  assert.equal(api.saves[0].startedFrom, "checker");
  assert.equal(await page.evaluate(() => sessionStorage.getItem("checked-resume")), null, "the file isn't left behind");
}

const scenarios = [
  // A visitor: wrong files, server problems, a scan, then a result.
  async () => {
    const {page, api, close} = await visit();
    const file = page.getByLabel("Resume file");
    await shot(page, "check-start");
    await file.setInputFiles({name: "photo.png", mimeType: "image/png", buffer: Buffer.from("x")});
    await page.getByText("Choose one PDF or Word (DOCX) file, up to 5 MB.").waitFor();
    api.answer = {status: 422, json: {error: "We couldn't open this file."}};
    await file.setInputFiles(pdf);
    await page.getByText("We couldn't open this file.").waitFor();
    api.answer = {json: {readable: false, checks: []}};
    await file.setInputFiles(pdf);
    await page.getByRole("heading", {name: "We couldn't read any words in this file"}).waitFor();
    assert.equal(await page.getByRole("button", {name: /in the editor/}).count(), 0);
    api.answer = {json: {readable: true, checks}};
    await page.getByRole("button", {name: "Check another file"}).click();
    await file.setInputFiles(pdf);
    await page.getByRole("heading", {name: "2 of 4 checks passed"}).waitFor();
    assert.ok(await page.getByText("Write it as text under your name.").isVisible());
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "2 of 4 checks passed", "the result is announced");
    await shot(page, "check-result");
    await close();
  },
  async () => {
    const visitor = await visit({width: 390, dark: true});
    await visitor.page.getByLabel("Resume file").setInputFiles(pdf);
    await visitor.page.getByRole("heading", {name: "2 of 4 checks passed"}).waitFor();
    assert.ok(await visitor.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the page doesn't scroll sideways");
    await shot(visitor.page, "check-result-phone");
    await visitor.close();
  },
  async () => {
    const member = await visit({signedIn: true});
    await fix(member);
    await member.close();
  },
  async () => {
    const visitor = await visit();
    const {page, api} = visitor;
    await fix(visitor, async () => {
      await page.waitForURL("**/register");
      await page.getByText("Create your free account to fix your resume in the editor.").waitFor();
      api.registered = true;
      await page.locator('form input[type="text"]').fill("Asha Rao");
      await page.locator('form input[type="email"]').fill("asha@mail.test");
      for (const field of await page.locator('input[type="password"]').all()) await field.fill("Secret-pass-1");
      for (const box of await page.locator('form input[type="checkbox"]').all()) await box.check();
      await page.locator('form button[type="submit"]').click();
    });
    await visitor.close();
  },
];

try {
  await (await visit()).close(); // the first visit builds the page
  await Promise.all(scenarios.map((run) => run()));
  console.log("Resume check passed");
} finally {
  await browser.close();
  await vite.close();
}
