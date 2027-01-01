import { PROMO_SOURCE } from "../config/plans.js";

function billingAnniversary(startedAt, months) {
  const date = new Date(startedAt);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const monthEnd = new Date(date);
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(startedAt.getUTCDate(), monthEnd.getUTCDate()));
  return date;
}

/** A paid plan runs until its end date. Cancelling it doesn't take away days already paid for. */
export function planIsRunning(subscription, now = new Date()) {
  if (subscription?.status === "cancelled") return subscription.endDate > now;
  return subscription?.status === "active" && (!subscription.endDate || subscription.endDate > now);
}

/** Pro that the customer has now and that didn't come free with a college offer. */
export const hasOwnPro = (subscription, now = new Date()) =>
  subscription?.tier === "pro" && subscription.source !== PROMO_SOURCE && planIsRunning(subscription, now);

/** The current month of a running Pro plan, counted from the day it started, or null. */
export function getProPeriod(user, now) {
  const subscription = user.subscription;
  if (subscription?.tier !== "pro" || !planIsRunning(subscription, now) ||
      (subscription.startDate && subscription.startDate > now)) {
    return null;
  }

  const startedAt = subscription.startDate || user.createdAt || now;
  let startsAt;
  let nextMonth;
  if (subscription.plan === "monthly") {
    // Match the monthly end dates used by checkout and renewal, including month-end rollover.
    startsAt = new Date(startedAt);
    nextMonth = new Date(startsAt);
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    while (nextMonth <= now) {
      startsAt = new Date(nextMonth);
      nextMonth.setMonth(nextMonth.getMonth() + 1);
    }
  } else {
    let months = (now.getUTCFullYear() - startedAt.getUTCFullYear()) * 12 +
      now.getUTCMonth() - startedAt.getUTCMonth();
    if (billingAnniversary(startedAt, months) > now) months -= 1;
    startsAt = billingAnniversary(startedAt, months);
    nextMonth = billingAnniversary(startedAt, months + 1);
  }
  const resetsAt = subscription.endDate && subscription.endDate < nextMonth
    ? subscription.endDate
    : nextMonth;
  return { startsAt, resetsAt };
}

/**
 * A college offer counts its monthly limits from the day it started, not from the 1st.
 * Otherwise a 15-day plan that runs over the 1st would get every limit twice.
 */
export const getPromoPeriod = (user, now) =>
  user.subscription?.source === PROMO_SOURCE ? getProPeriod(user, now) : null;
