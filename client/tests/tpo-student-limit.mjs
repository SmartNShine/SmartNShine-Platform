// Run with node tests/tpo-student-limit.mjs from client/.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { build } from "esbuild";

const bundle = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL("../", import.meta.url)),
    loader: "jsx",
    contents: `
      import { createRoot } from "react-dom/client";
      import { MemoryRouter } from "react-router-dom";
      import { DarkModeProvider } from "./src/context/DarkModeContext";
      import TPOStudents from "./src/pages/tpo/TPOStudents";
      createRoot(document.getElementById("root")).render(
        <MemoryRouter><DarkModeProvider><TPOStudents /></DarkModeProvider></MemoryRouter>
      );
    `,
  },
  bundle: true, write: false, format: "iife", jsx: "automatic",
  define: {
    "process.env.NODE_ENV": '"production"',
    "import.meta.env": JSON.stringify({ VITE_API_URL: "/api" }),
  },
  alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) },
});
const browser = await chromium.launch({ executablePath: process.env.TEST_CHROME_PATH });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  let used = 500;
  let limit = 500;
  const calls = [];
  const students = [
    { _id: "1", userId: "1", name: "Pending", email: "pending@example.test", status: "pending" },
    { _id: "2", userId: "2", name: "Former", status: "deactivated", consentGiven: true },
  ];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/") {
      return route.fulfill({ contentType: "text/html", body: '<div id="root"></div>' });
    }
    if (url.pathname === "/api/tpo/settings") {
      return route.fulfill({ json: { data: { institution: {} } } });
    }
    if (url.pathname === "/api/tpo/students") {
      assert.equal(url.searchParams.get("status"), "all");
      const pagination = { page: Number(url.searchParams.get("page")), totalPages: 5 };
      return route.fulfill({ json: { data: { students, pagination, seatUsage: { used, limit } } } });
    }
    if (url.pathname.endsWith("/deactivate")) {
      used--;
      students[0].status = "deactivated";
      return route.fulfill({ json: { success: true } });
    }
    if (url.pathname.endsWith("/invite")) {
      calls.push(route.request().postDataJSON().email);
      used = limit;
      return route.fulfill({ status: 403, json: { message: "Full", seatUsage: { used, limit } } });
    }
    return route.abort();
  });
  await page.goto("http://localhost/");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const add = page.getByRole("button", { name: "Add student" });
  const reactivate = page.getByTitle("Reactivate Student");
  await page.getByText(/500 of 500 seats used/).waitFor();
  assert.ok(await add.isDisabled());
  assert.ok(await reactivate.isDisabled());
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByText("Page 2 of 5").waitFor();
  await page.getByTitle("Renew invitation").click();
  assert.ok(!(await page.locator('input[type="email"]').isEditable()));
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByTitle("Cancel invitation").click();
  await page.getByText(/499 of 500 seats used/).waitFor();
  assert.ok(await add.isEnabled());
  assert.ok(await reactivate.isEnabled());
  await add.click();
  await page.locator('input[type="email"]').fill("extra@example.test");
  await page.getByRole("button", { name: "Send invite" }).click();
  await page.getByText(/500 of 500 seats used/).waitFor();
  assert.deepEqual(calls, ["extra@example.test"]);
  assert.ok(await add.isDisabled());
  limit = null;
  await page.getByTitle("Refresh list").click();
  await page.getByText(/seat limit missing/).waitFor();
  assert.ok(await add.isDisabled());
  console.log("PASS TPO capacity, pagination, renewal, cancellation, stale seats and missing limit");
} finally {
  await browser.close();
}
