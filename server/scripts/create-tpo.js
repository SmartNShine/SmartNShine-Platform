import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";
import dns from "node:dns";
import { fileURLToPath } from "url";

try {
  dns.setServers(["8.8.8.8", "8.8.4.4"]);
} catch {}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, "../.env") });

import Institution from "../models/Institution.model.js";
import User from "../models/User.model.js";
import TPO from "../models/TPO.model.js";
import { parseStudentLimit } from "../utils/institutionStudentLimit.js";

const MIN_PASSWORD_LENGTH = 12;

async function main() {
  const studentLimit = parseStudentLimit(
    process.argv.find((arg) => arg.startsWith("--student-limit="))?.slice("--student-limit=".length),
  );
  const args = process.argv.slice(2);
  const emailArg = args
    .find((a) => a.startsWith("--email="))
    ?.split("=")[1]
    ?.trim();
  const instArg = args
    .find((a) => a.startsWith("--college="))
    ?.split("=")[1]
    ?.trim();
  const nameArg = args
    .find((a) => a.startsWith("--name="))
    ?.split("=")[1]
    ?.trim();
  const passwordArg = args
    .find((a) => a.startsWith("--password="))
    ?.slice("--password=".length);

  console.log("==================================================");
  console.log("🏫 SmartNShine - TPO Access & Onboarding Provisioner");
  console.log("==================================================");

  if (!emailArg) {
    console.log("\nUsage:");
    console.log(
      '  node scripts/create-tpo.js --email=tpo@college.edu [--college="College Name"] [--student-limit=500] [--name="TPO Name"] [--password="<at least 12 characters>"]\n',
    );
    console.log("Examples:");
    console.log("  1. Promote existing user, who keeps their password:");
    console.log(
      "     node scripts/create-tpo.js --email=existing.user@gmail.com\n",
    );
    console.log("  2. Create brand new TPO and verified College:");
    console.log(
      '     node scripts/create-tpo.js --email=placement@nit.edu --student-limit=500 --college="National Institute of Technology" --name="Dr. Sharma" --password="<at least 12 characters>"\n',
    );
    console.log("  3. Give a TPO a new password:");
    console.log(
      '     node scripts/create-tpo.js --email=placement@nit.edu --password="<at least 12 characters>"\n',
    );
    process.exit(1);
  }

  if (passwordArg !== undefined && passwordArg.length < MIN_PASSWORD_LENGTH) {
    console.error(`❌ --password must have at least ${MIN_PASSWORD_LENGTH} characters.`);
    process.exit(1);
  }

  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("✅ Connected to MongoDB");

    const email = emailArg.toLowerCase();
    let user = await User.findOne({ email });
    let tpo = await TPO.findOne({ email });

    // Checked before anything is saved. There is no default: this file is public.
    if (!tpo && !user?.password && !passwordArg) {
      throw new Error(`This account has no password yet. Add --password with at least ${MIN_PASSWORD_LENGTH} characters.`);
    }

    // 1. Resolve or Create Institution
    const collegeName =
      instArg ||
      (user
        ? `${user.name}'s Institute of Technology`
        : "Apex Institute of Technology");
    // Without --college, an existing TPO stays at their own campus.
    let institution =
      (!instArg && tpo && (await Institution.findById(tpo.institutionId))) ||
      (await Institution.findOne({ name: collegeName }));

    if (!institution) {
      if (!studentLimit) {
        throw new Error("New campuses require --student-limit=<number> between 1 and 500000.");
      }
      institution = new Institution({
        studentLimit,
        name: collegeName,
        shortName: collegeName
          .split(" ")
          .map((w) => w[0])
          .join("")
          .slice(0, 6)
          .toUpperCase(),
        contactEmail: email,
        status: "active",
        departments: [
          { name: "Computer Science & Engineering", code: "CSE" },
          { name: "Information Technology", code: "IT" },
          { name: "Electronics & Communication", code: "ECE" },
          { name: "Mechanical Engineering", code: "MECH" },
        ],
        batches: [
          { name: "2021-2025", startYear: 2021, endYear: 2025 },
          { name: "2022-2026", startYear: 2022, endYear: 2026 },
          { name: "2023-2027", startYear: 2023, endYear: 2027 },
          { name: "2024-2028", startYear: 2024, endYear: 2028 },
        ],
        settings: {
          allowStudentSelfLink: true,
          requireStudentConsent: true,
          readinessWeights: {
            resume: 30,
            interview: 40,
            technical: 20,
            engagement: 10,
          },
        },
      });
      await institution.save();
      console.log(
        `🏛️ Created and verified Institution: "${institution.name}" (_id: ${institution._id})`,
      );
    } else {
      institution.status = "active";
      await institution.save();
      console.log(
        `🏛️ Using verified Institution: "${institution.name}" (_id: ${institution._id})`,
      );
    }

    // 2. Resolve or Create in dedicated TPO collection
    if (tpo) {
      tpo.institutionId = institution._id;
      tpo.isPrimary = true;
      tpo.status = "active";
      if (nameArg) tpo.name = nameArg.trim();
      if (passwordArg) {
        tpo.password = passwordArg; // Will trigger pre-save bcrypt hash
      }
      await tpo.save();
      console.log(
        `👤 Updated existing TPO account "${tpo.name}" (${tpo.email}) in dedicated TPO collection!`,
      );
    } else if (user) {
      // Migrate from legacy User model to TPO model
      tpo = new TPO({
        name: nameArg || user.name,
        email: user.email,
        password: passwordArg || user.password,
        role: "tpo",
        institutionId: institution._id,
        designation: user.tpoProfile?.designation || "Head of Training & Placement",
        phone: user.tpoProfile?.phone || "",
        isPrimary: true,
        status: "active",
      });

      if (passwordArg) {
        await tpo.save();
      } else {
        // Already a hash, so skip the hook that would hash it again.
        await TPO.collection.insertOne(tpo.toObject());
      }

      // Remove from User collection so User is clean for students
      await User.findByIdAndDelete(user._id);
      console.log(
        `👤 Migrated user "${tpo.name}" (${tpo.email}) from User to dedicated TPO collection!`,
      );
    } else {
      tpo = new TPO({
        name: nameArg || email.split("@")[0],
        email,
        password: passwordArg,
        role: "tpo",
        institutionId: institution._id,
        designation: "Head of Training & Placement",
        isPrimary: true,
        status: "active",
      });
      await tpo.save();
      console.log(
        `👤 Created new dedicated TPO account for "${tpo.name}" (${tpo.email})`,
      );
    }

    console.log("\n==================================================");
    console.log("🎉 TPO ACCESS READY!");
    console.log(
      `URL: http://localhost:5173/tpo/login (or https://smartnshine.app/tpo/login)`,
    );
    console.log(`Email: ${tpo.email}`);
    console.log(`Role: ${tpo.role}`);
    console.log(
      `Institution: ${institution.name} (Status: ${institution.status})`,
    );
    console.log("==================================================\n");

    process.exit(0);
  } catch (err) {
    console.error("❌ Failed to provision TPO access:", err.message);
    process.exit(1);
  }
}

main();
