// Run with node tests/sale.mjs from client/.
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {build} from "esbuild";
import {chromium} from "playwright";

const bundle = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL("../", import.meta.url)),
    loader: "jsx",
    contents: `
      import {createRoot} from "react-dom/client";
      import {MemoryRouter} from "react-router-dom";
      import {Toaster} from "react-hot-toast";
      import PaymentModal from "./src/components/common/PaymentModal";
      import SaleBanner from "./src/components/common/SaleBanner";
      import PricingTierCard from "./src/components/pricing/PricingTierCard";
      import PricingSection from "./src/components/landing-v2/PricingSection";
      import PricingSale from "./src/pages/admin/PricingSale";
      const root = createRoot(document.getElementById("root"));
      window.show = (name, props) => {
        const View = {PaymentModal, SaleBanner, PricingTierCard, PricingSection, PricingSale}[name];
        root.render(<MemoryRouter><View key={Math.random()} {...props} /><Toaster /></MemoryRouter>);
      };
    `,
  },
  bundle: true, write: false, format: "iife", jsx: "automatic",
  define: {"process.env.NODE_ENV": '"production"', "import.meta.env": JSON.stringify({VITE_API_URL: "/api"})},
  alias: {"@": fileURLToPath(new URL("../src", import.meta.url))},
});

const regularPrices = {oneTime: 49, proMonthly: 199, proYearly: 1990};
const day = 86400000;
const off = {title: "", badgeText: "", ctaText: "", theme: "new-year", startDate: null, endDate: null, proMonthlyPrice: null, oneTimePrice: null, state: "off"};
let sale = off;
let onSale = true;
let refuse = null;
let priceDown = false;
let priceLoads = 0;
const saved = [];
const pricing = () => ({
  pricing: {
    pro: {monthly: {amount: onSale ? 149 : 199, originalAmount: 199}, features: ["Listed by the server"]},
    "one-time": {amount: onSale ? 29 : 49, originalAmount: 49},
  },
  promotion: onSale ? {
    title: "New Year offer", badgeText: "", ctaText: "See the offer", theme: "new-year", endDate: new Date(Date.now() + 1500).toISOString(),
    offers: [{tier: "pro", name: "Pro", price: 149, regularPrice: 199}],
  } : null,
});

