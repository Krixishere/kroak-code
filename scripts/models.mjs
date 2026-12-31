// Says what is wrong with the files in models/. The app is built only from files that pass, and the bot asks the same of every
// pull request.
//
//   npm run models
import fs from "node:fs";
import path from "node:path";

/** Hosts the app has a way of its own for. */
const TAKEN = ["api.openai.com", "api.anthropic.com", "api.oneprovider.dev", "ai.tomdacat.com", "api.cloudflare.com"];
const object = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const line = (v, max) => typeof v === "string" && v.trim() === v && v.length > 0 && v.length <= max && !/[\p{C}<>]/u.test(v);

function address(v) {
  try {
    const u = new URL(v);
    const plain = u.protocol === "https:" && !u.port && !u.username && !u.password && !u.search && !u.hash;
    // A name with a dot in it, written in plain letters: no numbers of a machine, nothing that only looks like another name.
    return plain && u.href.replace(/\/$/, "") === v.replace(/\/$/, "") && /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(u.hostname) && !/(?:^|\.)xn--|\.(?:local|internal|localhost|lan|test)$/.test(u.hostname) ? u : null;
  } catch {
    return null;
  }
}

/** What is wrong with one service, in sentences. Nothing: an empty list. */
export function wrong(id, s) {
  const no = [];
  if (!/^[a-z0-9](?:[a-z0-9-]{0,18}[a-z0-9])?$/.test(id)) no.push("The file name takes up to 20 small letters, digits and -.");
  if (!object(s)) return [...no, "The file has to hold one object."];
  const extra = Object.keys(s).filter((k) => !["name", "about", "keys", "api", "check", "models"].includes(k));
  if (extra.length) no.push(`Unknown fields: ${extra.join(", ").slice(0, 100)}.`);
  if (!line(s.name, 30)) no.push("`name` has to be a short name.");
  if (!line(s.about, 140)) no.push("`about` has to be one sentence of up to 140 characters.");
  if (!address(s.keys)) no.push("`keys` has to be a plain https address.");
  const api = address(s.api);
  if (!api || s.api.endsWith("/")) no.push("`api` has to be a plain https address without a / at the end.");
  else if (TAKEN.includes(api.hostname)) no.push(`The app already has a way of its own to ${api.hostname}.`);
  if (s.check !== undefined && !(typeof s.check === "string" && /^(?:\/[a-z0-9_-]+)+$/.test(s.check) && s.check.length <= 60)) no.push("`check` has to be a path such as /models.");
  if (!Array.isArray(s.models) || !s.models.length || s.models.length > 60) return [...no, "`models` has to list between 1 and 60 models."];
  const ids = new Set();
  s.models.forEach((m, i) => {
    const say = (t) => no.push(`Model ${i + 1}: ${t}`);
    if (!object(m)) return say("has to be an object.");
    const more = Object.keys(m).filter((k) => !["id", "name", "maker", "about", "sees", "thinks", "usd"].includes(k));
    if (more.length) say(`unknown fields: ${more.join(", ").slice(0, 100)}.`);
    if (typeof m.id !== "string" || !/^[a-z0-9][a-z0-9._:/-]{0,49}$/i.test(m.id)) say("`id` takes up to 50 letters, digits and . _ : / -");
    else if (ids.has(m.id)) say("`id` stands there twice.");
    else ids.add(m.id);
    if (!line(m.name, 40)) say("`name` has to be a short name.");
    if (!line(m.maker, 40)) say("`maker` has to be a short name.");
    if (m.about !== undefined && !line(m.about, 100)) say("`about` has to be one short sentence.");
    for (const k of ["sees", "thinks"]) if (m[k] !== undefined && typeof m[k] !== "boolean") say(`\`${k}\` is true or false.`);
    const price = (n) => typeof n === "number" && n >= 0 && n <= 1000;
    if (m.usd !== undefined && !(object(m.usd) && Object.keys(m.usd).length === 2 && price(m.usd.in) && price(m.usd.out))) say("`usd` needs `in` and `out`, in dollars for a million tokens.");
  });
  return no;
}

/** The same for the text of a file. */
export function wrongText(id, text) {
  try {
    return wrong(id, JSON.parse(text));
  } catch {
    return ["This isn’t valid JSON."];
  }
}

if (process.argv[1] === import.meta.filename) {
  const folder = path.resolve(import.meta.dirname, "../models");
  let bad = false;
  for (const f of fs.readdirSync(folder)) {
    if (f === "README.md") continue;
    const no = f.endsWith(".json") ? wrongText(f.slice(0, -5), fs.readFileSync(path.join(folder, f), "utf8")) : ["Only .json files belong here."];
    console.log(no.length ? `models/${f}\n${no.map((n) => `  ${n}`).join("\n")}` : `ok   models/${f}`);
    bad ||= no.length > 0;
  }
  process.exit(bad ? 1 : 0);
}
