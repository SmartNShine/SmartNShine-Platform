// Checks what search engines are served. Run from client/ after a build:
//   npm run build && node tests/search-pages.mjs
import assert from "node:assert/strict";
import {existsSync, readFileSync, readdirSync} from "node:fs";
import {CONTENT_PAGES, SITE} from "../src/content/featurePages.js";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const hosting = JSON.parse(read("vercel.json"));
const canonicalOf = (html) => /rel="canonical"\s+href="([^"]*)"/.exec(html)?.[1];
const titleOf = (html) => /<title data-rh="true">([\s\S]*?)<\/title>/.exec(html)[1].trim();

// Every address in the sitemap is a real page that names itself, with its own title and text.
const listed = [...read("public/sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
const titles = new Set();
for (const url of listed) {
  const path = url.slice(SITE.length);
  const file = path === "/" ? "index.html" : `${path.slice(1)}.html`;
  const html = read(`dist/${file}`);
  assert.equal(canonicalOf(html), url, `${path} must name itself as the canonical address`);
  assert.ok(!titles.has(titleOf(html)), `${path} repeats another page's title`);
  assert.equal([...html.matchAll(/<h1[ >]/g)].length, 1, `${path} needs one main heading`);
  assert.ok(!/content="noindex/.test(html), `${path} must not be hidden from search`);
  titles.add(titleOf(html));
  if (path !== "/") {
    assert.ok(hosting.rewrites.some(({source, destination}) => source === path && destination === `/${file}`),
      `vercel.json must serve ${path} from ${file}`);
  }
}

// Product pages and guides carry all their words, and structured data that parses.
for (const page of CONTENT_PAGES) {
  assert.ok(listed.includes(`${SITE}${page.path}`), `${page.path} is missing from the sitemap`);
  assert.ok(page.title.length <= 60, `${page.path} title is cut off in results (${page.title.length} characters)`);
  assert.ok(page.description.length <= 160, `${page.path} description is cut off (${page.description.length} characters)`);
  const html = read(`dist/${page.path.slice(1)}.html`);
  assert.ok(html.includes(`<div id="root" data-page="${page.path}">`), `${page.path} must arrive already drawn`);
  for (const {question} of page.faqs) {
    assert.ok(html.includes(`<h3>${question.replaceAll('"', "&quot;")}`), `${page.path} is missing "${question}"`);
  }
  for (const {to} of [page.cta, page.secondary]) {
    if (to.startsWith("/guides/")) assert.ok(CONTENT_PAGES.some(({path}) => path === to), `${page.path} links to ${to}, which does not exist`);
  }
  JSON.parse(/<script data-rh="true" type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
}

// Any other address must not claim to be the home page.
assert.equal(hosting.rewrites.at(-1).destination, "/app.html");
assert.equal(canonicalOf(read("dist/app.html")), undefined, "app.html must not name a canonical address");

// Ratings nobody gave break Google's rules and can get the whole site penalised.
const files = (folder) => readdirSync(new URL(`../${folder}`, import.meta.url), {recursive: true})
  .filter((name) => /\.(jsx?|html)$/.test(name)).map((name) => `${folder}/${name}`);
for (const file of ["index.html", ...files("src")]) {
  assert.ok(!/aggregateRating|ratingCount|reviewCount/.test(read(file)), `${file} has a made-up rating`);
}
assert.ok(existsSync(new URL("../public/orb-logo.png", import.meta.url)), "the logo in the structured data is missing");
console.log(`PASS: ${listed.length} pages are ready for search`);
