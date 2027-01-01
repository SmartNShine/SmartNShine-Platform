// Takes the pictures for the home page's moving resumes. Run from client/ after changing a template
// or the sample data, and commit the result:
//   node scripts/hero-resumes/capture.mjs
import {existsSync, mkdirSync, writeFileSync} from "node:fs";
import {chromium} from "playwright";
import {createServer} from "vite";

const WIDTHS = [480, 860];
const folder = new URL("../../public/hero-resumes/", import.meta.url);
mkdirSync(folder, {recursive: true});

const server = await createServer({server: {port: 4320, strictPort: true, hmr: false}, logLevel: "error"});
await server.listen();
const browser = await chromium.launch(existsSync(chromium.executablePath()) ? {} : {channel: "chrome"});
const page = await browser.newPage({viewport: {width: 794, height: 1123}, deviceScaleFactor: 2});
const address = "http://localhost:4320/scripts/hero-resumes/index.html";

/** Shrinks a screenshot and saves it as WebP, using the browser so no image package is needed. */
const shrink = (png, width) => page.evaluate(async ([source, width]) => {
  const picture = await createImageBitmap(await (await fetch(source)).blob());
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round((width * picture.height) / picture.width);
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/webp", 0.72).split(",")[1];
}, [`data:image/png;base64,${png.toString("base64")}`, width]);

try {
  await page.goto(address);
  await page.waitForFunction(() => window.sampleNames);
  for (const name of await page.evaluate(() => window.sampleNames)) {
    await page.goto(`${address}?name=${name}`);
    await page.waitForSelector("#root h1, #root h2");
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    const png = await page.screenshot();
    for (const width of WIDTHS) {
      writeFileSync(new URL(`${name}-${width}.webp`, folder), Buffer.from(await shrink(png, width), "base64"));
    }
    console.log(name);
  }
} finally {
  await browser.close();
  await server.close();
}
