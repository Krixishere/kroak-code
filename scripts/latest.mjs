// Writes latest.json, which installed apps read to find a newer version: node scripts/latest.mjs <folder> <owner/repo>
import fs from "node:fs";
import path from "node:path";

const [folder, repo] = process.argv.slice(2);
const { version } = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const one = (end) => {
  const name = `Kroak-Code-${version}-${end}`;
  if (!fs.existsSync(path.join(folder, name))) throw new Error(`${name} isn't there.`);
  return { url: `https://github.com/${repo}/releases/download/v${version}/${name}`, signature: fs.readFileSync(path.join(folder, `${name}.sig`), "utf8").trim() };
};
const mac = one("macos.app.tar.gz");
const latest = { version, pub_date: new Date().toISOString(), platforms: { "darwin-aarch64": mac, "darwin-x86_64": mac, "windows-x86_64": one("windows.exe") } };
fs.writeFileSync(path.join(folder, "latest.json"), JSON.stringify(latest, null, 2));
console.log(`latest.json for ${version}`);
