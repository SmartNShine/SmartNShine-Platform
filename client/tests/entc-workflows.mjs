// Run: node client/tests/entc-workflows.mjs
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {createServer} from "vite";
import {ENTC_ROLES} from "../src/utils/careerBranches.js";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
process.env.VITE_API_URL = "/api";
const vite = await createServer({server: {host: "127.0.0.1", port: 5216}});
const user = {
  _id: "entc-test-user",
  name: "ENTC Test",
  email: "entc@example.test",
  subscription: {tier: "pro", status: "active"},
};
let profile = {
  personalInfo: {fullName: "ENTC Test", email: user.email, branch: "entc"},
  education: [],
  skills: [],
  projects: [],
  experience: [],
  certifications: [],
  achievements: [],
  leadership: [],
  additionalInfo: {},
};
const portfolio = {
  _id: "entc-portfolio",
  title: "ENTC Test",
  professionalTitle: "Electronics and Telecommunication Student",
  slug: "entc-test",
  themeId: "entc",
  status: "published",
  about: "I build hardware prototypes in the college lab.",
  skills: [{category: "Telecommunication", items: ["SNR", "Antennas"]}],
  contact: {email: user.email},
};
const projects = [
  {
    _id: "radio-project",
    title: "Wireless Sensor Prototype",
    shortDescription: "Measured the performance of a sensor node.",
    technologies: ["STM32", "UART"],
    links: {
      caseStudy: "https://example.test/report",
      video: "https://example.test/demo",
    },
    image:
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
  },
];
let browser;
try {
  await vite.listen();
  const origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
  browser = await chromium.launch({
    channel:
      process.env.INTERVIEW_TEST_BROWSER_CHANNEL ||
      (!existsSync(chromium.executablePath()) &&
      existsSync("/usr/bin/google-chrome")
        ? "chrome"
        : undefined),
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((account) => {
    localStorage.setItem("token", "entc-local-test-token");
    localStorage.setItem("user", JSON.stringify(account));
  }, user);
  await page.route(
    (url) =>
      url.origin !== origin && !["data:", "blob:"].includes(url.protocol),
    (route) => route.abort()
  );
  await page.route(
    (url) => url.origin === origin && url.pathname.startsWith("/api/"),
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/career/profile" && route.request().method() === "PUT")
        profile = route.request().postDataJSON();
      const responses = {
        "/api/auth/me": {user},
        "/api/career/profile": {profile},
        "/api/resume/list": {resumes: []},
        "/api/resume/templates/public": {data: []},
        "/api/interview/access": {
          tier: "pro",
          canStart: true,
          remainingSeconds: 3600,
        },
        "/api/interview/config": {
          interviewTypes: [{id: "technical", name: "Technical Interview"}],
          roles: [{id: "frontend", name: "Frontend Engineer"}, ...ENTC_ROLES],
        },
        "/api/portfolio/entc-portfolio": {portfolio, resume: null, projects},
        "/api/portfolio/public/entc-test": {portfolio, resume: null, projects},
      };
      const data = responses[path] || {};
      await route.fulfill({json: {success: true, data, ...data}});
    }
  );

  const chooseBranch = async (label, name) => {
    await page.getByRole("combobox", {name: label, exact: true}).fill(name);
    await page.getByRole("option", {name, exact: true}).click();
  };
  await page.goto(`${origin}/career-profile`);
  await page
    .getByRole("combobox", {name: "Branch / domain (optional)", exact: true})
    .waitFor();
  assert.equal(
    await page
      .getByRole("combobox", {name: "Branch / domain (optional)", exact: true})
      .inputValue(),
    "Electronics and Telecommunication Engineering"
  );
  await chooseBranch("Branch / domain (optional)", "Information Technology");
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/career/profile") &&
        response.request().method() === "PUT"
    ),
    page.getByRole("button", {name: /Save Profile/i}).click(),
  ]);
  assert.equal(profile.personalInfo.branch, "it");
  await chooseBranch(
    "Branch / domain (optional)",
    "Electronics and Telecommunication Engineering"
  );
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/career/profile") &&
        response.request().method() === "PUT"
    ),
    page.getByRole("button", {name: /Save Profile/i}).click(),
  ]);

  await page.goto(`${origin}/templates`);
  await page.waitForFunction(() =>
    [...document.querySelectorAll('input[role="combobox"]')].some(
      (element) =>
        element.value === "Electronics and Telecommunication Engineering"
    )
  );
  const firstTemplate = page.locator("h3").first();
  assert.equal(await firstTemplate.textContent(), "Electronics & Telecom Engineering");
  assert.ok(
    (await page
      .getByText("Wireless Sensor Monitoring Prototype", {exact: true})
      .count()) > 0
  );
  const useTemplate = page.getByRole("button", {name: /Use Template/i}).first();
  await useTemplate.click();
  await page.waitForURL("**/editor");
  const draft = await page.evaluate(() => window.history.state.usr.resumeData);
  assert.equal(draft.branch, "entc");
  assert.equal(draft.targetJobRole, "");
  assert.deepEqual(draft.projects, []);
  assert.deepEqual(draft.experience, []);
  assert.deepEqual(draft.certifications, []);
  assert.ok(draft.skills.every((group) => group.items.length === 0));

  await page.getByRole("button", {name: "Change resume template"}).click();
  await page.getByRole("button", {name: "Core Engineering", exact: true}).click();
  await page.getByPlaceholder("Search templates").fill("entc");
  await page.getByText("Showing 1 template", {exact: true}).waitFor();
  await page.getByRole("heading", {name: "Electronics & Telecom Engineering", exact: true}).waitFor();
  await page.getByText(/Embedded and RF Test Intern/).waitFor();
  await page.getByText(/Communications Lab Assistant/).waitFor();

  await page.goto(`${origin}/interview`);
  const branch = page.getByRole("combobox", {
    name: "Academic branch / background",
    exact: true,
  });
  await branch.waitFor();
  await page.getByRole("combobox", {name: "Role", exact: true}).click();
  for (const role of ENTC_ROLES)
    await page.getByRole("option", {name: role.name, exact: true}).waitFor();
  assert.equal(
    await page.getByRole("option", {name: /Frontend Engineer/}).count(),
    0
  );
  const roleField = page.getByRole("combobox", {name: "Role", exact: true});
  await roleField.fill("Custom Test Role");
  await roleField.press("Enter");
  assert.equal(await roleField.inputValue(), "Custom Test Role");
  await chooseBranch("Academic branch / background", "Mechanical Engineering");
  assert.equal(
    await roleField.inputValue(),
    "Custom Test Role",
    "changing background must preserve the career objective"
  );
  await roleField.fill("Frontend Engineer");
  await roleField.press("Enter");
  assert.equal(await roleField.inputValue(), "Frontend Engineer");

  await page.goto(`${origin}/portfolio/new`);
  await page
    .getByRole("combobox", {
      name: "Portfolio suggestions for your branch",
      exact: true,
    })
    .waitFor();
  await page.getByRole("button", {name: /Engineering Professional/}).click();
  await page.getByRole("button", {name: "Continue", exact: true}).click();
  await page.getByRole("button", {name: /Start blank/}).click();
  await page.getByRole("button", {name: "Continue", exact: true}).click();
  await page
    .getByRole("heading", {name: "Ready to create your draft"})
    .waitFor();
  await page
    .getByText("Engineering Professional", {exact: true})
    .last()
    .waitFor();

  for (const path of ["/portfolio/entc-portfolio/preview", "/u/entc-test"]) {
    await page.goto(`${origin}${path}`);
    await page
      .getByRole("heading", {name: "Tools & Technologies", exact: true})
      .waitFor();
    await page
      .getByRole("heading", {name: "Wireless Sensor Prototype", exact: true})
      .click();
    await page
      .getByRole("link", {name: "Project Documentation", exact: true})
      .waitFor();
    await page.getByRole("link", {name: "Demo Video", exact: true}).waitFor();
    assert.equal(
      await page
        .getByRole("link", {name: "View Repository", exact: true})
        .count(),
      0
    );
    assert.equal(
      await page.getByRole("link", {name: "Project Demo", exact: true}).count(),
      0
    );
  }
  await page.setViewportSize({width: 390, height: 844});
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth + 1
    ),
    "ENTC portfolio must fit a mobile viewport"
  );
  assert.deepEqual(errors, []);
  console.log(
    "ENTC browser checks passed: profile preference, resume starter, interview roles, portfolio selection and published project evidence."
  );
} finally {
  await browser?.close();
  await vite.close();
}
