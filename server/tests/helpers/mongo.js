import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import mongoose from "mongoose";

/**
 * A throwaway MongoDB replica set (transactions need one). Uses TEST_MONGODB_URI when set,
 * otherwise starts a local `mongod` in a temporary folder. Never reads MONGODB_URI, so
 * tests cannot reach the real database by accident.
 */
export const mongoUnavailable = process.env.TEST_MONGODB_URI || spawnSync("mongod", ["--version"]).status === 0
  ? false
  : "Install mongod or set TEST_MONGODB_URI to an isolated MongoDB replica set";

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer().once("error", reject).listen(0, "127.0.0.1", () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});

async function startLocal() {
  const directory = mkdtempSync(path.join(os.tmpdir(), "promo-mongo-"));
  const port = await freePort();
  const child = spawn("mongod", [
    "--replSet", "test", "--port", String(port), "--dbpath", directory, "--bind_ip", "127.0.0.1", "--nounixsocket",
  ], { stdio: "ignore" });
  const stop = async () => {
    const exited = new Promise((resolve) => child.once("exit", resolve));
    child.kill("SIGTERM");
    await exited;
    rmSync(directory, { recursive: true, force: true });
  };
  try {
    const direct = await mongoose.createConnection(`mongodb://127.0.0.1:${port}/?directConnection=true`, {
      serverSelectionTimeoutMS: 20000,
    }).asPromise();
    const admin = direct.db.admin();
    await admin.command({ replSetInitiate: { _id: "test", members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
    while (!(await admin.command({ hello: 1 })).isWritablePrimary) await sleep(100);
    await direct.close();
  } catch (error) {
    await stop();
    throw error;
  }
  return { uri: `mongodb://127.0.0.1:${port}/?replicaSet=test`, stop };
}

export async function connectTestDatabase(t) {
  const { uri, stop } = process.env.TEST_MONGODB_URI
    ? { uri: process.env.TEST_MONGODB_URI, stop: async () => {} }
    : await startLocal();
  t.after(async () => {
    try {
      if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    } finally {
      await stop();
    }
  });
  await mongoose.connect(uri, { dbName: `promo_test_${randomUUID().replaceAll("-", "")}`, serverSelectionTimeoutMS: 20000 });
}
