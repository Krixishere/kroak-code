// Projects made of modules (Next.js, React, Vue, Svelte, small servers) in the preview. This part finds out what a
// project is and puts one closed page together: public/site-*.js, which runs it, and the libraries of public/kit it asks for.
import kit from "./kit-list.json";
import { LISTENER, POLICY } from "./project";
import { entryOf } from "./room";
import type { CodeFile } from "./shared";

/** `page`: an index.html whose scripts are modules. `other`: a framework that can't run in here. */
export type SiteKind = "next" | "nuxt" | "kit" | "react" | "preact" | "vue" | "svelte" | "server" | "page" | "other";
export type Site = { kind: SiteKind; name: string; /** The file a server starts with. */ main?: string };

const NAMES: Record<Exclude<SiteKind, "other" | "server">, string> = { next: "Next.js", nuxt: "Nuxt", kit: "SvelteKit", react: "React", preact: "Preact", vue: "Vue", svelte: "Svelte", page: "JavaScript" };
/** Known by a package they need, or by a file of theirs. */
const OTHERS: [string, RegExp, RegExp][] = [
  ["Astro", /"astro"\s*:/, /\.astro$/],
  ["Angular", /"@angular\/core"\s*:/, /^angular\.json$/],
  ["Solid", /"solid-js"\s*:/, /^$/],
  ["Qwik", /"@builder\.io\/qwik"\s*:/, /^$/],
  ["Remix", /"@remix-run\/react"\s*:/, /^remix\.config\.[jt]s$/],
  ["React Native", /"(react-native|expo)"\s*:/, /^$/],
];
const SCRIPT = /\.([cm]?[jt]sx?|vue|svelte)$/;
const PAGE = /^(src\/)?app\/(.*\/)?page\.(tsx|jsx|ts|js)$/;

