// Run with node tests/first-resume.mjs from client/. Opens the real app with a pretend API.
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
const pdf = {name: "resume.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test")};
const parsed = {name: "Asha Rao", contact: {email: "asha@mail.test"}, skills: [{category: "Languages", items: ["Python"]}], education: [], projects: [], experience: []};
const journey = {
  period: "week", total: {signedUp: 11, savedResume: 4, downloaded: 2, paid: 1}, startedFrom: {upload: 3, guided: 1, checker: 2},
  rows: [
    {start: "2026-12-27T18:30:00.000Z", signedUp: 7, savedResume: 3, downloaded: 1, paid: 1},
    {start: "2026-12-20T18:30:00.000Z", signedUp: 4, savedResume: 1, downloaded: 1, paid: 0},
  ],
};

const browser = await chromium.launch({executablePath: process.env.TEST_CHROME_PATH});
/** A signed-in visitor with their own pretend server. */
async function visit(path, {role = "user", width = 1280, dark = false, timezoneId = "Asia/Kolkata", ...options} = {}) {
  const api = {resumes: [], saves: [], failSave: false, failUpload: false, ...options};
  const context = await browser.newContext({viewport: {width, height: 900}, timezoneId});
  await context.addInitScript(([account, darkMode]) => {
    localStorage.setItem("token", "test-token");
    localStorage.setItem("user", JSON.stringify(account));
    localStorage.setItem("darkMode", String(darkMode));
  }, [{...user, role}, dark]);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const request = route.request();
    const {pathname} = new URL(request.url());
    const send = (json, status = 200) => route.fulfill({status, json, headers: {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}});
    if (request.method() === "OPTIONS") return send({});
    if (pathname === "/api/auth/me") return send({user: {...user, role}});
    if (pathname === "/api/resume/list") return send({resumes: api.resumes});
    if (pathname === "/api/portfolio" || pathname === "/api/portfolio/list" || pathname === "/api/portfolios") return send({portfolios: []});
    if (pathname === "/api/resume/upload") {
      return api.failUpload ? send({error: "We couldn't read any text in this file. It may be a scan or a photo."}, 500) : send({data: parsed, aiUsed: "openai", message: "ok"});
    }
    if (pathname === "/api/resume/save") {
      const body = request.postDataJSON();
      api.saves.push(body);
      if (api.failSave) return send({error: "Limit", message: "You've created your 1 free resume.", upgradeRequired: true}, 403);
      const resume = {...body, _id: `r${api.saves.length}`, updatedAt: new Date().toISOString(), access: {canEdit: true}};
      api.resumes.push(resume);
      return send(resume, 201);
    }
    if (pathname.startsWith("/api/resume/r")) return send(api.resumes.find(({_id}) => pathname.endsWith(_id)) || {}, 200);
    if (pathname === "/api/admin/journey") return send({data: journey});
    return send({success: true});
  });
  await page.route((url) => !["127.0.0.1", "localhost"].includes(url.hostname), (route) => route.abort());
  await page.goto(base + path);
  return {page, api, context};
}
const shot = async (page, name) => {
  if (!process.env.SHOTS) return;
  await page.waitForTimeout(700); // the page fades in
  await page.screenshot({path: `${process.env.SHOTS}/${name}.png`});
};
/** Whether closing the tab would ask first, once the editor has loaded. */
const warnsOnClose = async (page) => {
  await page.waitForFunction(() => document.title.startsWith("Editing:"));
  await page.waitForTimeout(500);
  return page.evaluate(() => {
    const event = new Event("beforeunload", {cancelable: true});
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
};
const noSideScroll = async (page) =>
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the page doesn't scroll sideways");

try {
  // Answering the questions makes a saved resume and opens it.
  {
    const {page, api, context} = await visit("/dashboard");
    await page.getByRole("heading", {name: "Hi Asha, let's make your first resume"}).waitFor();
    await shot(page, "start");
    await page.getByRole("button", {name: /No, help me write one/}).click();
    assert.equal(await page.getByLabel("Full name").inputValue(), "Asha Rao");
    assert.equal(await page.getByLabel("Email").inputValue(), "asha@mail.test");
    await page.getByLabel("Job you want").fill("Data analyst");
    await shot(page, "step-1");
    await page.getByRole("button", {name: "Next"}).click();
    await page.getByRole("heading", {name: "Education and skills"}).waitFor();
    await page.getByRole("button", {name: "Next"}).click();
    assert.ok(await page.getByText("Step 2 of 3").isVisible(), "the college is needed first");
    await page.getByLabel("College").fill("SGGS Nanded");
    await page.getByLabel("Year you finish").fill("2027");
    await page.getByLabel("Skills").fill("Python, SQL");
    await page.reload();
    await page.getByRole("button", {name: /No, help me write one/}).click();
    assert.equal(await page.getByLabel("Job you want").inputValue(), "Data analyst", "a refresh keeps the answers");
    await page.getByRole("button", {name: "Next"}).click();
    assert.equal(await page.getByLabel("College").inputValue(), "SGGS Nanded");
    await page.getByRole("button", {name: "Next"}).click();
    await page.getByLabel("Project name").fill("Library system");
    await page.getByLabel("What you did").fill("Built search\nAdded returns");
    await shot(page, "step-3");
    await page.getByRole("button", {name: "Make my resume"}).click();
    await page.waitForURL("**/editor");
    await page.getByText("Library system").first().waitFor();
    assert.equal(api.saves.length, 1);
    assert.equal(api.saves[0].startedFrom, "guided");
    assert.deepEqual(api.saves[0].projects[0].bullets, ["Built search", "Added returns"]);
    assert.equal(await page.evaluate(() => localStorage.getItem("selectedTemplate").replaceAll('"', "")), "minimal");
    await page.waitForTimeout(1500);
    await shot(page, "editor");
    await page.goto(`${base}/dashboard`);
    await page.getByText("Recent Resumes").waitFor();
    assert.equal(await page.getByText("let's make your first resume").count(), 0, "the first step is gone once there is a resume");
    await context.close();
  }

  // Uploading saves too. A wrong or unreadable file says what to do.
  {
    const {page, api, context} = await visit("/dashboard", {failUpload: true});
    const file = page.getByLabel("Resume file");
    await file.setInputFiles({name: "photo.png", mimeType: "image/png", buffer: Buffer.from("x")});
    await page.getByText("Choose one PDF or Word file, up to 5 MB.").waitFor();
    await file.setInputFiles(pdf);
    await page.getByText(/You can try another file, or answer the questions/).waitFor();
    await shot(page, "upload-error");
    api.failUpload = false;
    await file.setInputFiles(pdf);
    await page.waitForURL("**/editor");
    assert.equal(api.saves.length, 1);
    assert.equal(api.saves[0].startedFrom, "upload");
    await context.close();
  }

  // When it can't be saved, it still opens, says so, and leaving asks first.
  {
    const {page, context} = await visit("/dashboard", {failSave: true});
    await page.getByLabel("Resume file").setInputFiles(pdf);
    await page.waitForURL("**/editor");
    await page.getByText("not saved yet").waitFor();
    assert.ok(await warnsOnClose(page), "closing the tab warns");
    await context.close();
  }

  // Answers stay when the save fails, so nobody types them twice.
  {
    const {page, context} = await visit("/dashboard", {failSave: true});
    await page.getByRole("button", {name: /No, help me write one/}).click();
    await page.getByLabel("Job you want").fill("Data analyst");
    await page.getByRole("button", {name: "Next"}).click();
    await page.getByLabel("College").fill("SGGS Nanded");
    await page.getByRole("button", {name: "Next"}).click();
    await page.getByRole("button", {name: "Make my resume"}).click();
    await page.waitForURL("**/editor");
    await page.goto(`${base}/dashboard`);
    await page.getByRole("button", {name: /No, help me write one/}).click();
    assert.equal(await page.getByLabel("Job you want").inputValue(), "Data analyst");
    await context.close();
  }

  // The upload page: an untouched upload is warned about, a blank resume isn't.
  for (const blank of [false, true]) {
    const {page, api, context} = await visit("/upload");
    if (blank) await page.getByRole("button", {name: /Start from scratch/}).click();
    else await page.locator('input[type="file"]').setInputFiles(pdf);
    await page.waitForURL("**/editor");
    assert.equal(await warnsOnClose(page), !blank);
    assert.equal(api.saves.length, 0, "the upload page doesn't use the monthly resume by itself");
    await context.close();
  }

  // Phones and dark mode.
  {
    const {page, context} = await visit("/dashboard", {width: 360, dark: true});
    await page.getByRole("heading", {name: /first resume/}).waitFor();
    await noSideScroll(page);
    await shot(page, "start-phone-dark");
    await page.getByRole("button", {name: /No, help me write one/}).click();
    await page.getByRole("button", {name: "Next"}).click();
    await noSideScroll(page);
    await shot(page, "step-2-phone-dark");
    await context.close();
  }

  // The admin page.
  for (const width of [1280, 360]) {
    const {page, context} = await visit("/admin/journey", {role: "admin", width, timezoneId: "America/New_York"});
    await page.getByRole("heading", {name: "User Journey"}).last().waitFor();
    await page.getByText("(36%)").waitFor();
    await page.getByRole("rowheader", {name: "28 Dec 2026"}).waitFor();
    await page.getByText("3 from an uploaded file, 1 by answering the questions, 2 after the free resume check.").waitFor();
    await noSideScroll(page);
    await shot(page, `journey-${width}`);
    await page.getByRole("button", {name: "All time"}).click();
    await page.getByText("(36%)").waitFor();
    await context.close();
  }
  console.log("First resume checks passed");
} finally {
  await browser.close();
  await vite.close();
}
