import mongoose from "mongoose";
import Institution from "../models/Institution.model.js";

// Dry run by default. Existing department ids, batches and student assignments are untouched.
const args = process.argv.slice(2);
if (args.some((arg) => !["--apply", "--dry-run"].includes(arg)) || (args.includes("--apply") && args.includes("--dry-run"))) {
  throw new Error("Usage: node --env-file=.env scripts/addEntcDepartment.js [--dry-run | --apply]");
}
const apply = args.includes("--apply");
const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
if (!uri) throw new Error("Set MONGODB_URI or MONGO_URI before running this script.");

const missingEntc = {
  departments: { $not: { $elemMatch: { $or: [
    { code: /^\s*(?:ENTC|E&TC)\s*$/i },
    { name: /^\s*Electronics\s*(?:and|&)\s*Telecommunications?\s*$/i },
  ] } } },
};

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  const count = await Institution.countDocuments(missingEntc);
  console.log(`${apply ? "Apply" : "Dry run"}: ${count} institution(s) need an Electronics and Telecommunication department.`);
  if (apply) {
    let changed = 0;
    for await (const institution of Institution.find(missingEntc).select("_id").lean().cursor()) {
      const result = await Institution.updateOne({ _id: institution._id, ...missingEntc }, {
        $push: { departments: { name: "Electronics and Telecommunication", code: "ENTC", type: "Engineering", isActive: true } },
      }, { runValidators: true });
      changed += result.modifiedCount;
    }
    console.log(`Added ENTC to ${changed} institution(s).`);
  }
} finally {
  await mongoose.disconnect();
}