function look(files: CodeFile[]): Site | null {
  const pkg = files.find((f) => f.path === "package.json")?.text ?? "";
  const dep = (name: string) => new RegExp(`"${name}"\\s*:\\s*"[~^>=\\w*]`).test(pkg);
  const file = (re: RegExp) => files.some((f) => re.test(f.path));
  const code = files.filter((f) => SCRIPT.test(f.path) && !f.path.endsWith(".d.ts"));
  const uses = (re: RegExp) => code.some((f) => re.test(f.text));
  if (uses(/["']discord\.js["']/)) return null;
  const is = (kind: keyof typeof NAMES): Site => ({ kind, name: NAMES[kind] });
  if (file(PAGE) || ((dep("next") || file(/^next\.config\./)) && file(/^(src\/)?(app|pages)\//))) return is("next");
  if (dep("nuxt") || file(/^nuxt\.config\./)) return code.some((f) => f.path.endsWith(".vue")) ? is("nuxt") : null;
  if (file(/^src\/routes\/(.*\/)?\+(page|layout|server)\b/)) return is("kit");
  for (const [name, needs, has] of OTHERS) if (needs.test(pkg) || file(has)) return { kind: "other", name };
  const server = serverOf(files, code);
  const front = files.some((f) => f.path.endsWith(".html")) || uses(/\b(createRoot|hydrateRoot|createApp|ReactDOM\.render)\s*\(/) || code.some((f) => /(^|\/)App\.(tsx|jsx|vue|svelte)$/.test(f.path));
  if (server && (!front || !uses(/\b(createRoot|hydrateRoot|createApp|mount)\s*\(/))) return { kind: "server", name: server.name, main: server.main };
  const back = server ? { main: server.main } : {};
  if (file(/\.svelte$/)) return { ...is("svelte"), ...back };
  if (file(/\.vue$/)) return { ...is("vue"), ...back };
  if (dep("preact") || uses(/from\s+["']preact/)) return { ...is("preact"), ...back };
  if (file(/\.(tsx|jsx)$/) || uses(/from\s+["']react["']/)) return { ...is("react"), ...back };
  // A page as ever is put together without all this; one whose scripts are modules, or in TypeScript, is not.
  const pages = files.filter((f) => f.path.endsWith(".html"));
  if (!pages.length) return null;
  const modules = code.some((f) => /^\s*(import\s+["'{*\w]|export\s)/m.test(f.text));
  if (uses(/from\s+["']vue["']/)) return is("vue");
  return (modules && pages.some((f) => /<script\b[^>]*type=["']?module/i.test(f.text))) || pages.some((f) => /<script\b[^>]*\bsrc=["'][^"']*(\.tsx?|cdn\.tailwindcss\.com[^"']*|@tailwindcss\/browser[^"']*)["']/i.test(f.text)) ? is("page") : null;
}

function serverOf(files: CodeFile[], code: CodeFile[]): { name: string; main: string } | null {
  const wrangler = files.find((f) => /^wrangler\.(jsonc?|toml)$/.test(f.path))?.text;
  const named = wrangler && /["']?main["']?\s*[:=]\s*["']\.?\/?([^"']+)["']/.exec(wrangler)?.[1];
  const starts = (f: CodeFile) => /\.listen\s*\(|\bserve\s*\(\s*(\{|app)|export\s+default\s+(\{[\s\S]*?\bfetch\b|app\b)|satisfies\s+ExportedHandler/.test(f.text);
  const kinds: [string, RegExp][] = [
    ["Hono", /from\s+["']hono["']|require\(["']hono["']\)/],
    ["Express", /["']express["']/],
    ["Worker", /export\s+default\s*\{[\s\S]*?\bfetch\s*[(:]/],
    ["Node server", /\bcreateServer\s*\(/],
  ];
  for (const [name, re] of kinds) {
    const mine = code.filter((f) => re.test(f.text));
    if (!mine.length) continue;
    const main = code.find((f) => f.path === named) ?? mine.find(starts) ?? code.find((f) => f.path === entryOf(files) && starts(f)) ?? code.find(starts);
    if (main) return { name, main: main.path };
  }
  return null;
}

const seen = new WeakMap<CodeFile[], Site | null>();
/** What a project is, when it takes more than an index.html to run it. */
export function siteOf(files: CodeFile[]): Site | null {
  if (!seen.has(files)) seen.set(files, look(files));
  return seen.get(files)!;
}
/** Something to see: a page of plain files, a drawing, or a project that runs here. */
export const shows = (files: CodeFile[]) => {
  const site = siteOf(files);
  return site ? site.kind !== "other" : files.some((f) => /\.(html|svg)$/.test(f.path) && f.text.trim());
};

/** The pages one can go to without knowing more, by their address. */
export function pagesOf(files: CodeFile[], kind: SiteKind): string[] {
  const from: Partial<Record<SiteKind, RegExp[]>> = {
    next: [/^(?:src\/)?app\/(.*?)\/?page\.(?:tsx|jsx|ts|js|mdx)$/, /^(?:src\/)?pages\/(?!api\/|_)(.*?)\.(?:tsx|jsx|ts|js|mdx)$/],
    nuxt: [/^(?:app\/)?pages\/(.*?)\.vue$/],
    kit: [/^src\/routes\/(.*?)\/?\+page\.svelte$/],
  };
  const out = new Set<string>();
  for (const f of files) for (const re of from[kind] ?? []) {
    const m = re.exec(f.path);
    if (!m) continue;
    const segs = m[1].split("/").filter((s) => s && !/^\(.*\)$/.test(s) && !s.startsWith("@") && s !== "index");
    if (!segs.some((s) => /[[_]/.test(s))) out.add(`/${segs.join("/")}`);
  }
  // Addresses that stand in the code: routes of React Router and Vue Router, links, and what a server answers.
  if (!from[kind]) for (const f of files) if (SCRIPT.test(f.path)) for (const m of f.text.matchAll(kind === "server" ? /\.(?:get|all)\(\s*["'](\/[^"':*]*)["']/g : /\bpath(?:=|:\s*)["'](\/?[\w/-]*)["']/g)) out.add(m[1].startsWith("/") ? m[1] : `/${m[1]}`);
  if (kind !== "server" || out.size) out.add("/");
  return [...out].sort((a, b) => (a === "/" ? -1 : b === "/" ? 1 : a.localeCompare(b))).slice(0, 40);
}

// ---------- the page ----------

const got = new Map<string, Promise<string>>();
function part(path: string): Promise<string> {
  let p = got.get(path);
  if (!p) {
    p = fetch(path).then((r) => {
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return r.text();
    });
    got.set(path, p);
    // The next try asks again.
    p.catch(() => got.delete(path));
  }
  return p;
}

const LISTS = Object.entries(kit as Record<string, { names: string[]; needs: string[] }>);
/** What each kind needs even where no file says so. */
const ALWAYS: Partial<Record<SiteKind, string[]>> = { next: ["react"], react: ["react"], preact: ["preact"], vue: ["vue"], nuxt: ["vue"], svelte: ["svelte"], kit: ["svelte"] };

/** The files of public/kit a project asks for, each after the ones it needs. */
export function kitFor(files: CodeFile[], kind: SiteKind): string[] {
  const asked = new Set<string>();
  for (const f of files) if (SCRIPT.test(f.path) || /\.(html|mdx)$/.test(f.path)) for (const m of f.text.matchAll(/(?:\bfrom|\bimport|\brequire\(|\bimport\(|@jsxImportSource)\s*["']?([@\w][\w./@-]*)["']?/g)) asked.add(m[1]);
  const out = new Set<string>(["core"]);
  const add = (name: string) => {
    if (out.has(name)) return;
    for (const n of LISTS.find(([k]) => k === name)?.[1].needs ?? []) add(n);
    out.add(name);
  };
  for (const n of ALWAYS[kind] ?? []) add(n);
  for (const [name, { names }] of LISTS) if (names.some((n) => asked.has(n) && !(kind === "preact" && /^react(-dom)?(\/|$)/.test(n)))) add(name);
  return [...out];
}

/** As a string in a script: nothing in it can end the script it stands in. */
const quoted = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const inside = (code: string) => `<script>__put(${quoted(code)})</script>`;
/*
 * The frame takes over the rules of the site around it, and those don't allow eval. Scripts written into the page are
 * allowed, and they run at once all the same: `__put` runs a program, `__value` gives what an expression comes to.
 */
const RUNNER = `window.__put=(code)=>{let bad;const hear=(e)=>{bad=e.error||new SyntaxError(e.message);e.stopImmediatePropagation();e.preventDefault()};addEventListener("error",hear,true);const s=document.createElement("script");s.textContent=code;(document.head||document.documentElement).append(s);s.remove();removeEventListener("error",hear,true);if(bad)throw bad};
window.__value=(code)=>{window.__is=undefined;__put("window.__is="+code);const v=window.__is;window.__is=undefined;return v};
{const real=Function;const made=function(...a){const body=a.pop()??"";return __value("(function anonymous("+a.join(",")+"\\n){"+body+"\\n})")};made.prototype=real.prototype;window.Function=made;window.eval=(code)=>typeof code==="string"?__value("("+code+"\\n)"):code}`;

/** One page with the project, its libraries and what runs it. */
export async function buildSite(files: CodeFile[], site: Site, run: string, path = "/"): Promise<string> {
  const winds = files.some((f) => /\.(css|scss|vue|svelte)$/.test(f.path) ? /@tailwind\b|@import\s+["']tailwindcss|@apply\b/.test(f.text) : f.path.endsWith(".html") && /cdn\.tailwindcss|@tailwindcss\/browser/.test(f.text));
  const frame = [site.kind === "next" ? "site-next" : "site-more"];
  const [room, serve, wind, rest, ...libs] = await Promise.all([part("/site-room.js"), part("/site-serve.js"), winds ? part("/kit/tailwind.js") : "", part(`/${frame[0]}.js`), ...kitFor(files, site.kind).map((k) => part(`/kit/${k}.js`))]);
  const own: Record<string, string> = {};
  for (const f of files) own[f.path] = f.text;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><meta name="viewport" content="width=device-width, initial-scale=1"><script>${LISTENER(run)}</script><script>${RUNNER}</script><script>window.__kit=[];window.__lib=(names,make)=>__kit.push([names,make]);window.__site=${quoted({ run, files: own, kind: site.kind, main: site.main, path })}</script>${libs.map(inside).join("")}${wind && `<script>window.__tailwind=()=>__put(${quoted(wind)})</script>`}${[room, serve, rest].map(inside).join("")}</head><body><script>__room.start().catch(__room.fail)</script></body></html>`;
}
