// The page the installer for Windows shows first: PRIVACY.md and LICENSE as plain text.
import fs from "node:fs";

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n"); // Git on Windows adds the other ends.
const plain = (md) =>
  md
    .replace(/^\| --- .*\n/m, "")
    .replace(/^\| What \| .*\n/m, "")
    .replace(/^\| (.+?) \| ?(.*?) ?\| (.*?) \|$/gm, (_, what, where, who) => [what, where && `  Where: ${where}`, `  Who gets it: ${who}`, ""].filter((l, i) => l || i === 3).join("\n"))
    .replace(/\[([^\]]+)\]\((?!http)[^)]*\)/g, "$1")
    .replace(/\*\*|^#+ /gm, "");
const text = `${plain(read("PRIVACY.md"))}\n\nLicence\n\n${read("LICENSE")}`.replace(/\n{3,}/g, "\n\n").replace(/\n/g, "\r\n");
fs.writeFileSync(new URL("../src-tauri/installer/before.txt", import.meta.url), text);
