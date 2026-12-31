// Takes the Kroak Code of the site into site/, file by file as it is, so that the app and the site keep one design.
//
//   npm run sync -- ../krix
//
// It starts at app/main.tsx and follows the imports. A file that lies in app/ stands in for the site's file of the same
// path and isn't taken over; the rest is copied, with the few changes of patches.mjs. Don't edit site/: change the site, put a
// file of your own into app/, or add to patches.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { patch, patches } from "./patches.mjs";

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const from = path.resolve(process.argv[2] ?? "../krix");
const [src, app, site] = [path.join(from, "src"), path.join(here, "app"), path.join(here, "site")];
if (!fs.existsSync(path.join(src, "components/code/Studio.tsx"))) throw new Error(`There is no Kroak Code in ${from}.`);

const file = (base) => ["", ".ts", ".tsx", ".json", "/index.ts", "/index.tsx"].map((e) => base + e).find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
const taken = new Set();
const seen = new Set();
const missing = new Set();
const todo = [path.join(app, "main.tsx")];
const styles = ["app/globals.css", "app/dither.css", "app/mono.css", "app/kropla.css", "app/feedback.css", "app/kroak.css", "app/settings.css", "app/admin/admin.css", ...["shell", "pages", "glass", "code/code", "code/project"].map((f) => `app/admin/(dashboard)/${f}.css`)];

while (todo.length) {
  const at = todo.pop();
  if (seen.has(at)) continue;
  seen.add(at);
  const own = at.startsWith(app + path.sep);
  const rel = path.relative(own ? app : src, at);
  if (!own) taken.add(rel);
  if (!/\.tsx?$/.test(at)) continue;
  for (const { fileName: name } of ts.preProcessFile(own ? fs.readFileSync(at, "utf8") : patch(rel, fs.readFileSync(at, "utf8")), true, true).importedFiles) {
    const exact = name.startsWith("@site/");
    const to = exact ? name.slice(6) : name.startsWith("@/") ? name.slice(2) : name.startsWith(".") ? path.join(path.dirname(rel), name) : null;
    // The stylesheets main.tsx names stand in `styles`; a component of the site brings its own.
    if (to === null || /\?raw$/.test(to) || (own && /\.css$/.test(to))) continue;
    const found = (!exact && file(path.join(app, to))) || file(path.join(src, to));
    if (found) todo.push(found);
    else missing.add(`${name} in ${rel}`);
  }
}
const put = (rel, target) => {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(rel, target);
};
fs.rmSync(site, { recursive: true, force: true });
for (const f of [...taken, ...styles]) put(path.join(src, f), path.join(site, f));
for (const f of Object.keys(patches)) {
  if (!taken.has(f) && !styles.includes(f)) throw new Error(`${f} is to be changed, and isn't used.`);
  fs.writeFileSync(path.join(site, f), patch(f, fs.readFileSync(path.join(site, f), "utf8")));
}
const parts = ["look.js", "bot-room.js", ...fs.readdirSync(path.join(from, "public")).filter((f) => /^site-.*\.js$/.test(f))];
fs.rmSync(path.join(here, "public"), { recursive: true, force: true });
for (const f of parts) put(path.join(from, "public", f), path.join(here, "public", f));
fs.cpSync(path.join(from, "public/kit"), path.join(here, "public/kit"), { recursive: true });
fs.cpSync(path.join(from, "public/read"), path.join(here, "public/read"), { recursive: true });
// Not open source, so not in the app.
const kit = path.join(here, "public/kit");
fs.rmSync(path.join(kit, "gsap.js"));
const line = `\n\n${"-".repeat(72)}\n\n`;
const notes = fs.readFileSync(path.join(kit, "licences.txt"), "utf8").split(line);
fs.writeFileSync(path.join(kit, "licences.txt"), notes.filter((n) => !/^gsap \d/.test(n)).join(line));
console.log(`${taken.size} files, ${styles.length} stylesheets and ${parts.length} scripts taken from the site.`);
if (missing.size) console.log("Not found:\n  " + [...missing].join("\n  "));