const browser = await chromium.launch({executablePath: process.env.TEST_CHROME_PATH});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.route("**/*", (route) => {
    const request = route.request();
    const {pathname} = new URL(request.url());
    if (pathname === "/api/subscription/pricing") priceLoads++;
    if (pathname === "/") return route.fulfill({contentType: "text/html", body: '<div id="root"></div>'});
    if (pathname === "/api/subscription/pricing" && priceDown) return route.fulfill({status: 503, json: {}});
    if (pathname === "/api/subscription/pricing") return route.fulfill({json: pricing()});
    if (pathname === "/api/subscription/create-order") {
      const amount = onSale ? 149 : 199;
      return route.fulfill({json: {key: "test", order: {orderId: "order_1", amount, amountPaise: amount * 100, currency: "INR"}}});
    }
    if (pathname === "/api/admin/settings/promotion") {
      if (request.method() === "PATCH") {
        if (refuse) return route.fulfill({status: 400, json: {message: "Check the highlighted fields.", errors: refuse}});
        const {enabled, ...body} = request.postDataJSON();
        saved.push({enabled, ...body});
        sale = {...body, state: enabled ? "live" : "off"};
      }
      return route.fulfill({json: {sale, regularPrices}});
    }
    if (pathname === "/api/admin/settings/promotion/end") {
      sale = {...sale, state: "off"};
      return route.fulfill({json: {sale, regularPrices}});
    }
    return route.abort();
  });
  await page.goto("http://localhost/");
  await page.addScriptTag({content: bundle.outputFiles[0].text});
  const show = (name, props = {}) => page.evaluate(([view, values]) => window.show(view, values), [name, props]);
  const button = (name) => page.getByRole("button", {name, exact: true});
  const dialog = page.getByRole("dialog");

  // The admin sets up a sale, saves a draft, starts it and ends it.
  await show("PricingSale");
  await page.getByText("No sale is running.").waitFor();
  await button("New Year").click();
  await button("7 days").click();
  await button("Start sale").click();
  await page.getByText("Enter a sale price for at least one plan.").waitFor();
  const price = page.getByLabel("Pro sale price in rupees");
  await price.fill("199");
  await button("Start sale").click();
  assert.equal(await dialog.count(), 0, "a sale price can't equal the regular price");
  await price.fill("149");
  await page.getByText("25% off").waitFor();
  await button("Save draft").click();
  await page.getByText("Draft saved.").waitFor();
  assert.equal(saved[0].enabled, false);
  await button("Start sale").click();
  await dialog.getByText("₹199 to ₹149 (25% off)").waitFor();
  assert.equal(saved.length, 1, "nothing is saved before the admin confirms");
  await dialog.getByRole("button", {name: "Start sale"}).click();
  await page.getByText("The sale is live.").waitFor();
  assert.deepEqual([saved[1].enabled, saved[1].proMonthlyPrice, saved[1].oneTimePrice, saved[1].startDate], [true, 149, null, null]);
  assert.ok(Math.abs(new Date(saved[1].endDate) - Date.now() - 7 * day) < day);
  assert.equal(await button("Save changes").count(), 0);
  refuse = {title: "Use another title."};
  await page.getByRole("textbox", {name: "Title"}).fill("Other");
  await button("Save changes").click();
  await dialog.getByRole("button", {name: "Save changes"}).click();
  await page.getByText("Use another title.").waitFor();
  await button("End sale now").click();
  await dialog.getByRole("button", {name: "End sale"}).click();
  await page.getByText("No sale is running.").waitFor();

  // The banner goes away by itself when the sale ends.
  await show("SaleBanner");
  await page.getByLabel("Current offer").waitFor();
  await page.getByLabel("Current offer").waitFor({state: "detached"});

  // A card claims a discount only when the server gives a lower price.
  await show("PricingTierCard", {tierKey: "pro", tierData: {monthly: {amount: 149, originalAmount: 199}}});
  await page.getByText("Save 25%").waitFor();
  await show("PricingTierCard", {tierKey: "pro", tierData: {monthly: {amount: 199}}});
  await page.getByText("₹199").waitFor();
  assert.equal(await page.getByText(/^Save/).count(), 0);
  await show("PricingTierCard", {tierKey: "one-time", tierData: {amount: 29, originalAmount: 49}});
  await page.getByText("Get 21-Day Pass (₹29)").waitFor();

  // A running Pro plan can be bought again early, and the pass isn't offered next to it.
  await show("PricingTierCard", {tierKey: "pro", tierData: {monthly: {amount: 199}}, isActivePlan: true, canAddTime: true});
  assert.equal(await button("Add Another Month").isEnabled(), true);
  await show("PricingTierCard", {tierKey: "pro", tierData: {monthly: {amount: 199}}, isActivePlan: true});
  assert.equal(await page.getByRole("button", {name: "Current Active Plan"}).isDisabled(), true);
  await show("PricingTierCard", {tierKey: "one-time", tierData: {amount: 49}, canAddTime: true});
  assert.equal(await button("Included in Pro").isDisabled(), true);

  // The home page shows the server's prices and features, and the regular price once the sale ends.
  await show("PricingSection");
  await page.getByText("Get 21-Day Pass (₹29)").waitFor();
  await page.getByText("₹149", {exact: true}).waitFor();
  await page.getByText("Listed by the server").waitFor();
  onSale = false;
  await page.getByText("Get 21-Day Pass (₹49)").waitFor();
  await page.getByText("₹199", {exact: true}).waitFor();
  assert.equal(await page.getByText(/^Save/).count(), 0);

  // A visitor who comes back to the tab sees a sale that started meanwhile, and a lost connection keeps the prices.
  const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  onSale = true;
  await comeBack();
  await page.getByText("₹149", {exact: true}).waitFor();
  onSale = false;
  await page.getByText("₹199", {exact: true}).waitFor();
  priceDown = true;
  const loads = priceLoads;
  await Promise.all([page.waitForResponse((response) => response.status() === 503), comeBack()]);
  assert.equal(priceLoads, loads + 1);
  await page.getByText("₹199", {exact: true}).waitFor();
  assert.equal(await button("Load the price again").count(), 0);

  // When the prices can't be loaded, no old or made-up price is shown.
  await show("PricingSection");
  await button("Load the price again").first().waitFor();
  assert.equal(await page.getByText(/₹[1-9]/).count(), 0);
  priceDown = false;
  await button("Load the price again").first().click();
  await page.getByText("Get 21-Day Pass (₹49)").waitFor();
  assert.equal(await button("Load the price again").count(), 0);
  onSale = true;

  // If the sale ends while checkout is open, the customer sees the new price before paying it.
  await page.evaluate(() => {
    document.body.insertAdjacentHTML("beforeend", '<i id="razorpay-checkout-js"></i>');
    window.opened = [];
    window.Razorpay = class {
      constructor({amount}) { this.amount = amount; }
      open() { window.opened.push(this.amount); }
      on() {}
    };
  });
  await show("PaymentModal", {tier: "pro", plan: "monthly"});
  await page.getByRole("button", {name: "Pay ₹149"}).waitFor();
  onSale = false;
  await page.getByRole("button", {name: "Pay ₹149"}).click();
  await page.getByText(/The price is now ₹199/).waitFor();
  assert.deepEqual(await page.evaluate(() => window.opened), []);
  await page.getByRole("button", {name: "Pay ₹199"}).click();
  await page.waitForFunction(() => window.opened.length === 1);
  assert.deepEqual(await page.evaluate(() => window.opened), [19900]);

  // Without a price there is nothing to pay yet, and the customer can load it again.
  priceDown = true;
  await show("PaymentModal", {tier: "pro", plan: "monthly"});
  await button("Load the price again").waitFor();
  assert.equal(await page.getByText("₹0").count(), 0);
  priceDown = false;
  await button("Load the price again").click();
  await page.getByRole("button", {name: "Pay ₹199"}).waitFor();
  assert.equal(await page.evaluate(() => window.opened.length), 1, "loading the price doesn't open checkout");

  // The same when the price changes and the new one can't be loaded.
  onSale = true;
  priceDown = true;
  await page.getByRole("button", {name: "Pay ₹199"}).click();
  await button("Load the price again").waitFor();
  assert.equal(await page.getByRole("button", {name: /^Pay/}).count(), 0);
  onSale = false;
  priceDown = false;
  await button("Load the price again").click();
  await page.getByRole("button", {name: "Pay ₹199"}).waitFor();
  assert.equal(await page.evaluate(() => window.opened.length), 1);

  // If Razorpay can't load, the customer can try again. The test page blocks its script.
  await page.evaluate(() => document.getElementById("razorpay-checkout-js").remove());
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.getByRole("button", {name: "Pay ₹199"}).click();
    await page.getByRole("button", {name: "Pay ₹199"}).waitFor();
  }
  assert.equal(await page.locator("#razorpay-checkout-js").count(), 0);
  assert.equal(await page.evaluate(() => window.opened.length), 1);
  console.log("PASS sale setup, confirmation, errors, banner end, card prices, home page prices, a price change, a missing price and a blocked Razorpay");
} finally {
  await browser.close();
}
