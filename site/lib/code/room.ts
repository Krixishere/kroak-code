// The test room: a project of Node code, a Discord bot most of all, put together so that it runs in a closed frame in
// the browser. public/bot-room.js plays Discord and the small part of Node around it.
import { LISTENER, POLICY } from "./project";
import { siteOf } from "./site";
import type { CodeFile } from "./shared";
import { tr } from "./i18n";

export type Runs = "bot" | "script" | "python";
const CODE = /\.[cm]?[jt]s$/;
const code = (files: CodeFile[]) => files.filter((f) => CODE.test(f.path) && !f.path.endsWith(".d.ts") && !f.path.includes("node_modules/"));

/** The file it starts with: what package.json says, else the one that signs in, else the usual names. */
export function entryOf(files: CodeFile[]): string | null {
  const all = code(files);
  const has = (p?: string) => {
    const path = p?.replace(/^\.\//, "");
    // Built files aren't here, what they are built from is.
    return path && [path, `${path}.js`, path.replace(/^(dist|build|out)\//, "src/").replace(/\.([cm]?)js$/, ".$1ts"), path.replace(/^(dist|build|out)\//, "").replace(/\.([cm]?)js$/, ".$1ts")].find((x) => all.some((f) => f.path === x));
  };
  try {
    const pkg = JSON.parse(files.find((f) => f.path === "package.json")?.text ?? "{}") as { main?: string; scripts?: Record<string, string> };
    for (const s of [pkg.scripts?.start, pkg.scripts?.dev]) {
      const found = has(s && /(?:node|tsx|ts-node|bun|nodemon)\s+(?:(?:run|watch|--?\S+)\s+)*([\w./-]+)/.exec(s)?.[1]);
      if (found) return found;
    }
    const found = has(pkg.main);
    if (found) return found;
  } catch {
    /* no package.json that can be read: the names below */
  }
  const signsIn = all.find((f) => /\.login\s*\(/.test(f.text));
  if (signsIn) return signsIn.path;
  for (const n of ["index", "main", "bot", "app", "server", "src/index", "src/main", "src/bot"]) {
    const f = all.find((x) => x.path.replace(CODE, "") === n);
    if (f) return f.path;
  }
  return all.length === 1 ? all[0].path : null;
}

/** Whether there is something to run, and what. Code for a page isn't: that has the preview. */
export function runsAs(files: CodeFile[]): Runs | null {
  const all = code(files);
  if (all.some((f) => /["']discord\.js["']/.test(f.text))) return entryOf(files) ? "bot" : null;
  if (files.some((f) => f.path.endsWith(".py") && /^\s*(import|from)\s+(discord|nextcord|disnake|hikari|interactions)\b/m.test(f.text))) return "python";
  if (!all.length || siteOf(files) || files.some((f) => f.path.endsWith(".html")) || all.some((f) => /\b(document|window)\.\w/.test(f.text))) return null;
  return entryOf(files) ? "script" : null;
}

/** In a script on a page these would end it, or begin a comment that never ends. */
const inline = (s: string) => s.replace(/<(\/script|!--)/gi, "<\\$1");

/**
 * One page that runs the project. Each file is a script of its own, named after itself, so a mistake says where it is.
 * What can't be read is told in `bad`; the rest runs all the same.
 */
export async function buildRoom(files: CodeFile[], run: string): Promise<{ page: string; bad: string[] } | null> {
  const main = entryOf(files);
  // Only in the browser: the server never puts a bot together, and its bundle stays small.
  if (!main || typeof window === "undefined") return null;
  const [{ transform }, room] = await Promise.all([
    import("sucrase"),
    fetch("/bot-room.js").then((r) => {
      if (!r.ok) throw new Error(tr("The test room didn’t load. Try again."));
      return r.text();
    }),
  ]);
  const bad: string[] = [];
  const parts: string[] = [];
  for (const f of code(files)) {
    let text: string;
    try {
      text = transform(f.text.replace(/^#!.*/, "").replace(/\bimport\.meta\b/g, "__meta"), { transforms: /ts$/.test(f.path) ? ["typescript", "imports"] : ["imports"], filePath: f.path, disableESTransforms: true, production: true }).code;
    } catch (e) {
      bad.push(`${f.path}: ${(e instanceof Error ? e.message : String(e)).replace(/^Error transforming [^:]*: /, "").replace(/\((\d+):\d+\)/, "(line $1)")}`);
      continue;
    }
    // import(…) waits for files that wait at their own top level. The block lets a file name its own __dirname.
    text = text.replaceAll("Promise.resolve().then(() => _interopRequireWildcard(require(", "__meta.load(() => _interopRequireWildcard(require(").replace(/\bconst\s+require\s*=\s*\w*createRequire[^;\n]*/g, "");
    const esm = /^\s*(import|export)\b/m.test(f.text);
    const waits = f.path === main || (esm && /\bawait\b/.test(f.text));
    parts.push(`<script>__mods[${JSON.stringify(f.path)}]=${waits ? "async " : ""}function(exports,require,module,__filename,__dirname,__meta){${esm ? '"use strict";' : ""}{${inline(text)}\n}}\n//# sourceURL=${f.path}\n</script>`);
  }
  const later = code(files).find((f) => f.path !== main && /applicationCommands|applicationGuildCommands|commands\.set\s*\(/.test(f.text))?.path;
  const texts = Object.fromEntries(files.filter((f) => !f.text.startsWith("data:")).map((f) => [f.path, f.text]));
  const setup = `window.__mods={};window.__room=${JSON.stringify({ run, files: texts, main, later })};`;
  return {
    bad,
    page: `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><script>${LISTENER(run)}</script><script>${inline(setup)}</script><script>${inline(room)}\n//# sourceURL=bot-room.js\n</script>${parts.join("")}<script>__start()</script>`,
  };
}

// ---------- what comes out of the room ----------

export type Part =
  | { k: "row" | "box"; color?: number | null; items: Part[] }
  | { k: "section"; items: Part[]; side: Part | null }
  | { k: "button"; id: string; label: string; emoji: string; style: number; url: string; off: boolean }
  | { k: "select"; id: string; label: string; min: number; max: number; off: boolean; options: { label: string; value: string; about: string; emoji: string; on: boolean }[] }
  | { k: "text"; text: string }
  | { k: "line" }
  | { k: "pics"; items: string[] };
export type Card = { title: string; url: string; text: string; color: number | null; author: string; footer: string; fields: { name: string; text: string; inline: boolean }[]; image: string; thumb: string };
export type RoomMessage = { id: string; at: number; name: string; bot: boolean; me: boolean; place: string; text: string; edited: boolean; thinking: boolean; onlyYou: boolean; to: { name: string; text: string } | null; cards: Card[]; parts: Part[]; files: string[]; reactions: { emoji: string; count: number; me: boolean }[] };
export type Option = { name: string; about: string; type: number; needed: boolean; live: boolean; choices?: { name: string; value: string }[] };
export type Command = { name: string; group: string; sub: string; about: string; options: Option[] };
export type Modal = { id: string; title: string; fields: { id: string; label: string; about: string; long: boolean; value: string; needed: boolean; options?: { label: string; value: string }[] }[] };

/*
 * The frame runs code a model wrote, and it can post whatever it likes. Everything is read into plain words and numbers
 * here before the page draws it.
 */
type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});
const str = (v: unknown, max = 4000) => (typeof v === "string" ? v.slice(0, max) : typeof v === "number" ? String(v) : "");
const num = (v: unknown, or: number) => (typeof v === "number" && Number.isFinite(v) ? v : or);
const many = <T,>(v: unknown, f: (x: Raw) => T, max = 25): T[] => (Array.isArray(v) ? v.slice(0, max).map((x) => f(obj(x))) : []);
const shade = (v: unknown) => (typeof v === "number" && v >= 0 && v <= 0xffffff ? Math.floor(v) : null);
const texts = (v: unknown, max = 10) => (Array.isArray(v) ? v.slice(0, max).map((x) => str(x, 20_000)) : []);
/** Only addresses a click may follow. */
const link = (v: unknown) => (/^https?:\/\//i.test(str(v)) ? str(v) : "");

function readPart(p: Raw, deep = 0): Part[] {
  const inside = (v: unknown) => (deep > 5 ? [] : many(v, (x) => readPart(x, deep + 1), 40).flat());
  switch (p.k) {
    case "row":
    case "box":
      return [{ k: p.k, color: shade(p.color), items: inside(p.items) }];
    case "section":
      return [{ k: "section", items: inside(p.items), side: p.side ? (readPart(obj(p.side), deep + 1)[0] ?? null) : null }];
    case "button":
      return [{ k: "button", id: str(p.id, 100), label: str(p.label, 80), emoji: str(p.emoji, 40), style: num(p.style, 2), url: link(p.url), off: p.off === true }];
    case "select":
      return [{ k: "select", id: str(p.id, 100), label: str(p.label, 150), min: num(p.min, 1), max: num(p.max, 1), off: p.off === true, options: many(p.options, (o) => ({ label: str(o.label, 100), value: str(o.value, 100), about: str(o.about, 100), emoji: str(o.emoji, 40), on: o.on === true })) }];
    case "text":
      return [{ k: "text", text: str(p.text) }];
    case "line":
      return [{ k: "line" }];
    case "pics":
      return [{ k: "pics", items: texts(p.items) }];
    default:
      return [];
  }
}
export function readMessage(v: unknown): RoomMessage {
  const m = obj(v);
  const to = m.to ? obj(m.to) : null;
  return {
    id: str(m.id, 40),
    at: num(m.at, 0),
    name: str(m.name, 60),
    bot: m.bot === true,
    me: m.me === true,
    place: str(m.place, 120),
    text: str(m.text),
    edited: m.edited === true,
    thinking: m.thinking === true,
    onlyYou: m.onlyYou === true,
    to: to && { name: str(to.name, 60), text: str(to.text, 90) },
    cards: many(m.cards, (c) => ({ title: str(c.title, 300), url: link(c.url), text: str(c.text, 5000), color: shade(c.color), author: str(c.author, 256), footer: str(c.footer, 2100), fields: many(c.fields, (f) => ({ name: str(f.name, 300), text: str(f.text, 1200), inline: f.inline === true })), image: str(c.image, 200_000), thumb: str(c.thumb, 200_000) })),
    parts: many(m.parts, (p) => readPart(p), 40).flat(),
    files: texts(m.files),
    reactions: many(m.reactions, (r) => ({ emoji: str(r.emoji, 40), count: num(r.count, 1), me: r.me === true }), 20),
  };
}
export const readCommands = (v: unknown): Command[] =>
  many(
    v,
    (c) => ({
      name: str(c.name, 40),
      group: str(c.group, 40),
      sub: str(c.sub, 40),
      about: str(c.about, 200),
      options: many(c.options, (o) => ({ name: str(o.name, 40), about: str(o.about, 200), type: num(o.type, 3), needed: o.needed === true, live: o.live === true, choices: Array.isArray(o.choices) ? readChoices(o.choices) : undefined })),
    }),
    200,
  );
export const readChoices = (v: unknown) => many(v, (x) => ({ name: str(x.name, 100), value: str(x.value, 100) }), 60);
export function readModal(v: unknown): Modal {
  const m = obj(v);
  return { id: str(m.id, 100), title: str(m.title, 100), fields: many(m.fields, (f) => ({ id: str(f.id, 100), label: str(f.label, 100), about: str(f.about, 200), long: f.long === true, value: str(f.value), needed: f.needed === true, options: Array.isArray(f.options) ? many(f.options, (o) => ({ label: str(o.label, 100), value: str(o.value, 100) })) : undefined }), 10) };
}
