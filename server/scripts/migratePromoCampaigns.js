/**
 * Prepares the database for college campaigns.
 *
 *   npm run migrate:promo                    show what would change, change nothing
 *   npm run migrate:promo -- --apply         create the collections and indexes
 *   npm run migrate:promo -- --apply --sggs  also add the SGGS campaign as a draft
 *   npm run migrate:promo -- --down          show what undoing would remove
 *   npm run migrate:promo -- --down --apply  undo; refused once a student has claimed
 *
 * Existing users, subscriptions and resumes are not changed: the new fields are optional.
 */
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import PromoAuthTransaction from "../models/PromoAuthTransaction.model.js";
import PromoCampaign from "../models/PromoCampaign.model.js";
import PromoEvent from "../models/PromoEvent.model.js";
import PromoInvitation from "../models/PromoInvitation.model.js";
import PromoRedemption from "../models/PromoRedemption.model.js";
import Subscription from "../models/Subscription.model.js";

const COLLECTIONS = [PromoCampaign, PromoInvitation, PromoRedemption, PromoAuthTransaction, PromoEvent];
const PLAN_INDEX = { campaignId: 1, endDate: 1 };

const SGGS = {
  name: "SGGS Exclusive Student Offer",
  slug: "sggs",
  institutionName: "SGGS Institute",
  institutionShortName: "SGGS",
  allowedDomains: ["sggs.ac.in"],
  durationDays: 15,
  maxRedemptions: 100,
  status: "draft",
};

async function up({ apply, sggs, log }) {
  for (const model of COLLECTIONS) {
    log(`${apply ? "Creating" : "Would create"} ${model.collection.name} with its indexes`);
    if (!apply) continue;
    await model.createCollection();
    await model.createIndexes();
  }
  log(`${apply ? "Creating" : "Would create"} an index on ${Subscription.collection.name}`);
  if (apply) await Subscription.collection.createIndex(PLAN_INDEX, { sparse: true });

  if (!sggs) return;
  if (await PromoCampaign.exists({ slug: SGGS.slug })) return log("The SGGS campaign is already there, so it is left as it is");
  if (apply) await PromoCampaign.create(SGGS);
  log(`${apply ? "Added" : "Would add"} the SGGS campaign as a draft. Review it in Admin > Promotional campaigns, then activate it`);
}

async function down({ apply, log }) {
  const claimed = await PromoRedemption.estimatedDocumentCount();
  if (claimed) {
    throw new Error(`${claimed} students have claimed an offer. Undoing would delete those records, so nothing was removed.`);
  }
  const existing = new Set((await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray()).map(({ name }) => name));
  for (const model of COLLECTIONS.filter(({ collection }) => existing.has(collection.name))) {
    log(`${apply ? "Removing" : "Would remove"} ${model.collection.name} (${await model.countDocuments()} records)`);
    if (apply) await model.collection.drop();
  }
  const indexes = existing.has(Subscription.collection.name) ? await Subscription.collection.indexes() : [];
  const index = indexes.find(({ key }) => JSON.stringify(key) === JSON.stringify(PLAN_INDEX));
  if (index) {
    log(`${apply ? "Removing" : "Would remove"} index ${index.name} on ${Subscription.collection.name}`);
    if (apply) await Subscription.collection.dropIndex(index.name);
  }
}

export const migrate = ({ undo = false, apply = false, sggs = false, log = console.log } = {}) =>
  undo ? down({ apply, log }) : up({ apply, sggs, log });

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const flags = new Set(process.argv.slice(2));
  const unknown = [...flags].filter((flag) => !["--apply", "--sggs", "--down"].includes(flag));
  if (unknown.length) {
    console.error(`Unknown option: ${unknown.join(", ")}`);
    process.exit(1);
  }
  try {
    // Same database choice as server.js.
    const uri = process.env.MONGODB_URI_STANDARD?.trim() || process.env.MONGODB_URI;
    if (!uri) throw new Error("MONGODB_URI is not set.");
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 30000, family: 4, autoIndex: false, autoCreate: false });
    console.log(`Database: ${mongoose.connection.name}`);
    await migrate({ undo: flags.has("--down"), apply: flags.has("--apply"), sggs: flags.has("--sggs") });
    console.log(flags.has("--apply") ? "Done." : "Nothing was changed. Add --apply to do it.");
  } catch (error) {
    console.error(`Migration stopped: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
