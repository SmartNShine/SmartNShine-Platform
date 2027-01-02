// Run with node tests/template-technologies.mjs from client/. Prints a resume in every template and checks the project tools.
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {createServer} from "vite";

const vite = await createServer({
  root: fileURLToPath(new URL("..", import.meta.url)),
  logLevel: "error",
  server: {middlewareMode: true, hmr: false},
  appType: "custom",
});

const resume = (technologies) => ({
  name: "Asha Rao", contact: {email: "asha@mail.test"}, summary: "", skills: [], education: [], experience: [],
  certifications: [], achievements: [], customSections: [], sectionOrder: ["projects"],
  projects: [{name: "Bridge model", technologies, bullets: ["Tested the load"]}],
});
/** The words on the page, with each element's text kept apart. */
const text = (Template, technologies) =>
  renderToStaticMarkup(createElement(Template, {resumeData: resume(technologies)}))
    .replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, "\n").replace(/&[a-z#0-9]+;/gi, " ");

try {
  const templates = Object.entries(await vite.ssrLoadModule("/src/components/templates/index.js"));
  assert.equal(templates.length, 16);
  const problems = [];
  for (const [name, Template] of templates) {
    const none = text(Template, undefined);
    if (!none.includes("Tested the load")) problems.push(`${name}: the project is missing`);
    for (const tools of [["SolidWorks", "Ansys"], "SolidWorks, Ansys"]) {
      const shown = text(Template, tools);
      if (!/SolidWorks/.test(shown) || !/Ansys/.test(shown)) problems.push(`${name}: a tool is missing`);
      if (/SolidWorksAnsys/.test(shown)) problems.push(`${name}: tools run together`);
    }
    for (const empty of [[], [""], ""]) {
      if (text(Template, empty) !== none) problems.push(`${name}: an empty line for ${JSON.stringify(empty)}`);
    }
  }
  assert.deepEqual(problems, []);
  console.log(`All ${templates.length} templates keep project tools apart, and show nothing when there are none.`);
} finally {
  await vite.close();
}
