// Run: node client/tests/portfolio-template-previews.mjs
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {createServer} from "vite";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
process.env.VITE_API_URL = "/api";
const vite = await createServer({server: {host: "127.0.0.1", port: 5217}});
const user = {
  _id: "preview-test-user",
  name: "Preview Test",
  email: "preview@example.test",
  subscription: {tier: "pro", status: "active"},
};
let browser;
let creationPayload;
try {
  await vite.listen();
  const origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
  browser = await chromium.launch({
    channel:
      !existsSync(chromium.executablePath()) &&
      existsSync("/usr/bin/google-chrome")
        ? "chrome"
        : undefined,
  });
  const page = await browser.newPage({viewport: {width: 1440, height: 1100}});
  const errors = [];
  page.on("console", (message) => {
    if (message.text().includes("Portfolio thumbnail"))
      console.log(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((account) => {
    localStorage.setItem("token", "preview-local-test-token");
    localStorage.setItem("user", JSON.stringify(account));
    localStorage.setItem("darkMode", "true");
  }, user);
  await page.route(
    (url) =>
      url.origin !== origin &&
      !["data:", "blob:", "about:"].includes(url.protocol),
    (route) => route.abort()
  );
  await page.route(
    (url) => url.origin === origin && url.pathname.startsWith("/api/"),
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/portfolio" && route.request().method() === "POST") {
        creationPayload = route.request().postDataJSON();
        // Keep the test on the wizard rather than loading the editor.
        await route.fulfill({
          status: 400,
          json: {error: "Test intercepted creation"},
        });
        return;
      }
      const responses = {
        "/api/auth/me": {user},
        "/api/career/profile": {profile: {personalInfo: {}}},
        "/api/resume/list": {resumes: []},
        "/api/portfolio/preview-test": {
          portfolio: {
            _id: "preview-test",
            title: "My Actual Name",
            professionalTitle: "My Actual Role",
            about: "My actual portfolio content.",
            themeId: "smartnshine",
            skills: [],
            experience: [],
            education: [],
            contact: {},
          },
          resume: null,
          projects: [],
        },
      };
      const data = responses[path] || {};
      await route.fulfill({json: {success: true, data, ...data}});
    }
  );
  await page.goto(`${origin}/portfolio/new`);
  await page.getByRole("heading", {name: "Pick a starting theme"}).waitFor();
  const cards = page.getByRole("button", {name: /^Select /});
  const count = await cards.count();
  assert.ok(count >= 15, "all registered themes must have a card");
  for (let index = 0; index < count; index++) {
    const card = cards.nth(index);
    await card.scrollIntoViewIfNeeded();
    const frame = card.locator("..").locator("iframe");
    await frame.waitFor();
    const preview = frame.contentFrame();
    await preview.locator("[data-portfolio-theme]").waitFor();
    assert.ok(
      (await preview.locator("[data-portfolio-theme]").innerText()).trim()
        .length > 80,
      "preview must contain real layout content"
    );
    assert.equal(
      await preview.locator("html").evaluate((element) => element.clientWidth),
      1280,
      "preview must use a desktop viewport"
    );
  }
  const lightPreview = page
    .locator('iframe[title="Swiss Architectural preview"]')
    .contentFrame();
  assert.equal(
    await lightPreview
      .locator("html")
      .evaluate((element) => element.classList.contains("dark")),
    false,
    "light previews must not inherit dashboard dark mode"
  );
  const darkPreview = page
    .locator('iframe[title="Aura Glass preview"]')
    .contentFrame();
  assert.equal(
    await darkPreview
      .locator("html")
      .evaluate((element) => element.classList.contains("dark")),
    true
  );
  const minimal = page.getByRole("button", {
    name: "Select Minimal Developer",
    exact: true,
  });
  await minimal.click();
  assert.equal(await minimal.getAttribute("aria-pressed"), "true");
  assert.equal(
    await page
      .getByRole("button", {name: "Select SmartNShine Minimal", exact: true})
      .getAttribute("aria-pressed"),
    "false"
  );
  await page.getByRole("button", {name: "Accent #3b82f6", exact: true}).click();
  const selectedPreview = page
    .locator('iframe[title="Minimal Developer preview"]')
    .contentFrame();
  assert.equal(
    await selectedPreview
      .locator("[data-portfolio-theme]")
      .evaluate((element) => element.style.getPropertyValue("--pt-accent")),
    "#3b82f6"
  );
  await page
    .getByRole("heading", {name: "Pick a starting theme"})
    .scrollIntoViewIfNeeded();
  await page.screenshot({path: "/tmp/portfolio-template-previews-desktop.png"});
  await page.setViewportSize({width: 390, height: 844});
  await page
    .getByRole("heading", {name: "Pick a starting theme"})
    .scrollIntoViewIfNeeded();
  await page.screenshot({path: "/tmp/portfolio-template-previews-mobile.png"});
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth + 1
    ),
    "gallery must fit a mobile viewport"
  );
  await page.getByRole("button", {name: "Continue", exact: true}).click();
  await page.getByRole("button", {name: /Start blank/}).click();
  await page.getByRole("button", {name: "Continue", exact: true}).click();
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/portfolio") &&
        response.request().method() === "POST"
    ),
    page.getByRole("button", {name: "Create portfolio", exact: true}).click(),
  ]);
  assert.deepEqual(
    creationPayload,
    {themeId: "minimalDeveloper", themeAccent: "#3b82f6"},
    "sample preview content must never enter a draft"
  );
  await page.setViewportSize({width: 1440, height: 1100});
  await page.goto(`${origin}/portfolio/preview-test/edit`);
  await page.getByRole("button", {name: "Templates", exact: true}).click();
  await page
    .getByRole("heading", {name: "Choose Portfolio Template"})
    .waitFor();
  const editorPreview = page
    .locator('iframe[title="Engineering Professional preview"]')
    .contentFrame();
  await editorPreview
    .getByText("My Actual Name", {exact: true})
    .first()
    .waitFor();
  assert.equal(
    await editorPreview.getByText("Aarav Patil", {exact: true}).count(),
    0,
    "editor previews must preserve the user's actual content"
  );
  await page.getByTitle("Switch Engineering Professional to Dark Mode").click();
  await page.waitForFunction(() =>
    document
      .querySelector('iframe[title="Engineering Professional preview"]')
      ?.contentDocument.documentElement.classList.contains("dark")
  );
  await page
    .getByTitle("Switch Engineering Professional to Light Mode")
    .click();
  await page.waitForFunction(
    () =>
      !document
        .querySelector('iframe[title="Engineering Professional preview"]')
        ?.contentDocument.documentElement.classList.contains("dark")
  );
  assert.deepEqual(errors, []);
  console.log(
    `Portfolio preview checks passed: ${count} layouts, isolated color modes, selection, accent, mobile and clean draft payload.`
  );
} finally {
  await browser?.close();
  await vite.close();
}
