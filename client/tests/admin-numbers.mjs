// Run with node tests/admin-numbers.mjs from client/. Opens the admin pages with a pretend API and checks
// that every number shown came from it. SHOTS=/some/folder also saves screenshots.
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
const admin = {_id: "a1", name: "Admin", email: "admin@mail.test", role: "admin", subscription: {tier: "free", status: "active"}};
const today = new Date().toISOString();

const empty = {
  "/dashboard/stats": {
    stats: {totalUsers: 0, totalResumes: 0, totalTemplates: 0, totalAICalls: 0, activeUsers: 0, disabledUsers: 0, totalAICost: 0, aiExtractions: {today: 0}, earnings: {totalINR: 0, totalSubscriptions: 0}},
    charts: {usersGrowth: [], resumesGrowth: [], aiUsageByFeature: [], earningsByMonth: [], earningsByTier: []},
    subscriptions: {byStatus: {}, recent: []}, recentActivity: {users: [], resumes: []},
  },
  "/ai-analytics": {totals: {}, charts: {usageByFeature: [], usageByProvider: [], usageOverTime: []}, topUsers: []},
  "/ai-extraction-usage": {summary: {uploads: 0, people: 0, atLimit: 0}, users: []},
  "/interviews/stats": {kpis: {}, costs: {breakdown: {stt: {costInr: 0}, tts: {costInr: 0}, llm: {costInr: 0}}}},
};
const real = {
  "/dashboard/stats": {
    stats: {totalUsers: 140, totalResumes: 31, totalTemplates: 16, totalAICalls: 50, activeUsers: 138, disabledUsers: 2, totalAICost: 0.1, aiExtractions: {today: 7}, earnings: {totalINR: 417, totalSubscriptions: 5}},
    charts: {
      usersGrowth: [{_id: today.slice(0, 10), count: 11}], resumesGrowth: [{_id: today.slice(0, 10), count: 3}],
      aiUsageByFeature: [{_id: "ats_analysis", count: 10}, {_id: "resume_enhancement", count: 40}],
      earningsByMonth: [{_id: today.slice(0, 7), revenue: 417, count: 5}], earningsByTier: [{_id: "pro", revenue: 417, count: 5}],
    },
    subscriptions: {byStatus: {active: 6, expired: 1}, recent: [{tier: "pro", amount: 89, currency: "INR", status: "active", createdAt: today, userId: null}]},
    recentActivity: {users: [], resumes: []},
  },
  "/ai-analytics": {totals: {avgResponseTime: 812}, charts: {usageByFeature: [{_id: "ats_analysis", count: 9}], usageByProvider: [], usageOverTime: []}, topUsers: []},
  "/ai-extraction-usage": {
    summary: {uploads: 33, people: 2, atLimit: 1},
    users: [
      {userId: "u1", name: "Ravi Patil", email: "ravi@mail.test", tier: "pro", uploads: 31, limit: null, atLimit: false},
      {userId: "u2", name: "Asha Rao", email: "asha@mail.test", tier: "free", uploads: 2, limit: 2, atLimit: true},
    ],
  },
  "/interviews/stats": {kpis: {}, costs: {breakdown: {stt: {costInr: 4}, tts: {costInr: 0}, llm: {costInr: 7}}}},
};

const browser = await chromium.launch({executablePath: process.env.TEST_CHROME_PATH});
const resets = [];
async function open(path, answers, {width = 1280, dark = false} = {}) {
  const context = await browser.newContext({viewport: {width, height: 900}});
  await context.addInitScript(([account, darkMode]) => {
    localStorage.setItem("token", "test-token");
    localStorage.setItem("user", JSON.stringify(account));
    localStorage.setItem("darkMode", String(darkMode));
  }, [admin, dark]);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", (dialog) => dialog.accept());
  await page.route((url) => url.pathname.startsWith("/api/"), (route) => {
    const {pathname} = new URL(route.request().url());
    const send = (json) => route.fulfill({json, headers: {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}});
    if (pathname === "/api/auth/me") return send({user: admin});
    if (pathname.endsWith("/reset-extraction-counter") && route.request().method() === "POST") resets.push(pathname);
    return send({success: true, data: answers[pathname.replace("/api/admin", "")] ?? {}});
  });
  await page.route((url) => !["127.0.0.1", "localhost"].includes(url.hostname), (route) => route.abort());
  await page.goto(base + path);
  return {
    page,
    main: page.locator("main").last(),
    async close(name) {
      if (process.env.SHOTS) {
        await page.waitForTimeout(1800); // charts draw themselves in
        // The admin page scrolls inside itself, so make the window tall enough to hold all of it.
        await page.setViewportSize({width, height: 2600});
        await page.screenshot({path: `${process.env.SHOTS}/${name}.png`});
      }
      assert.deepEqual(errors, [], name);
      await context.close();
    },
  };
}
const words = async (locator) => (await locator.innerText()).replace(/\s+/g, " ");

