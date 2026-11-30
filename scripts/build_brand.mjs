// Extract the unit's artwork from the source SVGs (assets/brand/sources/) into small
// standalone SVG files used by the site (assets/img/brand/).
//
// Usage (once, from the repo root):  node scripts/build_brand.mjs
// Needs Node 18+ and puppeteer-core (npm i puppeteer-core) plus a local Chrome; the path
// to Chrome can be given with the CHROME_PATH environment variable.
// The browser is only used to measure the bounding box of each group.
//
// Rules:
//  * the UPC and Inserm signatures are copied exactly (no recolouring, no redrawing);
//  * the unit emblem (brain + orbit) and the courtyard drawing are copied as they are;
//    scripts/build_brand_art.py then recolours them and builds the site artwork.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

// ---------------------------------------------------------------- parameters
const ROOT = process.argv[2] || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "assets", "brand", "sources");
const OUT = path.join(ROOT, "assets", "img", "brand");
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
// [output name, source file, group id, padding in source units]
const PIECES = [
  ["upc", "UMR1144_combine.svg", "combine-universite-paris-cite", 2],
  ["inserm", "UMR1144_combine.svg", "combine-inserm", 2],
  ["emblem-source", "UMR1144_embleme.svg", "cerveau", 2],
  ["courtyard-source", "UMR1144_combine.svg", "combine-cour", 2],
];
// ---------------------------------------------------------------------------

fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new" });
const page = await browser.newPage();

for (const [name, file, id, pad] of PIECES) {
  const svg = fs.readFileSync(path.join(SRC, file), "utf8").replace(/<\?xml[^>]*>/, "");
  await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
  const res = await page.evaluate((id, pad) => {
    const root = document.querySelector("svg");
    const vb = root.viewBox.baseVal;
    // draw at 1 user unit = 1 css px so client rects are in viewBox units
    root.setAttribute("width", vb.width); root.setAttribute("height", vb.height);
    const el = document.getElementById(id);
    const r = el.getBoundingClientRect(), o = root.getBoundingClientRect();
    // ancestors' attributes (transforms, inherited fill/stroke) must wrap the group
    const wrap = [];
    for (let a = el.parentElement; a && a !== root; a = a.parentElement) {
      const attrs = [...a.attributes].filter((x) => x.name !== "id").map((x) => `${x.name}="${x.value}"`).join(" ");
      wrap.unshift(attrs);
    }
    const defs = root.querySelector("defs");
    return { x: r.left - o.left + vb.x - pad, y: r.top - o.top + vb.y - pad, w: r.width + 2 * pad, h: r.height + 2 * pad,
      inner: el.outerHTML, wrap, defs: defs ? defs.outerHTML : "" };
  }, id, pad);
  let body = res.inner;
  for (const attrs of res.wrap.reverse()) { body = `<g ${attrs}>${body}</g>`; }
  const f = (n) => Math.round(n * 100) / 100;
  const out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(res.x)} ${f(res.y)} ${f(res.w)} ${f(res.h)}" width="${Math.round(res.w)}" height="${Math.round(res.h)}">${body}</svg>\n`;
  fs.writeFileSync(path.join(OUT, `${name}.svg`), out);
  console.log(`${name}.svg  ${Math.round(res.w)} x ${Math.round(res.h)}  ${out.length} bytes`);
}
await browser.close();
