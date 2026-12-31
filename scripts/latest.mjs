// Writes latest.json, which installed apps read to find a newer version: node scripts/latest.mjs <folder> <owner/repo>
// Without them it only sees whether CHANGELOG.md has something for this version.
import fs from "node:fs";
import path from "node:path";

const [folder, repo] = process.argv.slice(2);
const { version } = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
// The part of CHANGELOG.md for this version: the app shows it before it updates, and the release carries it.
const notes = fs.readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8").split(/^## /m).find((p) => p.startsWith(`${version}\n`))?.slice(version.length).trim();
if (!notes) throw new Error(`CHANGELOG.md says nothing about ${version}.`);
if (!folder) process.exit();

const one = (end) => {
  const name = `Kroak-Code-${end}`;
  if (!fs.existsSync(path.join(folder, name))) throw new Error(`${name} isn't there.`);
  return { url: `https://github.com/${repo}/releases/download/v${version}/${name}`, signature: fs.readFileSync(path.join(folder, `${name}.sig`), "utf8").trim() };
};
const mac = one("macos.app.tar.gz");
fs.writeFileSync(path.join(folder, "notes.md"), notes);
const latest = { version, notes, pub_date: new Date().toISOString(), platforms: { "darwin-aarch64": mac, "darwin-x86_64": mac, "windows-x86_64": one("windows.exe") } };
fs.writeFileSync(path.join(folder, "latest.json"), JSON.stringify(latest, null, 2));
console.log(`latest.json for ${version}`);