const checks = [
  // An empty account shows zeros and says so. Any other amount or percentage is made up.
  async () => {
    const {page, main, close} = await open("/admin/dashboard", empty);
    await page.getByText("No payments yet.").waitFor();
    for (const message of ["Nobody has used AI yet.", "No payments in the last 6 months.", "No subscriptions yet."]) {
      assert.ok(await page.getByText(message).isVisible(), message);
    }
    const text = await words(main);
    assert.deepEqual(text.match(/₹\s?0*[1-9][\d,.]*|₹0\.\d*[1-9]\d*|\d*\.?[1-9]\d*%/g), null, "no made-up amounts");
    assert.match(text, /0 new in 7 days.*0 new in 7 days/);
    await close("dashboard-empty");
  },
  async () => {
    const {page, main, close} = await open("/admin/dashboard", real);
    await page.getByText("11 new in 7 days").waitFor();
    const text = await words(main);
    for (const expected of ["140", "2 disabled", "3 new in 7 days", "16 templates", "₹417", "5 payments", "7 uploads today", "Resume Enhancement 80%", "Ats Analysis 20%", "This month: ₹417", "Account deleted"]) {
      assert.ok(text.includes(expected), `${expected} is missing from: ${text}`);
    }
    await close("dashboard-real");
  },
  async () => (await open("/admin/dashboard", real, {width: 390, dark: true})).close("dashboard-phone-dark"),

  async () => {
    const {page, main, close} = await open("/admin/ai-analytics", empty);
    await page.getByText("No AI use in this period.").waitFor();
    assert.match(await words(main), /Avg Latency: —/);
    await close("ai-empty");
  },
  async () => {
    const {page, main, close} = await open("/admin/ai-analytics", real);
    await page.getByText("812ms").waitFor();
    assert.match(await words(main), /Ats Analysis 9/);
    await close("ai-real");
  },

  ...[[empty, "No interview costs yet.", "interviews-empty"], [real, "₹11", "interviews-real"]].map(([answers, expected, name]) => async () => {
    const {page, close} = await open("/admin/interviews", answers);
    await page.getByRole("button", {name: /cost/i}).first().click();
    await page.getByText(expected, {exact: true}).waitFor();
    await close(name);
  }),

  // Uploads: the same limits the server applies, and a count can be reset.
  async () => {
    const {page, close} = await open("/admin/ai-extraction", empty);
    await page.getByText("Nobody has uploaded a resume today.").waitFor();
    await close("uploads-empty");
  },
  async () => {
    const {page, close} = await open("/admin/ai-extraction", real);
    const ravi = page.getByRole("row", {name: /Ravi Patil/});
    const asha = page.getByRole("row", {name: /Asha Rao/});
    assert.match(await words(ravi), /Pro 31 No limit/);
    assert.match(await words(asha), /Free 2 At limit 2/);
    await page.getByLabel("Name or email").fill("asha");
    await ravi.waitFor({state: "detached"});
    await asha.getByRole("button", {name: "Reset count"}).click();
    await page.getByText("Asha Rao can upload again today.").waitFor();
    assert.deepEqual(resets, ["/api/admin/users/u2/reset-extraction-counter"]);
    await close("uploads-real");
  },
  async () => (await open("/admin/ai-extraction", real, {width: 390, dark: true})).close("uploads-phone-dark"),
];

try {
  await open("/admin/dashboard", empty).then(({page}) => page.context().close()); // the first visit builds the pages
  const waiting = [...checks];
  const worker = async () => {
    while (waiting.length) await waiting.shift()();
  };
  await Promise.all([worker(), worker(), worker()]);
  console.log("Admin pages show only real numbers.");
} finally {
  await browser.close();
  await vite.close();
}
