/**
 * Lets each Razorpay payment pay for only one plan, enforced by a unique index.
 *
 *   npm run migrate:payments              look for payments used more than once, change nothing
 *   npm run migrate:payments -- --apply   add the index; refused while there are any
 *
 * No subscription is ever changed or deleted. To clear a duplicate, decide which record the
 * payment really paid for and remove `paymentId` from the others.
 */
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import Subscription, { RAZORPAY_PAYMENT_INDEX } from "../models/Subscription.model.js";

const describe = ({ _id, userId, status, startDate, endDate }) =>
  `    subscription ${_id}, user ${userId}, ${status}, ${startDate?.toISOString() ?? "?"} to ${endDate?.toISOString() ?? "?"}`;

export async function migrate({ apply = false, log = console.log } = {}) {
  const [keys, options] = RAZORPAY_PAYMENT_INDEX;
  const duplicates = await Subscription.aggregate([
    { $match: options.partialFilterExpression },
    { $sort: { createdAt: 1 } },
    { $group: { _id: "$paymentId", rows: { $push: "$$ROOT" } } },
    { $match: { "rows.1": { $exists: true } } },
  ]).allowDiskUse(true);
  log(`Payments used more than once: ${duplicates.length}`);
  for (const { _id, rows } of duplicates) log([`  ${_id}`, ...rows.map(describe)].join("\n"));

  // Only the removed /renew endpoint ever set lastBillingDate. It did not check payments, and
  // it overwrote the original payment id. createSubscription refuses those older payments.
  const renewed = await Subscription.find({ lastBillingDate: { $exists: true } }).lean();
  log(`Plans extended through the old /renew endpoint: ${renewed.length}`);
  for (const row of renewed) log(`  ${row.paymentId}: check this payment in Razorpay\n${describe(row)}`);

  if (duplicates.length && apply) {
    throw new Error(`${duplicates.length} payment${duplicates.length > 1 ? "s were" : " was"} used more than once, so the index was not added.`);
  }
  log(`${apply ? "Adding" : "Would add"} the unique index ${options.name} on ${Subscription.collection.name}`);
  if (apply) await Subscription.collection.createIndex(keys, options);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const flags = process.argv.slice(2);
  const unknown = flags.filter((flag) => flag !== "--apply");
  if (unknown.length) {
    console.error(`Unknown option: ${unknown.join(", ")}`);
    process.exit(1);
  }
  const apply = flags.includes("--apply");
  try {
    // Same database choice as server.js.
    const uri = process.env.MONGODB_URI_STANDARD?.trim() || process.env.MONGODB_URI;
    if (!uri) throw new Error("MONGODB_URI is not set.");
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 30000, family: 4, autoIndex: false, autoCreate: false });
    console.log(`Database: ${mongoose.connection.name}`);
    await migrate({ apply });
    console.log(apply ? "Done." : "Nothing was changed. Add --apply to do it.");
  } catch (error) {
    console.error(`Migration stopped: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
