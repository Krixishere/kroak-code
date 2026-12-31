// Draws the pictures of the installers into src-tauri/installer. Run it by hand after changing something here:
//   node scripts/art.mjs   (needs Playwright and Python with Pillow)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "src-tauri/installer");
const data = (f, type) => `data:${type};base64,${fs.readFileSync(path.join(root, f)).toString("base64")}`;
const font = data("node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2", "font/woff2");
const icon = data("src-tauri/icons/icon.png", "image/png");

/** The dots of the app's background, thicker where `at` says so. */
const dots = (w, h, step, colour, at) => {
  let s = "";
  for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) {
    const r = Math.min(1, Math.max(0, at(x / w, y / h))) * step * 0.46;
    if (r > 0.25) s += `<circle cx="${x}" cy="${y}" r="${r.toFixed(2)}"/>`;
  }
  return `<g fill="${colour}">${s}</g>`;
};
/** A pen that is pressed harder in the middle of its way: many short strokes of their own width. */
const pen = `
  const NS = "http://www.w3.org/2000/svg";
  for (const p of document.querySelectorAll("path[data-pen]")) {
    const [thin, thick] = p.dataset.pen.split(" ").map(Number), long = p.getTotalLength(), g = document.createElementNS(NS, "g");
    g.setAttribute("stroke", p.getAttribute("stroke")); g.setAttribute("stroke-linecap", "round");
    for (let d = 0; d < long; d += 1) {
      const a = p.getPointAtLength(d), b = p.getPointAtLength(Math.min(long, d + 1.4)), t = d / long, l = document.createElementNS(NS, "line");
      for (const [k, v] of Object.entries({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, "stroke-width": thin + (thick - thin) * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.35 * Math.sin(d / 9) })) l.setAttribute(k, v);
      g.append(l);
    }
    p.replaceWith(g);
  }`;
const page = (w, h, inside, style = "") => `<style>@font-face{font-family:Mona;src:url(${font});font-weight:200 900}*{margin:0}body{width:${w}px;height:${h}px;overflow:hidden;position:relative;font-family:Mona;-webkit-font-smoothing:antialiased;${style}}svg{position:absolute;inset:0}p{position:absolute}</style>${inside}<script>${pen}</script>`;

// The app stands at 170, 210 and the folder at 490, 210, both 128 wide with their names below (see tauri.conf.json).
const dmg = page(660, 440, `
  <svg width="660" height="440" viewBox="0 0 660 440" fill="none">
    ${dots(660, 440, 11, "#dcdcdc", (x, y) => (y - 0.84) * 3.4 + 0.12 * Math.sin(x * 9 + 1))}
    <path data-pen="3.4 6.6" stroke="#000" d="M252 214 C268 170 300 146 326 158 C352 170 346 208 324 208 C302 208 304 168 336 160 C366 153 392 172 409 203"/>
    <path data-pen="3.6 5.6" stroke="#000" d="M386 196 C394 200 402 204 411 209"/>
    <path data-pen="3.6 5.6" stroke="#000" d="M416 178 C416 188 414 198 411 209"/>
  </svg>
  <p style="top:44px;width:100%;text-align:center;font-size:27px;font-weight:720;letter-spacing:-0.022em">Drag Kroak Code into Applications</p>
  <p style="bottom:92px;width:100%;text-align:center;font-size:12.5px;font-weight:480;color:#333">If macOS stops the first start: System Settings, Privacy &amp; Security, Open Anyway.</p>`, "background:#f6f6f6;color:#000");
const side = page(164, 314, `
  <svg width="164" height="314" viewBox="0 0 164 314" fill="none">
    ${dots(164, 314, 8.2, "#fff", (x, y) => (y - 0.56) * 2 + 0.28 * Math.sin(x * 5 + 0.6))}
  </svg>
  <img src="${icon}" style="position:absolute;left:20px;top:26px;width:52px">
  <p style="left:21px;top:92px;color:#fff;font-size:23px;line-height:1.04;font-weight:720;letter-spacing:-0.025em">Kroak<br>Code</p>`, "background:#000");
const head = page(150, 57, `<img src="${icon}" style="position:absolute;right:12px;top:9px;width:39px">`, "background:#fff");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "art-"));
const browser = await chromium.launch();
for (const [name, html, width, height, scale] of [["dmg-1", dmg, 660, 440, 1], ["dmg-2", dmg, 660, 440, 2], ["side", side, 164, 314, 2], ["head", head, 150, 57, 2]]) {
  const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await p.setContent(html);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(tmp, `${name}.png`) });
}
await browser.close();
// A .tiff with both sizes is how a Mac window finds the sharp one for a sharp screen.
fs.mkdirSync(out, { recursive: true });
execFileSync("python3", ["-c", `
import sys; from PIL import Image
a, o = sys.argv[1:]; f = lambda n: Image.open(f"{a}/{n}.png").convert("RGB")
one, two = f("dmg-1"), f("dmg-2"); one.info["dpi"] = (72, 72); two.info["dpi"] = (144, 144)
one.encoderinfo = {"dpi": (72, 72)}; two.encoderinfo = {"dpi": (144, 144)}
one.save(f"{o}/dmg.tiff", save_all=True, append_images=[two], compression="tiff_lzw", dpi=(72, 72))
f("side").save(f"{o}/side.bmp"); f("head").save(f"{o}/head.bmp")`, tmp, out], { stdio: "inherit" });
console.log(tmp);
