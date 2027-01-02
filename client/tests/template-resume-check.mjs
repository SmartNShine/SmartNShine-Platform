// Run with node tests/template-resume-check.mjs from client/ (server/ must be installed too).
// Prints a complete resume in every template and runs the free resume check on the PDF: our own resumes must pass it.
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {createServer} from "vite";
import {checkResumeFile} from "../../server/services/resumeCheck.service.js";

const resumeData = {
  name: "Asha Rao",
  contact: {email: "asha.rao@mail.test", phone: "+91 98765 43210", location: "Nanded", linkedin: "linkedin.com/in/asha", github: "github.com/asha"},
  summary: "Final-year mechanical engineering student who designs and tests small machine parts, looking for a design role in a product company.",
  skills: [{category: "Design", items: ["SolidWorks", "Ansys", "AutoCAD"]}, {category: "Code", items: ["Python", "MATLAB", "SQL"]}],
  education: [{institution: "SGGS Nanded", degree: "B.Tech", field: "Mechanical Engineering", startDate: "2023", endDate: "2027", gpa: "8.2"}],
  experience: [{
    title: "Design intern", company: "Kirloskar", location: "Pune", startDate: "Jun 2026", endDate: "Jul 2026",
    bullets: [
      "Prepared 24 drawings for brackets and checked them against the tolerance list used in the workshop",
      "Recorded defects on the assembly line and grouped them by cause for the weekly review",
    ],
  }],
  projects: [
    {name: "Bridge load model", technologies: ["SolidWorks", "Ansys"], bullets: [
      "Designed a steel footbridge and tested it for 12 load cases",
      "Cut the weight by 18% while keeping the same safety factor and wrote the full test report",
    ]},
    {name: "Water pump", technologies: ["Python"], bullets: [
      "Built a working hand pump with two classmates and measured the flow over 40 runs",
      "Presented the report to a panel of five professors at the college fair",
    ]},
  ],
  certifications: [{name: "NPTEL Finite Element Method", issuer: "NPTEL", date: "2026"}],
  achievements: ["Second place in the state level bridge design contest"],
  customSections: [],
};

const vite = await createServer({
  root: fileURLToPath(new URL("..", import.meta.url)),
  logLevel: "error",
  server: {middlewareMode: true, hmr: false},
  appType: "custom",
});
const browser = await chromium.launch({executablePath: process.env.TEST_CHROME_PATH});
try {
  const page = await browser.newPage();
  const templates = Object.entries(await vite.ssrLoadModule("/src/components/templates/index.js"));
  const problems = [];
  for (const [name, Template] of templates) {
    await page.setContent(`<body style="margin:0">${renderToStaticMarkup(createElement(Template, {resumeData}))}</body>`);
    const {readable, checks} = await checkResumeFile({buffer: await page.pdf({format: "A4", printBackground: true}), mimetype: "application/pdf"});
    if (!readable) problems.push(`${name}: no words found`);
    for (const {ok, title} of checks) if (!ok) problems.push(`${name}: ${title}`);
  }
  assert.deepEqual(problems, []);
  console.log(`All ${templates.length} templates pass the resume check.`);
} finally {
  await browser.close();
  await vite.close();
}
