import { REGULAR_PRICES } from "../config/plans.js";

/** The admin's limited-time sale: which prices it changes, when it runs and what visitors see of it. */

export const SALE_THEMES = ["new-year", "rakhi-festive", "gold-luxury", "crimson-festive", "vibrant-indigo"];

const DISCOUNTS = [
  { field: "proMonthlyPrice", tier: "pro", name: "Pro", regularPrice: REGULAR_PRICES.proMonthly },
  { field: "oneTimePrice", tier: "one-time", name: "21-day pass", regularPrice: REGULAR_PRICES.oneTime },
];

/** A stored price only counts as a sale price when it really is lower than the regular one. */
const lowerPrice = (price, regularPrice) =>
  Number.isInteger(price) && price >= 1 && price < regularPrice ? price : null;

/** "off", "scheduled", "live" or "ended". A sale without an end date never runs. */
export function saleState(sale, now = Date.now()) {
  if (!sale?.enabled) return "off";
  if (!sale.endDate || new Date(sale.endDate).getTime() <= now) return "ended";
  return sale.startDate && new Date(sale.startDate).getTime() > now ? "scheduled" : "live";
}

/** The plans on sale right now, as `{ tier, name, price, regularPrice }`. Empty when no sale is running. */
export function saleOffers(sale, now) {
  if (saleState(sale, now) !== "live") return [];
  return DISCOUNTS
    .map(({ field, ...plan }) => ({ ...plan, price: lowerPrice(sale[field], plan.regularPrice) }))
    .filter(({ price }) => price !== null);
}

/** What the banner needs, or null when no sale is running. */
export function publicSale(sale, now) {
  const offers = saleOffers(sale, now);
  if (!offers.length) return null;
  const { title, badgeText, ctaText, theme, endDate } = sale;
  return { title, badgeText, ctaText, theme, endDate, offers };
}

/** The stored sale as the admin form shows it. */
export function adminSale(sale, now) {
  const { title = "", badgeText = "", ctaText = "", theme, startDate = null, endDate = null } = sale ?? {};
  return {
    title, badgeText, ctaText, theme, startDate, endDate,
    state: saleState(sale, now),
    ...Object.fromEntries(DISCOUNTS.map(({ field, regularPrice }) => [field, lowerPrice(sale?.[field], regularPrice)])),
  };
}

const parseDate = (value) => {
  const date = typeof value === "string" ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : undefined;
};

/** Check the admin's form. Returns `{ errors }`, by field, or `{ value }` ready to store. */
export function validateSale(body, now = Date.now()) {
  const errors = {};
  const value = { enabled: body?.enabled === true };

  for (const [field, label, max, required] of [
    ["title", "a title", 60, true], ["badgeText", "a label", 24, false], ["ctaText", "the button text", 24, true],
  ]) {
    const text = typeof body?.[field] === "string" ? body[field].trim() : "";
    if (required && !text) errors[field] = `Enter ${label}.`;
    else if (text.length > max) errors[field] = `Use ${max} characters or fewer.`;
    value[field] = text;
  }

  value.theme = body?.theme;
  if (!SALE_THEMES.includes(value.theme)) errors.theme = "Choose a banner colour.";

  for (const { field, regularPrice } of DISCOUNTS) {
    const price = body?.[field] ?? null;
    if (price !== null && lowerPrice(price, regularPrice) === null) {
      errors[field] = `Enter whole rupees from ₹1 to ₹${regularPrice - 1}, or leave it empty.`;
    }
    value[field] = price;
  }
  if (DISCOUNTS.every(({ field }) => value[field] === null)) {
    errors.proMonthlyPrice = "Enter a sale price for at least one plan.";
  }

  value.startDate = body?.startDate ? parseDate(body.startDate) : null;
  if (value.startDate === undefined) errors.startDate = "Enter a valid start.";
  value.endDate = parseDate(body?.endDate);
  if (!value.endDate) errors.endDate = "Choose when the sale ends.";
  else if (value.endDate.getTime() <= now) errors.endDate = "Choose an end in the future.";
  else if (value.startDate && value.endDate <= value.startDate) errors.endDate = "The end must be after the start.";

  return Object.keys(errors).length ? { errors } : { value };
}
