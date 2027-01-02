// Runs after `vite build`. Writes the HTML each address is served with, so search engines see the
// right title, canonical address and text before any JavaScript runs:
//   dist/index.html     the home page
//   dist/<route>.html   every public page listed below
//   dist/app.html       every other address (sign-in, dashboard, /u/<name>, unknown pages). It has no
//                       canonical address; without this, all of them claimed to be the home page.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {build} from "vite";
import {CONTENT_PAGES, FEATURE_PAGES, SITE, featurePageSchema} from "./src/content/featurePages.js";
import {PUBLIC_PAGES} from "./src/content/publicPages.js";

const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "dist");
const indexHtmlPath = path.join(distDir, "index.html");

if (!fs.existsSync(indexHtmlPath)) {
  console.error("prerender-seo: index.html not found in dist. Run vite build first.");
  process.exit(1);
}

const template = fs.readFileSync(indexHtmlPath, "utf-8");
const additionalMetadata = JSON.parse(
  fs.readFileSync(new URL("./src/utils/publicSeoRoutes.json", import.meta.url), "utf-8")
);

const pages = [
  ...CONTENT_PAGES,
  ...PUBLIC_PAGES,
  ...Object.entries(additionalMetadata).map(([pathname, metadata]) => ({path: pathname, ...metadata})),
];

const escapeHtml = (text) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/** Swaps one part of the template, and stops the build if index.html no longer has it. */
function swap(html, pattern, replacement) {
  if (!pattern.test(html)) throw new Error(`prerender-seo: index.html has nothing matching ${pattern}`);
  return html.replace(pattern, () => replacement);
}

const metaPattern = (name) => new RegExp(`<meta\\s+data-rh="true"\\s+${name}\\s+content="[^"]*"\\s*/?>`);
const TITLE = /<title data-rh="true">[\s\S]*?<\/title>/;
const CANONICAL = /<link\s+data-rh="true"\s+rel="canonical"\s+href="[^"]*"\s*\/?>/;
const SCHEMA = /<script type="application\/ld\+json">[\s\S]*?<\/script>/;
const ROOT = /<div id="root"><\/div>/;
const NOSCRIPT = /<noscript>SmartNShine needs JavaScript[\s\S]*?<\/noscript>/;

const siteLinks = `<nav aria-label="SmartNShine"><a href="/">SmartNShine home</a> · ${[
  ...CONTENT_PAGES.map(({path: to, name}) => [to, name]),
  ["/templates", "Resume templates"],
  ["/pricing", "Pricing"],
].map(([to, name]) => `<a href="${to}">${escapeHtml(name)}</a>`).join(" · ")}</nav>`;

function pageHtml(page) {
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const url = `${SITE}${page.path}`;
  const text = `<h1>${escapeHtml(page.title.replace(/ \| SmartNShine$/, ""))}</h1>\n<p>${description}</p>`;

  let html = swap(template, TITLE, `<title data-rh="true">${title}</title>`);
  for (const name of ['name="title"', 'property="og:title"', 'name="twitter:title"']) {
    html = swap(html, metaPattern(name), `<meta data-rh="true" ${name} content="${title}" />`);
  }
  for (const name of ['name="description"', 'property="og:description"', 'name="twitter:description"']) {
    html = swap(html, metaPattern(name), `<meta data-rh="true" ${name} content="${description}" />`);
  }
  for (const name of ['property="og:url"', 'name="twitter:url"']) {
    html = swap(html, metaPattern(name), `<meta data-rh="true" ${name} content="${url}" />`);
  }
  html = swap(html, CANONICAL, `<link data-rh="true" rel="canonical" href="${url}" />`);
  // data-rh lets the page's own SEO component replace this copy instead of adding a second one.
  html = swap(html, SCHEMA, page.faqs
    ? `<script data-rh="true" type="application/ld+json">${JSON.stringify(featurePageSchema(page)).replace(/</g, "\\u003c")}</script>`
    : "");
  // Product pages and guides are built whole, so they show before the code has loaded. main.jsx reads data-page.
  if (page.faqs) {
    return swap(html, ROOT, `<div id="root" data-page="${page.path}">${contentPage(page.path)}</div>`)
      .replace("</head>", () => `  <link rel="modulepreload" crossorigin href="/assets/${featureChunk}" />\n  </head>`);
  }
  return swap(html, ROOT, `<div id="root"><main style="max-width:56rem;margin:3rem auto;padding:0 1rem">
${text}
${siteLinks}
</main></div>`);
}

// Real pages drawn ahead of time, so they show before the code has loaded.
const serverDir = path.join(distDir, "..", "node_modules", ".prerender");
await build({
  logLevel: "error",
  ssr: {noExternal: true},
  build: {ssr: "src/prerender/builtPages.jsx", outDir: serverDir, emptyOutDir: true, copyPublicDir: false},
});
globalThis.localStorage = {getItem: () => null, setItem() {}, removeItem() {}}; // A first-time visitor.
const {contentPage, firstScreen} = await import(pathToFileURL(path.join(serverDir, "builtPages.js")));
const featureChunk = fs.readdirSync(path.join(distDir, "assets")).find((name) => /^FeaturePage-.*\.js$/.test(name));
if (!featureChunk) throw new Error("prerender-seo: the FeaturePage code is missing from dist/assets");

for (const page of pages) {
  const html = pageHtml(page);
  const file = path.join(distDir, `${page.path.slice(1)}.html`);
  const folder = path.join(distDir, page.path.slice(1));
  fs.mkdirSync(folder, {recursive: true});
  fs.writeFileSync(file, html, "utf-8");
  fs.writeFileSync(path.join(folder, "index.html"), html, "utf-8");
}

const appHtml = [CANONICAL, metaPattern('property="og:url"'), metaPattern('name="twitter:url"'), SCHEMA]
  .reduce((html, pattern) => swap(html, pattern, ""), template);
fs.writeFileSync(path.join(distDir, "app.html"), appHtml, "utf-8");

// The home page gets its real first screen.
const homeHtml = swap(template, ROOT, `<div id="root">${firstScreen()}</div>`).replace(
  "</head>",
  `  <link rel="preload" as="image" href="/hero-resumes/silicon-valley-480.webp" media="(max-width: 639px)" />\n  </head>`
);

// The rest of its words are for readers without JavaScript.
fs.writeFileSync(indexHtmlPath, swap(homeHtml, NOSCRIPT, `<noscript><main>
<h2>SmartNShine: resumes, portfolios and AI mock interviews</h2>
<p>SmartNShine helps students and job seekers get ready for a job application: build an ATS-friendly resume, check it against a job post, publish a portfolio website and practise the interview out loud.</p>
${FEATURE_PAGES.map((page) => `<h2><a href="${page.path}">${escapeHtml(page.name)}</a></h2><p>${escapeHtml(page.description)}</p>`).join("\n")}
${siteLinks}
</main></noscript>`), "utf-8");

console.log(`prerender-seo: wrote the home page, ${pages.length} public pages and app.html.`);
