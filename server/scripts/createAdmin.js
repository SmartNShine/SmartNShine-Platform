/**
 * Create an admin, or make an existing account an admin and set its password.
 *
 *   ADMIN_EMAIL     the account's email
 *   ADMIN_PASSWORD  at least 12 characters
 *   ADMIN_NAME      optional, "Admin" for a new account
 *
 * Put them in server/.env, run `npm run create-admin`, then delete ADMIN_PASSWORD from the file.
 * Run it once for each admin. Never write a password in this file: the repository is public.
 */
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";

dotenv.config();

const MIN_PASSWORD_LENGTH = 12;

const userSchema = new mongoose.Schema({
  email: String,
  password: String,
  name: String,
  role: String,
  status: String,
  createdAt: Date,
  updatedAt: Date,
});

const User = mongoose.model("User", userSchema);

function readSettings() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim();

  if (!process.env.MONGODB_URI) throw new Error("Set MONGODB_URI.");
  if (!email || !password) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD.");
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Error("ADMIN_EMAIL isn't a valid email address.");
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`ADMIN_PASSWORD must have at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  return { email, password, name };
}

async function createAdmin() {
  const { email, password, name } = readSettings();
  await mongoose.connect(process.env.MONGODB_URI);

  const now = new Date();
  const existing = await User.findOne({ email });
  const admin = existing || new User({ email, name: "Admin", createdAt: now });
  admin.set({
    password: await bcrypt.hash(password, 10),
    role: "admin",
    status: "active",
    updatedAt: now,
    ...(name && { name }),
  });
  await admin.save();

  console.log(existing
    ? `✅ ${email} is an admin now, and its password was changed.`
    : `✅ Created the admin ${email}.`);
  console.log("Delete ADMIN_PASSWORD from your .env file now.");
}

try {
  await createAdmin();
} catch (error) {
  console.error("❌", error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
