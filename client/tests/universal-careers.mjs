// Run: node client/tests/universal-careers.mjs
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {createServer} from "vite";
import {
  CAREER_BRANCHES,
  CAREER_ROLES,
  getCareerRoleSuggestions,
} from "../src/utils/careerBranches.js";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
process.env.VITE_API_URL = "/api";
const vite = await createServer({server: {host: "127.0.0.1", port: 5218}});
const user = {
  _id: "career-test",
  name: "Career Test",
  email: "career@example.test",
  subscription: {tier: "pro", status: "active"},
};
let profile = {
  personalInfo: {},
  skills: [],
  experience: [],
  education: [],
  projects: [],
  certifications: [],
  achievements: [],
  leadership: [],
  additionalInfo: {},
};
let saved = 0,
  scanBody,
  qaBody,
  browser,
  page;
const examples = [
  ["mechanical", "Design Engineer"],
  ["chemical", "Process Engineer"],
  ["civil", "Site Engineer"],
  ["electrical", "Power Systems Engineer"],
  ["instrumentation", "Automation Engineer"],
  ["textile", "Textile Quality Control Engineer"],
  ["production", "Manufacturing Engineer"],
  ["electronics", "Embedded Systems Engineer"],
  ["cse", "Software Developer"],
  ["other", "Polymer Research Associate", "Polymer Engineering"],
  ["mechanical", "Business Analyst"],
  ["commerce", "Financial Analyst"],
  ["management", "Marketing Executive"],
];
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
  page = await browser.newPage({viewport: {width: 1440, height: 1000}});
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((account) => {
    localStorage.setItem("token", "test-only");
    localStorage.setItem("user", JSON.stringify(account));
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
      if (
        path === "/api/career/profile" &&
        route.request().method() === "PUT"
      ) {
        profile = route.request().postDataJSON();
        saved++;
      }
      if (path === "/api/ats/analyze-resume") {
        scanBody = route.request().postData();
        return route.fulfill({
          json: {
            match_score: null,
            formatting_score: 81,
            role_readiness_score: 75,
            analysis_mode: "general-quality",
            strengths: ["Clear profile"],
            improvements: [],
            missing_keywords: [],
            present_keywords: [],
          },
        });
      }
      if (path === "/api/career/qa/job-questions") {
        qaBody = route.request().postDataJSON();
        return route.fulfill({
          json: {
            success: true,
            targetRole: qaBody.targetJobRole,
            questions: [
              {
                question: "How would you assess campaign effectiveness?",
                category: "job-specific",
              },
            ],
          },
        });
      }
      const responses = {
        "/api/auth/me": {user},
        "/api/career/profile": {profile},
        "/api/resume/list": {resumes: []},
        "/api/resume/templates/public": {data: []},
        "/api/ats/history": {analyses: []},
        "/api/career/qa": {items: [], totalSaved: 0},
        "/api/interview/access": {
          tier: "pro",
          canStart: true,
          remainingSeconds: 3600,
        },
        "/api/interview/config": {
          interviewTypes: [{id: "technical", name: "Technical Interview"}],
          roles: CAREER_ROLES,
          experienceLevels: [{id: "fresher", name: "Fresher"}],
        },
      };
      const data = responses[path] || {};
      await route.fulfill({json: {success: true, data, ...data}});
    }
  );
  for (const [branch, role, customBranch] of examples) {
    const branchName = CAREER_BRANCHES.find(
      (entry) => entry.id === branch
    ).name;
    await page.goto(`${origin}/career-profile`);
    await page
      .getByRole("combobox", {name: "Branch / domain (optional)", exact: true})
      .fill(branchName);
    await page.getByRole("option", {name: branchName, exact: true}).click();
    if (customBranch)
      await page
        .getByLabel("Custom branch / domain", {exact: true})
        .fill(customBranch);
    const input = page.getByRole("combobox", {
      name: "Target job role",
      exact: true,
    });
    await input.fill(role);
    await input.press("Enter");
    await page
      .getByRole("combobox", {name: "Experience level", exact: true})
      .selectOption("fresher");
    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/career/profile") &&
          response.request().method() === "PUT"
      ),
      page.getByRole("button", {name: /Save Profile/}).click(),
    ]);
    const expected =
      getCareerRoleSuggestions(branch).find((entry) => entry.name === role)
        ?.id || role;
    assert.equal(profile.personalInfo.branch, branch);
    assert.equal(profile.personalInfo.targetJobRole, expected);
    if (customBranch)
      assert.equal(profile.personalInfo.customBranch, customBranch);
    await page.goto(`${origin}/interview`);
    await page.waitForFunction(
      (name) =>
        [...document.querySelectorAll('input[role="combobox"]')].some(
          (element) => element.value === name
        ),
      role
    );
    const interviewRole = page.getByRole("combobox", {
      name: "Role",
      exact: true,
    });
    assert.equal(await interviewRole.inputValue(), role);
    assert.equal(
      await page
        .getByRole("combobox", {name: "Difficulty", exact: true})
        .count(),
      0
    );
    await page
      .getByText("Question difficulty follows your experience level", {
        exact: false,
      })
      .waitFor();
    await interviewRole.click();
    const expectedSuggestions = getCareerRoleSuggestions(branch);
    for (const suggestion of expectedSuggestions)
      await page
        .getByRole("option", {name: suggestion.name, exact: true})
        .waitFor();
    assert.equal(
      await page.getByRole("listbox").getByRole("option").count(),
      expectedSuggestions.length
    );
    await interviewRole.fill("Software Developer");
    if (branch !== "cse")
      assert.equal(
        await page
          .getByRole("option", {name: "Software Developer", exact: true})
          .count(),
        0
      );
    await interviewRole.press("Enter");
    assert.equal(
      await page
        .getByRole("combobox", {name: "Academic branch / background"})
        .inputValue(),
      branchName
    );
    await interviewRole.fill("A Custom Role in a New Industry");
    await interviewRole.press("Enter");
    assert.equal(
      await interviewRole.inputValue(),
      "A Custom Role in a New Industry"
    );
    assert.equal(
      profile.personalInfo.targetJobRole,
      expected,
      "interview overrides must not update the saved profile"
    );
  }
  assert.equal(saved, examples.length);
  await page.goto(`${origin}/ats-analyzer`);
  await page
    .getByRole("button", {name: "Use Master Career Profile", exact: true})
    .click();
  await page
    .getByRole("button", {name: "Run ATS analysis", exact: true})
    .click();
  await page
    .getByRole("heading", {name: "Resume Quality Review", exact: true})
    .waitFor();
  assert.ok(scanBody.includes('name="useCareerProfile"'));
  assert.ok(scanBody.includes(profile.personalInfo.targetJobRole));
  await page
    .getByText("No employer-specific match score without a job description.", {
      exact: true,
    })
    .waitFor();
  await page.goto(`${origin}/career-qa`);
  await page.getByRole("button", {name: /Prepare for a Job/}).click();
  await page
    .getByRole("button", {name: "Identify Interview Questions", exact: true})
    .click();
  await page
    .getByText("How would you assess campaign effectiveness?", {exact: false})
    .waitFor();
  assert.equal(qaBody.targetJobRole, profile.personalInfo.targetJobRole);
  assert.equal(qaBody.jobDescription, "");
  await page.goto(`${origin}/templates`);
  await page
    .getByRole("combobox", {name: "Resume examples for your branch"})
    .waitFor();
  const count = await page.getByRole("button", {name: /Use Template/}).count();
  await page
    .getByRole("combobox", {name: "Resume examples for your branch"})
    .fill("Chemical Engineering");
  await page
    .getByRole("option", {name: "Chemical Engineering", exact: true})
    .click();
  assert.equal(
    await page.getByRole("button", {name: /Use Template/}).count(),
    count
  );
  await page.getByRole("button", {name: "Core Engineering", exact: true}).click();
  await page.waitForURL(/category=core\+engineering/);
  await page.getByRole("button", {name: "Core Engineering", exact: true, pressed: true}).waitFor();
  assert.equal(await page.getByRole("button", {name: /Use Template/}).count(), 9);
  assert.equal(await page.locator("h3").first().textContent(), "Chemical & Process Engineering");
  await page.getByText("Distillation Column Energy Study", {exact: true}).first().waitFor();
  await page.getByText("Process Engineering Intern", {exact: true}).first().waitFor();
  await page.getByText("Pilot Pump Energy Benchmark", {exact: true}).first().waitFor();

  await page.getByRole("combobox", {name: "Resume examples for your branch"}).fill("All backgrounds");
  await page.getByRole("option", {name: "All backgrounds", exact: true}).click();
  for (const project of [
    "Polymer Impact Strength Comparison",
    "Composite Wing Spar Deflection Study",
    "Digital Modulation Simulation",
    "Campus Drainage Survey",
    "Campus Load and Power Factor Study",
    "Heat Sink Cooling Comparison",
    "Heat Exchanger Performance Audit",
    "Warehouse Picking Route Study",
    "Flow Meter Accuracy Check",
  ]) {
    await page.getByText(project, {exact: true}).first().waitFor({state: "attached"});
  }
  await page.getByText("Site Engineering Intern", {exact: true}).waitFor({state: "attached"});
  await page.getByText("Instrumentation Lab Intern, Example Calibration Centre", {exact: true}).waitFor({state: "attached"});

  await page.goto(`${origin}/templates?template=professional2`);
  await page.getByRole("heading", {name: "Chemical & Process Engineering", level: 2}).waitFor();
  await page.getByRole("button", {name: "Back to templates"}).click();
  await page.waitForURL("**/templates");

  await page.goto(`${origin}/portfolio/new`);
  await page
    .getByRole("button", {name: "Select Engineering Professional", exact: true})
    .click();
  assert.ok((await page.getByRole("button", {name: /^Select /}).count()) >= 15);
  await page.getByRole("button", {name: "Continue", exact: true}).click();
  await page.getByRole("button", {name: /Use Master Career Profile/}).click();
  await page.getByRole("button", {name: "Continue", exact: true}).click();
  await page.getByText("Master Career Profile", {exact: true}).waitFor();
  await page.setViewportSize({width: 390, height: 844});
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth + 1
    )
  );
  assert.deepEqual(errors, []);
  console.log(
    `Universal browser checks passed: ${examples.length} profiles, independent custom interview roles, ATS/Q&A prefilling, general resume analysis, template availability and mobile layout.`
  );
} catch (error) {
  await page
    ?.screenshot({path: "/tmp/universal-careers-failure.png"})
    .catch(() => {});
  console.log(
    await page
      ?.locator("main")
      .innerText()
      .catch(() => "")
  );
  throw error;
} finally {
  await browser?.close();
  await vite.close();
}
