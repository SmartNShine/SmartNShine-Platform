export const formatRupees = (amount) =>
  new Intl.NumberFormat("en-IN", {style: "currency", currency: "INR", maximumFractionDigits: 0}).format(amount);

/** Rounded down, so a sale never claims more than it gives. */
export const percentOff = (price, regularPrice) =>
  price < regularPrice ? Math.floor(((regularPrice - price) * 100) / regularPrice) : 0;

/**
 * What a plan costs now and normally, from the pricing API's data for its tier.
 * Pro keeps a price for each plan length; the other tiers have a single one.
 */
export function planPrice(tierData, plan) {
  const price = tierData?.[plan]?.amount !== undefined ? tierData[plan] : tierData;
  const amount = price?.amount ?? 0;
  const regular = Math.max(price?.originalAmount ?? amount, amount);
  return {amount, regular, onSale: amount < regular, off: percentOff(amount, regular)};
}
