import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { connectTestDatabase, mongoUnavailable } from "./helpers/mongo.js";
import PromoCampaign from "../models/PromoCampaign.model.js";
import PromoRedemption from "../models/PromoRedemption.model.js";
import { migrate } from "../scripts/migratePromoCampaigns.js";

mongoose.set("autoIndex", false);
mongoose.set("autoCreate", false);

test("the campaign migration previews, applies, repeats and undoes safely", { skip: mongoUnavailable }, async (t) => {
  await connectTestDatabase(t);
  const log = () => {};
  const names = async () => (await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray())
    .map(({ name }) => name).filter((name) => name.startsWith("promo")).sort();

  await migrate({ sggs: true, log });
  assert.deepEqual(await names(), [], "a preview changes nothing");

  await migrate({ apply: true, sggs: true, log });
  await PromoCampaign.updateOne({ slug: "sggs" }, { maxRedemptions: 120 });
  await migrate({ apply: true, sggs: true, log });
  assert.equal((await names()).length, 5);
  const campaign = await PromoCampaign.findOne({ slug: "sggs" });
  assert.equal(campaign.status, "draft", "never opened by the migration");
  assert.equal(campaign.maxRedemptions, 120, "running it again keeps an admin's changes");
  const unique = (await PromoRedemption.collection.indexes()).filter((index) => index.unique);
  assert.equal(unique.length, 4);

  const id = () => new mongoose.Types.ObjectId();
  await PromoRedemption.create({
    campaignId: campaign._id, invitationId: id(), userId: id(), subscriptionId: id(), email: "a@sggs.ac.in", googleSub: "a", seatNumber: 1,
  });
  await assert.rejects(migrate({ undo: true, apply: true, log }), /claimed an offer/);
  assert.equal((await names()).length, 5);

  await PromoRedemption.deleteMany({});
  await migrate({ undo: true, log });
  assert.equal((await names()).length, 5, "a preview changes nothing");
  await migrate({ undo: true, apply: true, log });
  assert.deepEqual(await names(), []);
});
