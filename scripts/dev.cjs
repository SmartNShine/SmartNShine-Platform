const { delimiter, join } = require("node:path");
const concurrently = require("concurrently");

// Concurrently looks up cmd.exe on PATH, even when ComSpec points to it.
if (process.platform === "win32" && process.env.SystemRoot) {
  const system32 = join(process.env.SystemRoot, "System32");
  process.env.PATH = [system32, process.env.PATH].filter(Boolean).join(delimiter);
}

const { result } = concurrently(["npm run server", "npm run client"]);
result.catch(() => {
  process.exitCode = 1;
});
