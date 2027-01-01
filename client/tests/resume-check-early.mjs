// Run after a build, from client/: npm run build && node tests/resume-check-early.mjs
// Chooses a resume in the built page before its code has loaded, as happens on a slow phone.
import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
import {chromium} from "playwright";

const dist = new URL("../dist/", import.meta.url);
const types = {js: "text/javascript", css: "text/css", html: "text/html", svg: "image/svg+xml", json: "application/json"};
const pdf = {name: "asha.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test")};
const browser = await chromium.launch({executablePath: process.env.TEST_CHROME_PATH});

/** The built page, with its code held back until `release` is called. */
async function open() {
  const page = await browser.newPage();
  let release;
  const held = new Promise((resolve) => (release = resolve));
  let checks = 0;
  await page.route("**/*", async (route) => {
    const {hostname, pathname} = new URL(route.request().url());
    if (pathname.endsWith("/ats/quick-check")) {
      checks += 1;
      return route.fulfill({json: {readable: true, checks: [{id: "text", ok: true, title: "Readable"}]}, headers: {"access-control-allow-origin": "*"}});
    }
    if (hostname !== "site.test") return route.abort();
    const file = new URL(pathname === "/ats-resume-checker" ? "ats-resume-checker.html" : pathname.slice(1), dist);
    if (!existsSync(file) || pathname === "/") return route.fulfill({status: 404, body: ""});
    if (pathname.endsWith(".js")) await held;
    return route.fulfill({body: readFileSync(file), contentType: types[pathname.split(".").pop()] || types.html}).catch(() => {});
  });
  await page.goto("http://site.test/ats-resume-checker", {waitUntil: "commit"});
  await page.getByLabel("Resume file").waitFor({state: "attached"});
  return {page, release, count: () => checks};
}

try {
  // Chosen before the code arrives.
  const early = await open();
  await early.page.getByLabel("Resume file").setInputFiles(pdf);
  early.release();
  await early.page.getByRole("heading", {name: "It passed every check"}).waitFor();
  assert.equal(early.count(), 1);

  // The file picker was open while the code arrived, so the first box is no longer on the page.
  const open2 = await open();
  const firstBox = await open2.page.getByLabel("Resume file").elementHandle();
  open2.release();
  await open2.page.waitForFunction((box) => !box.isConnected, firstBox);
  await open2.page.waitForTimeout(300);
  await firstBox.evaluate((box) => {
    const files = new DataTransfer();
    files.items.add(new File(["%PDF-1.4 test"], "asha.pdf", {type: "application/pdf"}));
    box.files = files.files;
    box.dispatchEvent(new Event("change"));
  });
  await open2.page.getByRole("heading", {name: "It passed every check"}).waitFor();
  assert.equal(open2.count(), 1);
  console.log("PASS: a resume chosen before the page is ready is still checked");
} finally {
  await browser.close();
}
