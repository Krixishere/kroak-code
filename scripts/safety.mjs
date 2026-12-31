// Writes safety.json, which goes out with a release: node scripts/safety.mjs <files> <reports> <commit> <address of the run>
// It says what each file is by its SHA-256, and which scanners found nothing in it. A file that differs from what they saw
// doesn't go out.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export const WANTED = ["ClamAV", "Microsoft Defender"];
export const isOut = (name) => /\.(exe|dmg|tar\.gz)$/.test(name);

export function safety(folder, reports, about) {
  const files = Object.fromEntries(
    fs.readdirSync(folder).filter(isOut).sort().map((name) => {
      const bytes = fs.readFileSync(path.join(folder, name));
      return [name, { sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.length }];
    }),
  );
  if (!Object.keys(files).length) throw new Error("There is no file to vouch for.");
  const scans = reports.sort((a, b) => a.by.localeCompare(b.by)).map(({ files: seen, ...scan }) => {
    for (const [name, { sha256 }] of Object.entries(files)) if (seen[name] !== sha256) throw new Error(`${scan.by} didn't see this ${name}.`);
    if (scan.found !== 0) throw new Error(`${scan.by} found something.`);
    return scan;
  });
  for (const by of WANTED) if (!scans.some((s) => s.by === by)) throw new Error(`The report of ${by} is missing.`);
  return { ...about, files, scans };
}

if (process.argv[1] === import.meta.filename) {
  const [folder, from, commit, run] = process.argv.slice(2);
  const { version } = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  // Written on Windows, which may put a mark before the first letter.
  const reports = fs.readdirSync(from, { recursive: true }).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(from, f), "utf8").replace(/^\ufeff/, "")));
  const out = safety(folder, reports, { version, commit, run });
  fs.writeFileSync(path.join(folder, "safety.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}
