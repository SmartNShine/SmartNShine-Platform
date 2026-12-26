// Run with node tests/campus-subscription.mjs from client/.
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {build} from "esbuild";
import {canOpenCampusPage} from "../src/utils/campusSubscription.js";

const bundle = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL("../", import.meta.url)),
    loader: "jsx",
    contents: `
      import {createRoot} from "react-dom/client";
      import InstitutionManagement from "./src/pages/admin/InstitutionManagement";
      import {MemoryRouter, Routes, Route} from "react-router-dom";
      import {TPOProvider} from "./src/context/TPOContext";
      import TPOProtectedRoute from "./src/components/tpo/TPOProtectedRoute";
      import TPOLogin from "./src/pages/tpo/TPOLogin";
      const root = createRoot(document.getElementById("root"));
      root.render(<InstitutionManagement />);
      window.openPortal = () => root.render(
        <MemoryRouter initialEntries={["/tpo/dashboard"]}>
          <TPOProvider>
            <Routes>
              <Route path="/tpo/login" element={<TPOLogin />} />
              <Route path="/tpo/dashboard" element={<TPOProtectedRoute>Campus overview</TPOProtectedRoute>} />
            </Routes>
          </TPOProvider>
        </MemoryRouter>
      );
    `,
  },
  bundle: true, write: false, format: "iife", jsx: "automatic",
  define: {
    "process.env.NODE_ENV": '"production"',
    "import.meta.env": JSON.stringify({VITE_API_URL: "/api"}),
  },
  alias: {"@": fileURLToPath(new URL("../src", import.meta.url))},
});

const browser = await chromium.launch({executablePath: process.env.TEST_CHROME_PATH});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const campus = {
    _id: "1", status: "active", name: "New Campus", primaryTpo: {email: "officer@example.test"},
    subscriptionStatus: "active", studentSeatsUsed: 123, studentLimit: 500,
  };
  let created;
  const saved = [];
  await page.route("**/*", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/") {
      return route.fulfill({contentType: "text/html", body: '<div id="root"></div>'});
    }
    if (path === "/api/tpo/auth/profile") {
      return route.fulfill({status: 403, json: {code: "CAMPUS_ACCESS_BLOCKED", message: "Expired plan"}});
    }
    if (path === "/api/tpo/auth/login") {
      return route.fulfill({json: {token: "renewed", user: {role: "tpo"}, institution: campus}});
    }
    if (path === "/api/admin/institutions/1" && request.method() === "PATCH") {
      const terms = request.postDataJSON();
      saved.push(terms);
      Object.assign(campus, terms);
      return route.fulfill({json: {success: true}});
    }
    if (path === "/api/admin/institutions") {
      if (request.method() === "POST") created = request.postDataJSON();
      return route.fulfill({json: {institutions: [campus]}});
    }
    return route.abort();
  });
  await page.goto("http://localhost/");
  await page.addScriptTag({content: bundle.outputFiles[0].text});
  const click = (name) => page.getByRole("button", {name, exact: true}).click();
  const field = (name) => page.locator(`[name="${name}"]`);
  const planType = (value) => page.locator(`input[name="paymentStatus"][value="${value}"]`);
  // Escape closes the dialog without saving.
  await click("Assign subscription");
  await page.keyboard.press("Escape");
  await page.locator("form").waitFor({state: "hidden"});
  assert.equal(saved.length, 0);
  await click("Assign subscription");
  assert.equal(await field("studentLimit").getAttribute("min"), "123");
  await field("plan").fill("Campus Pro");
  await field("amount").fill("49999.99");
  await planType("paid").check();
  await page.getByLabel("Detailed reports and exports").uncheck();
  await click("Save subscription");
  await page.getByText("Campus Pro", {exact: true}).waitFor();
  assert.equal(campus.campusSubscription.amount, 49999.99);
  assert.equal(campus.campusSubscription.paymentStatus, "paid");
  assert.equal(canOpenCampusPage(campus, "/tpo/reports"), false);
  assert.equal(canOpenCampusPage(campus, "/tpo/readiness"), true);
  await click("Manage subscription");
  await click("Renew for one year");
  await field("studentLimit").fill("750");
  await field("plan").fill("Campus Plus");
  await click("Save subscription");
  await page.getByText("Campus Plus", {exact: true}).waitFor();
  assert.equal(saved[1].studentLimit, 750);
  assert.ok(saved[1].campusSubscription.endDate > saved[0].campusSubscription.endDate);
  assert.deepEqual(saved[1].campusSubscription.features, saved[0].campusSubscription.features);
  // A paid plan with time left cannot become a trial until it is cancelled and saved.
  await click("Manage subscription");
  await page.getByText("this campus has a paid plan until").waitFor();
  assert.equal(await planType("trial").isDisabled(), true);
  await field("planStatus").selectOption("cancelled");
  await click("Save subscription");
  await page.locator("form").waitFor({state: "hidden"});
  // Free trial: one 15-day slot at ₹0, then extend by another slot.
  await click("Manage subscription");
  await planType("trial").check();
  assert.equal(await field("amount").inputValue(), "0");
  assert.equal(await field("plan").inputValue(), "Free trial");
  // Moving the start date moves the end date with it.
  const slotDays = async () => (Date.parse(await field("endDate").inputValue()) - Date.parse(await field("startDate").inputValue())) / 86400000 + 1;
  const today = await field("startDate").inputValue();
  await field("startDate").fill("2099-01-01");
  assert.equal(await slotDays(), 15);
  await field("startDate").fill("");
  assert.equal(await field("endDate").inputValue(), "");
  await field("startDate").fill(today);
  await click("Extend by 15 days");
  await click("Save subscription");
  await page.getByText("Free trial", {exact: true}).waitFor();
  const trial = saved[3].campusSubscription;
  assert.equal(trial.paymentStatus, "trial");
  assert.equal(trial.amount, 0);
  assert.equal((Date.parse(trial.endDate) - Date.parse(trial.startDate)) / 86400000 + 1, 30);
  assert.equal(trial.status, "active");
  // Converting a trial asks for an amount and starts a full year today.
  await click("Manage subscription");
  await planType("paid").check();
  assert.equal(await field("amount").inputValue(), "");
  assert.equal(await field("startDate").inputValue(), today);
  assert.ok(await slotDays() >= 365);
  await click("Cancel");
  await click("Register campus");
  await page.getByLabel("Name *", {exact: true}).fill("Second Campus");
  await page.getByLabel("Contact email *").fill("admin@second.test");
  await page.getByLabel("Full name *").fill("Officer");
  await page.getByLabel("Login email *").fill("tpo@second.test");
  await page.getByLabel("Temporary password *").fill("local-test");
  await field("amount").fill("1000");
  await click("Create campus & TPO");
  await page.locator("form").waitFor({state: "hidden"});
  assert.equal(created.campusSubscription.paymentStatus, "pending");
  assert.equal(created.studentLimit, 500);
  await page.evaluate(() => {
    localStorage.setItem("token", "old-token");
    window.openPortal();
  });
  await page.getByText("Expired plan").waitFor();
  await page.getByText("Back to sign in").click();
  await page.locator('input[type="email"]').fill("officer@example.test");
  await page.locator('input[type="password"]').fill("local-test");
  await click("Sign In as Placement Officer");
  await page.getByText("Campus overview").waitFor();
  console.log("PASS assignment, permissions, upgrade, renewal, free trial, registration and sign-in after expiry");
} finally {
  await browser.close();
}
