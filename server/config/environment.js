import dotenv from "dotenv";
import path from "node:path";
import {fileURLToPath} from "node:url";

const serverDirectory = fileURLToPath(new URL("../", import.meta.url));

// Deployment settings take priority over local files by default.
const {parsed} = dotenv.config({path: path.join(serverDirectory, ".env")});
dotenv.config();

// The development server uses the key configured in server/.env when present.
const localOpenAIKey = parsed?.OPENAI_API_KEY?.trim();
if (process.env.NODE_ENV === "development" && localOpenAIKey) {
  process.env.OPENAI_API_KEY = localOpenAIKey;
}
