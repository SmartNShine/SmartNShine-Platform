// Server catalog is authoritative. The generated snapshot keeps client-only
// deployments and offline form controls independent of the server filesystem.
import { readFile, writeFile } from "node:fs/promises";
const source = new URL("../server/config/careerDomains.json", import.meta.url);
const target = new URL("../client/src/data/careerDomains.generated.json", import.meta.url);
await writeFile(target, await readFile(source));
console.log("Updated client career domain catalog from server/config/careerDomains.json");
