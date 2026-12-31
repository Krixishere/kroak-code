// Writes into the program that an installer of NSIS brings it, which the updater goes by. Tauri does this while it packs, but
// then a signature of the program would no longer fit, so it is done here before signing: node scripts/nsis-type.mjs <exe>
import fs from "node:fs";

const [file] = process.argv.slice(2);
const program = fs.readFileSync(file);
const [open, nsis] = ["__TAURI_BUNDLE_TYPE_VAR_UNK", "__TAURI_BUNDLE_TYPE_VAR_NSS"];
const at = program.indexOf(open);
if (at < 0) throw new Error(`${file} has no place for it. Has Tauri changed that?`);
program.write(nsis, at, "latin1");
fs.writeFileSync(file, program);
console.log("Marked as installed by NSIS.");
