// Everything the app is made of has to be open source: npm run licences
// It reads what the packages say about themselves, for each one that gets into the app, and the notes of public/kit and
// public/read.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
// Approved by the Open Source Initiative, or made for data, letters and typefaces and as free.
const FREE = new Set("0BSD Apache-2.0 BSD-1-Clause BSD-2-Clause BSD-3-Clause BSL-1.0 CC0-1.0 CDLA-Permissive-2.0 ISC LGPL-2.1-or-later MIT MIT-0 MPL-2.0 OFL-1.1 Unicode-3.0 Unlicense Zlib".split(" "));

/** "A OR B" is fine with one of them, "A AND B" needs both. */
export function free(text) {
  const words = String(text ?? "").replace(/\//g, " OR ").match(/[()]|[^\s()]+/g) ?? [];
  let i = 0;
  const one = () => {
    if (words[i] === "(") {
      i++;
      const yes = or();
      i++;
      return yes;
    }
    const yes = FREE.has(words[i++]);
    if (words[i] === "WITH") i += 2;
    return yes;
  };
  const and = () => {
    let yes = one();
    while (words[i] === "AND") (i++, (yes = one() && yes));
    return yes;
  };
  const or = () => {
    let yes = and();
    while (words[i] === "OR") (i++, (yes = and() || yes));
    return yes;
  };
  return words.length > 0 && or() && i === words.length;
}

if (process.argv[1] === import.meta.filename) {
  const all = [];
  for (const [at, p] of Object.entries(JSON.parse(read("package-lock.json")).packages)) if (at && !p.dev) all.push([`npm ${at.replace(/^.*node_modules\//, "")}`, p.license]);
  const crates = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--locked"], { cwd: path.join(root, "src-tauri"), maxBuffer: 2 ** 28 })).packages;
  for (const p of crates) if (p.source) all.push([`cargo ${p.name}`, p.license]);
  for (const [from, note] of ["kit", "read"].flatMap((f) => read(`public/${f}/licences.txt`).split(/\n-{72}\n/).map((n) => [f, n]))) {
    // Either the text of a licence, or only its name.
    const name = /^\s*(?:The files in this folder[^\n]*\s+)?(.+? \d[^\n]*)/.exec(note)?.[1];
    const said = /^Licen[cs]e: (.+)$/m.exec(note)?.[1];
    if (name) all.push([`${from} ${name}`, said ?? (/Permission is hereby granted, free of charge|Permission to use, copy, modify/.test(note) ? "MIT" : /Apache License/.test(note) ? "Apache-2.0" : /Redistribution and use in source and binary forms/.test(note) ? "BSD-3-Clause" : "unknown")]);
  }
  const no = all.filter(([, l]) => !free(l));
  for (const [name, l] of no) console.error(`${name}: ${l ?? "says nothing"}`);
  if (no.length) process.exit(1);
  console.log(`All ${all.length} packages are open source.`);
}
