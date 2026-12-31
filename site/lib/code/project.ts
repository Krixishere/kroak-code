// A project of Kroak Code in the browser: reading files out of an answer, putting edits in place, the preview and the
// download. Nothing here touches the server.
import { diff, type Row } from "./diff";
import { isPath, LIMIT, slug, type CodeFile, type Step, type View } from "./shared";

// ---------- reading an answer ----------

export type Change = { find: string; replace: string };
export type FilePart = Extract<Part, { path: string }>;
export type PlanStep = { text: string; files: string[] };
export type Part =
  | { kind: "text"; text: string }
  /** The folder it makes for the project, or its new name. Empty while the name is still being written. */
  | { kind: "folder"; name: string }
  /** What it is going to do, step by step, and the files each step is about. */
  | { kind: "plan"; steps: PlanStep[]; open: boolean }
  /** A picture of the page, taken at this place of the answer: at which address, and how. `open`: the line is still being written. */
  | { kind: "look"; at: string; how: View["how"]; open: boolean }
  /** It wants the project tested once the answer is there. */
  | { kind: "test" }
  /** `open`: still being written. */
  | { kind: "file"; path: string; text: string; open: boolean }
  | { kind: "edit"; path: string; changes: Change[]; open: boolean }
  | { kind: "delete"; path: string };

/** "html index.html", "html:index.html", "edit style.css", "css file=style.css" → what it does and to which file. */
function readInfo(info: string): { act: "file" | "edit" | "delete"; path: string } | null {
  const words = info.trim().replace(/^([\w+#-]+):(?=\S)/, "$1 ").split(/\s+/);
  const act = words.some((w) => /^edit$/i.test(w)) ? "edit" : /^delete$/i.test(words[0]) ? "delete" : "file";
  const path = words
    .slice(1)
    .map((w) => w.replace(/^(file|filename|path|title|name)=/i, "").replace(/^["'`]|["'`]$/g, "").replace(/^\.?\//, ""))
    .find((w) => /[.\w]/.test(w) && !/^edit$/i.test(w) && (w.includes(".") || w.includes("/") || act !== "file"));
  return path && isPath(path) ? { act, path } : null;
}

function readChanges(text: string): Change[] {
  const out: Change[] = [];
  const re = /^<{5,}[^\n]*\n([\s\S]*?)^={5,}[^\n]*\n([\s\S]*?)^>{5,}[^\n]*$/gm;
  for (const m of text.matchAll(re)) out.push({ find: m[1].replace(/\n$/, ""), replace: m[2].replace(/\n$/, "") });
  return out;
}

/** "- [ ] The look | style.css, app.css" */
function readStep(line: string): { text: string; files: string[] } | null {
  const [words, ...rest] = line.replace(/^\s*(?:[-*•]|\d+[.)])?\s*(?:\[[ x]?\]\s*)?/i, "").split("|");
  const text = words.replace(/[*_`]/g, "").trim().slice(0, 120);
  const files = rest.join(" ").split(/[\s,]+/).map((f) => f.replace(/^[`"'(]+|[`"')]+$/g, "").replace(/^\.?\//, "")).filter((f) => /[./]/.test(f) && isPath(f));
  return text ? { text, files } : null;
}

export const isFile = (p: Part): p is FilePart => "path" in p;

/** Splits an answer, finished or not, into words and files. Code without a path stays part of the words. */
export function readAnswer(answer: string, /** Filled with where each part begins. */ starts: number[] = []): Part[] {
  const parts: Part[] = [];
  let folder = "";
  let words: string[] = [];
  /** The line these words began on, and where each line begins. */
  let from = 0;
  let at = 0;
  const add = (part: Part, line: number) => {
    parts.push(part);
    starts.push(begins[line]);
  };
  const flush = () => {
    const text = words.join("\n").trim();
    if (text) add({ kind: "text", text }, from);
    words = [];
  };
  const lines = answer.replace(/\r/g, "").split("\n");
  const begins = lines.map((l) => (at += l.length + 1) - l.length - 1);
  for (let i = 0; i < lines.length; i++) {
    const fence = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(lines[i]);
    if (!words.length) from = i;
    if (!fence) {
      words.push(lines[i]);
      continue;
    }
    // Written in one line: ```delete old.js```
    const oneLine = /^(.*?)`{3,}\s*$/.exec(fence[2]);
    // ```folder tide-clock``` holds nothing, so it ends with its line, also where the model forgot to close it.
    const named = /^\s*folder(?:[\s:]+(.*))?$/i.exec(oneLine ? oneLine[1] : fence[2]);
    if (named) {
      let next = i + 1;
      while (next < lines.length && !lines[next].trim()) next++;
      const name = slug(named[1] ?? "");
      if (next >= lines.length || (name && (oneLine || /^\s*[`~]{3,}/.test(lines[next])))) {
        flush();
        add({ kind: "folder", name }, i);
        if (name) folder = name;
        if (!oneLine && /^\s*[`~]{3,}\s*$/.test(lines[next] ?? "")) i = next;
        continue;
      }
    }
    const head = oneLine ? oneLine[1] : fence[2];
    // ```test``` and ```look /about``` are lines of their own. They hold nothing, so they also end where they were never closed.
    const line = /^\s*(?:(test)|look(?:[\s:]+(.*))?)\s*$/i.exec(head);
    if (line) {
      const shut = (n: number) => /^\s{0,3}[`~]{3,}\s*$/.test(lines[n] ?? "");
      let end = i;
      if (!oneLine) {
        let next = i + 1;
        while (next < lines.length && !lines[next].trim()) next++;
        // The address may stand on a line between the two.
        if (shut(next)) end = next;
        else if (!line[1] && shut(next + 1) && lines[next].length < 200) end = next + 1;
      }
      // A block of code in the language "test" is no wish of its own.
      if (!line[1] || oneLine || end > i || i === lines.length - 1) {
        flush();
        const said = [line[2] ?? "", ...lines.slice(i + 1, end)].join(" ");
        if (line[1]) add({ kind: "test" }, i);
        else
          add({
            kind: "look",
            at: /(?:^|\s)(\/[^\s`]*)/.exec(said)?.[1].slice(0, 200) ?? "",
            how: /\b(film|video|clip|record)/i.test(said) ? "film" : /\b(phone|mobile)\b/i.test(said) ? "phone" : /\b(below|down)\b/i.test(said) ? "below" : "computer",
            open: !oneLine && i === lines.length - 1,
          }, i);
        i = end;
        continue;
      }
    }
    const own = /^\s*(plan)\b(.*)$/i.exec(head);
    if (own) {
      let end = i;
      if (!oneLine) for (end = i + 1; end < lines.length && !/^\s{0,3}[`~]{3,}/.test(lines[end]); ) end++;
      const body = oneLine ? [] : lines.slice(i + 1, end);
      flush();
      const steps = body.map(readStep).filter((x) => x !== null).slice(0, 12);
      add({ kind: "plan", steps, open: end >= lines.length && !oneLine }, i);
      // The next block began where this one was never closed.
      i = !oneLine && end < lines.length && !/^\s{0,3}[`~]{3,}\s*$/.test(lines[end]) ? end - 1 : end;
      continue;
    }
    const info = readInfo(head);
    // Paths start inside the folder, whether or not the model wrote its name in front.
    if (info && folder && info.path.startsWith(`${folder}/`)) info.path = info.path.slice(folder.length + 1);
    const close = new RegExp(`^\\s{0,3}\\${fence[1][0]}{${fence[1].length},}\\s*$`);
    let end = i;
    if (!oneLine) for (end = i + 1; end < lines.length && !close.test(lines[end]); ) end++;
    const open = end >= lines.length;
    if (!info) {
      words.push(...lines.slice(i, end + 1));
    } else {
      flush();
      const text = lines.slice(i + 1, end).join("\n");
      if (info.act === "delete") add({ kind: "delete", path: info.path }, i);
      else if (info.act === "edit") add({ kind: "edit", path: info.path, changes: readChanges(text), open }, i);
      else add({ kind: "file", path: info.path, text: open ? text : `${text}\n`, open }, i);
    }
    i = end;
  }
  flush();
  return parts;
}

/** An answer with what was looked up and done on the way, each where it happened: between two parts, or within its words. */
export function weave(answer: string, steps: Step[] = []): (Part | { kind: "step"; step: Step })[] {
  const text = answer.replace(/\r/g, "");
  const starts: number[] = [];
  const parts = readAnswer(text, starts);
  const out: ReturnType<typeof weave> = [];
  let next = 0;
  const upTo = (at: number) => {
    while (next < steps.length && (steps[next].from ?? 0) <= at) out.push({ kind: "step", step: steps[next++] });
  };
  parts.forEach((part, i) => {
    let at = starts[i];
    const end = starts[i + 1] ?? text.length;
    upTo(at);
    if (part.kind !== "text" || !((steps[next]?.from ?? end) < end)) return void out.push(part);
    const say = (to: number) => {
      const words = text.slice(at, to).trim();
      if (words) out.push({ kind: "text", text: words });
      at = to;
    };
    while (next < steps.length && steps[next].from! < end) {
      say(steps[next].from!);
      upTo(at);
    }
    say(end);
  });
  upTo(Infinity);
  return out;
}

/** A whole page, not a piece of one quoted in a review. */
const isWhole = (t: string) => /<(!doctype|html|body)\b/i.test(t);

/**
 * The files in an answer, however it was written. Models forget the name of a file, or skip the fence: a whole page or
 * a drawing is one all the same, and so are the styles and the script written next to it.
 */
export function filesIn(text: string): FilePart[] {
  const named = readAnswer(text).filter(isFile);
  if (named.length) return named;
  const found: { lang: string; text: string; open: boolean }[] = [];
  for (const m of text.replace(/\r/g, "").matchAll(/^ {0,3}(`{3,}|~{3,})[ \t]*([\w+#-]*)[^\n]*\n([\s\S]*?)(^ {0,3}\1[`~]*[ \t]*$|$(?![\s\S]))/gm)) found.push({ lang: m[2].toLowerCase(), text: m[3], open: !m[4] });
  if (!found.length) {
    const bare = /<!doctype html[\s\S]*?(<\/html>|$(?![\s\S]))/i.exec(text) ?? /<svg\b[\s\S]*?(<\/svg>|$(?![\s\S]))/i.exec(text);
    if (bare) found.push({ lang: "", text: bare[0], open: !bare[1] });
  }
  const longest = (is: (f: (typeof found)[number]) => boolean) => found.filter(is).sort((a, b) => b.text.length - a.text.length)[0];
  const page = longest((f) => isWhole(f.text));
  const file = (path: string, f?: (typeof found)[number]) => (f ? [{ kind: "file" as const, path, text: f.text, open: f.open }] : []);
  if (!page) return file("drawing.svg", longest((f) => /^\s*(<\?xml[^>]*>\s*)?<svg\b/i.test(f.text)));
  const local = (re: RegExp) => re.exec(page.text)?.[1].replace(/^\.?\//, "");
  const css = local(/<link\b[^>]*\bhref=["']((?!https?:|\/\/)[^"']+\.css)["']/i);
  const js = local(/<script\b[^>]*\bsrc=["']((?!https?:|\/\/)[^"']+\.m?js)["']/i);
  return [
    ...file("index.html", page),
    ...(css && isPath(css) ? file(css, longest((f) => f.lang === "css")) : []),
    ...(js && isPath(js) ? file(js, longest((f) => /^(js|javascript|mjs)$/.test(f.lang))) : []),
  ];
}

// ---------- putting it in place ----------

export type Done = { path: string; act: "new" | "changed" | "same" | "deleted" | "missed"; plus: number; minus: number; note?: string; /** Which lines changed, and how many of them aren't kept here. */ rows?: Row[]; more?: number };

/** Where `find` stands in `text`, spaces at the ends of lines aside. null when nowhere, or in more than one place. */
function spot(text: string, find: string): [number, number] | null {
  if (!find.trim()) return null;
  const at = text.indexOf(find);
  if (at >= 0) return text.indexOf(find, at + 1) < 0 ? [at, at + find.length] : null;
  const lines = text.split("\n");
  const want = find.split("\n").map((l) => l.trim());
  let hit = -1;
  for (let i = 0; i + want.length <= lines.length; i++) {
    if (!want.every((w, n) => lines[i + n].trim() === w)) continue;
    if (hit >= 0) return null;
    hit = i;
  }
  if (hit < 0) return null;
  const from = lines.slice(0, hit).reduce((n, l) => n + l.length + 1, 0);
  return [from, from + lines.slice(hit, hit + want.length).join("\n").length];
}

const count = (text: string) => (text ? text.replace(/\n$/, "").split("\n").length : 0);

/** The project after an answer, and what became of each of its files. */
export function applyAnswer(files: CodeFile[], parts: Part[]): { files: CodeFile[]; done: Done[] } {
  const now = new Map(files.map((f) => [f.path, f.text]));
  const done: Done[] = [];
  for (const p of parts) {
    if (!isFile(p)) continue;
    const before = now.get(p.path);
    if (p.kind === "delete") {
      if (now.delete(p.path)) done.push({ path: p.path, act: "deleted", plus: 0, minus: count(before!) });
      continue;
    }
    let after = before ?? "";
    let missed = 0;
    if (p.kind === "file") after = p.text;
    else {
      if (before === undefined) {
        done.push({ path: p.path, act: "missed", plus: 0, minus: 0, note: "There is no such file" });
        continue;
      }
      for (const c of p.changes) {
        const at = spot(after, c.find);
        if (at) after = after.slice(0, at[0]) + c.replace + after.slice(at[1]);
        else missed++;
      }
      if (!p.changes.length) missed = 1;
    }
    now.set(p.path, after);
    const { plus, minus, rows, more } = before === undefined ? { plus: count(after), minus: 0 } : diff(before, after);
    const act = before === undefined ? "new" : missed && after === before ? "missed" : after === before ? "same" : "changed";
    done.push({ path: p.path, act, plus, minus, note: missed ? (missed === 1 ? "One change didn’t find its place" : `${missed} changes didn’t find their place`) : undefined, ...(act === "changed" && rows?.length && !before?.startsWith("data:") && { rows, more: more || undefined }) });
  }
  return { files: [...now].map(([path, text]) => ({ path, text })).sort(byPath), done };
}

/**
 * What the owner attached lies in no project. Once a file of the answer names it, it is put where that file looks for it.
 * `served`: the project has a folder public/ that its addresses start from.
 */
export function bring(files: CodeFile[], done: Done[], gifts: CodeFile[], served: boolean): CodeFile[] {
  const written = new Set(done.filter((d) => d.act === "new" || d.act === "changed").map((d) => d.path));
  const has = new Set(files.map((f) => f.path));
  const more: CodeFile[] = [];
  for (const g of gifts) {
    const find = new RegExp(`["'\u0060(=]((?:[^"'\u0060()\\s<>=]*/)?)${g.path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=["'\u0060)?#\\s>])`, "g");
    for (const f of files) {
      if (!written.has(f.path) || isPicture(f) || !f.text.includes(g.path)) continue;
      for (const [, before] of f.text.matchAll(find)) {
        if (/^(\w+:|\/\/)/.test(before)) continue;
        const beside = f.path.split("/").slice(0, -1);
        const inside = files.some((x) => x.path.startsWith("src/")) ? ["src"] : [];
        const [from, rest] = /^[@~]\//.test(before)
          ? [inside, before.slice(2)]
          : /^\.\.?\//.test(before)
            ? [beside, before]
            : before.startsWith("/") || served
              ? [served && !/^\/?public\//.test(before) ? ["public"] : [], before]
              : [/\.(html?|css|md)$/.test(f.path) ? beside : [], before];
        const to = [...from];
        for (const s of rest.split("/")) if (s === "..") to.pop();
          else if (s && s !== ".") to.push(s);
        const path = [...to, g.path].join("/");
        if (has.has(path) || !isPath(path) || files.length + more.length >= LIMIT.files) continue;
        has.add(path);
        more.push({ path, text: g.text });
      }
    }
  }
  return more.length ? [...files, ...more].sort(byPath) : files;
}

const rank = (p: string) => (p === "index.html" ? 0 : p.endsWith(".html") ? 1 : /\.(css|scss)$/.test(p) ? 2 : /\.(m?[jt]sx?)$/.test(p) ? 3 : 4);
export const byPath = (a: CodeFile, b: CodeFile) => rank(a.path) - rank(b.path) || a.path.localeCompare(b.path);

// ---------- pictures among the files ----------

/** Pictures live in the project as data addresses; everything else is text. */
export const isPicture = (f: CodeFile) => f.text.startsWith("data:image/");
/** What the model is told about them instead of a wall of letters. */
export const forModel = (files: CodeFile[]) => files.map((f) => (isPicture(f) ? { path: f.path, text: "(a picture; use it by its path)" } : f));

const svgAddress = (text: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
export const pictureAddress = (f: CodeFile) => (isPicture(f) ? f.text : f.path.endsWith(".svg") ? svgAddress(f.text) : null);

// ---------- the preview ----------

/*
 * The preview runs code a model wrote. It sits in an iframe with only scripts and forms allowed: another origin with no way to
 * the admin, its cookies or its storage. Its own policy closes the network too, and the page's frame-src keeps it
 * from going anywhere else.
 */
export const POLICY = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'";

/** Runs first inside the preview: hands its console and errors out, and stands in for the storage it doesn't have. */
export const LISTENER = (run: string) => `(()=>{
const say=(level,text)=>parent.postMessage({krixPreview:${JSON.stringify(run)},level,text:String(text).slice(0,2000)},"*");
// Files of their own (the bot's) are named; lines of a page that was put together say nothing.
const where=(e)=>{for(const l of String(e.stack||"").split("\\n")){const m=/^\\s*at (?:async )?(?:[^\\n]*? \\()?([\\w@.$()[\\]/ +~-]+?\\.(?:[cm]?[jt]sx?|vue|svelte)):(\\d+):\\d+/.exec(l);if(m&&!/bot-room|<anon|^node_modules/.test(m[1]))return " ("+m[1].trim().replace(/^\\/app\\//,"")+(/(vue|svelte)$/.test(m[1])?"":", line "+m[2])+")"}return ""};
const show=(v)=>{if(typeof v==="string")return v;if(v instanceof Error)return v.name+": "+v.message+where(v);try{return JSON.stringify(v)??String(v)}catch{return String(v)}};
// "%s" stands for the next thing said, as in every console.
const fill=(a)=>{let i=1;const t=typeof a[0]==="string"&&/%[sdifoOjc]/.test(a[0])?a[0].replace(/%([sdifoOjc])/g,(x,k)=>i<a.length?k==="c"?(i++,""):show(a[i++]):x):null;return(t===null?a.map(show):[t,...a.slice(i).map(show)]).join(" ")};
for(const k of ["log","info","warn","error","debug"]){const was=console[k];console[k]=(...a)=>{say(k==="error"?"error":k==="warn"?"warn":"log",fill(a));was.apply(console,a)}}
addEventListener("error",(e)=>{if(e.message)say("error",e.message+(where(e.error||{})||(/^\\w[^:]*$/.test(e.filename||"")?" ("+e.filename+", line "+e.lineno+")":"")))});
addEventListener("unhandledrejection",(e)=>say("error","Unhandled: "+show(e.reason)));
addEventListener("securitypolicyviolation",(e)=>say("warn","Blocked, the preview has no network: "+(e.blockedURI||e.violatedDirective)));
for(const name of ["localStorage","sessionStorage"]){const m=new Map();try{Object.defineProperty(window,name,{value:{getItem:(k)=>m.has(String(k))?m.get(String(k)):null,setItem:(k,v)=>void m.set(String(k),String(v)),removeItem:(k)=>void m.delete(String(k)),clear:()=>m.clear(),key:(i)=>[...m.keys()][i]??null,get length(){return m.size}}})}catch{}}
addEventListener("load",()=>say("ready",""));
// Keys pressed on the screen beside the page, and an element somebody wants to point at.
let picks=false,box;
const drop=()=>{picks=false;box&&box.remove();box=null};
const label=(el)=>{const t=el.tagName.toLowerCase();const c=typeof el.className==="string"&&el.className.trim().split(/\\s+/)[0];return t+(el.id?"#"+el.id:c?"."+c:"")};
addEventListener("message",(e)=>{const d=e.data;if(e.source!==parent||!d||d.krixPreview!==${JSON.stringify(run)})return;
if(d.key){const at=document.activeElement&&document.activeElement!==document.documentElement?document.activeElement:document.body||document;const k=new KeyboardEvent(d.type,{key:d.key,code:d.code,bubbles:true,cancelable:true,repeat:d.repeat===true});for(const n of ["keyCode","which"])Object.defineProperty(k,n,{value:d.n});at.dispatchEvent(k)}
if(typeof d.eyes==="string"&&!window.__eyes){window.__eyes=1;const s=document.createElement("script");s.dataset.run=${JSON.stringify(run)};s.dataset.live="1";s.textContent=d.eyes;document.documentElement.append(s)}
if("pick" in d){if(d.pick)picks=true;else drop()}
if("fps" in d)count(d.fps)});
let beat=0;
function count(on){cancelAnimationFrame(beat);if(!on)return;let n=0,from=performance.now();const tick=(t)=>{n++;if(t-from>=1000){say("fps",Math.round(n*1000/(t-from)));n=0;from=t}beat=requestAnimationFrame(tick)};beat=requestAnimationFrame(tick)}
addEventListener("pointermove",(e)=>{if(!picks||!(e.target instanceof Element))return;if(!box){box=document.createElement("div");box.style.cssText="position:fixed;z-index:2147483647;pointer-events:none;outline:2px solid #fff;box-shadow:0 0 0 4px #000;border-radius:2px";document.documentElement.append(box)}const r=e.target.getBoundingClientRect();Object.assign(box.style,{left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"})},true);
for(const n of ["pointerdown","mousedown","pointerup","mouseup","touchstart"])addEventListener(n,(e)=>{if(picks){if(n!=="touchstart")e.preventDefault();e.stopImmediatePropagation()}},{capture:true,passive:false});
addEventListener("click",(e)=>{if(!picks)return;e.preventDefault();e.stopImmediatePropagation();const el=e.target;const up=el.parentElement;drop();parent.postMessage({krixPreview:${JSON.stringify(run)},level:"pick",text:JSON.stringify([(up&&up!==document.body&&up!==document.documentElement?label(up)+" > ":"")+label(el),(el.innerText||el.alt||"").trim().slice(0,60)])},"*")},true);
})();`;

const clean = (href: string) => decodeURIComponent(href.trim().replace(/^\.?\//, "").replace(/[?#].*$/, ""));

/** One page with everything in it, or null when the project has nothing to show. */
export function buildPreview(files: CodeFile[], run: string): string | null {
  const page = files.find((f) => f.path === "index.html") ?? files.find((f) => f.path.endsWith(".html"));
  const get = (href: string) => {
    let path = href;
    try {
      path = clean(href);
    } catch {
      /* taken as it stands */
    }
    return files.find((f) => f.path === path) ?? files.find((f) => f.path.endsWith(`/${path}`));
  };
  const css = (text: string) =>
    text.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (all, _q, href: string) => {
      const f = get(href);
      const to = f && pictureAddress(f);
      return to ? `url("${to}")` : all;
    });
  // "</script" inside a string would end the block early.
  const js = (text: string) => text.replace(/<\/(script)/gi, "<\\/$1");
  const attr = (tag: string, name: string) => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag)?.slice(1).find((v) => v !== undefined);

  let html: string;
  if (page) {
    html = page.text
      .replace(/<link\b[^>]*>/gi, (tag) => {
        const href = /stylesheet/i.test(attr(tag, "rel") ?? "") && attr(tag, "href");
        const f = href && get(href);
        return f ? `<style>\n${css(f.text).replace(/<\/(style)/gi, "<\\/$1")}\n</style>` : tag;
      })
      .replace(/<script\b[^>]*\bsrc\s*=[^>]*>\s*<\/script>/gi, (tag) => {
        const f = get(attr(tag, "src") ?? "");
        if (!f) return tag;
        // An inline script doesn't wait for the page by itself, as `defer` and modules do.
        const late = /\bdefer\b/i.test(tag);
        const isModule = /type\s*=\s*["']?module/i.test(tag) || late;
        return `<script${isModule ? ' type="module"' : ""}>${js(f.text)}\n//# sourceURL=${f.path}\n</script>`;
      })
      .replace(/<(?:img|source|image|use)\b[^>]*>/gi, (tag) =>
        tag.replace(/\b(src|href)\s*=\s*(["'])([^"']+)\2/i, (all, name: string, _q, href: string) => {
          const f = get(href);
          const to = f && pictureAddress(f);
          return to ? `${name}="${to}"` : all;
        }),
      )
      .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_a, a: string, b: string, c: string) => a + css(b) + c);
  } else {
    const art = files.find((f) => f.path.endsWith(".svg"));
    if (!art) return null;
    html = `<!doctype html><title>${art.path.replace(/[<&]/g, "")}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#141414}img{width:min(70vmin,520px);height:min(70vmin,520px);object-fit:contain}</style><img alt="" src="${svgAddress(art.text)}">`;
  }
  const head = `<meta http-equiv="Content-Security-Policy" content="${POLICY}"><script>${LISTENER(run)}</script>`;
  if (/<head\b[^>]*>/i.test(html)) return html.replace(/<head\b[^>]*>/i, (m) => m + head);
  if (/<!doctype[^>]*>/i.test(html)) return html.replace(/<!doctype[^>]*>/i, (m) => m + head);
  return `<!doctype html>${head}${html}`;
}

// ---------- the download ----------

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc(b: Uint8Array) {
  let c = 0xffffffff;
  for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function bytesOf(f: CodeFile): Uint8Array<ArrayBuffer> {
  const m = isPicture(f) ? /^data:[^,]*;base64,(.*)$/.exec(f.text) : null;
  return m ? Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)) : new TextEncoder().encode(f.text);
}

/** A ZIP without compression: every program can open it, and it takes forty lines instead of a library. */
export function zip(files: CodeFile[], /** Everything lies in it. */ folder = ""): Blob {
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const day = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const out: Uint8Array<ArrayBuffer>[] = [];
  const index: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  const pack = (parts: [number, 2 | 4][]) => {
    const b = new Uint8Array(parts.reduce((n, [, s]) => n + s, 0));
    const v = new DataView(b.buffer);
    let i = 0;
    for (const [n, s] of parts) {
      if (s === 2) v.setUint16(i, n, true);
      else v.setUint32(i, n >>> 0, true);
      i += s;
    }
    return b;
  };
  for (const f of files) {
    const name = new TextEncoder().encode(folder ? `${folder}/${f.path}` : f.path);
    const data = bytesOf(f);
    // Bit 11: the name is UTF-8.
    const same: [number, 2 | 4][] = [[20, 2], [0x800, 2], [0, 2], [time, 2], [day, 2], [crc(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
    const head = pack([[0x04034b50, 4], ...same]);
    out.push(head, name, data);
    index.push(pack([[0x02014b50, 4], [20, 2], ...same, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]]), name);
    at += head.length + name.length + data.length;
  }
  const size = index.reduce((n, b) => n + b.length, 0);
  return new Blob([...out, ...index, pack([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2]])], { type: "application/zip" });
}

export function download(what: Blob | string, name: string) {
  const url = typeof what === "string" ? what : URL.createObjectURL(what);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  if (typeof what !== "string") setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const fileName = (title: string) => title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "project";

/** Words of a question that say nothing about what is being made. */
const FILLER = new Set(
  `a an the for me my to in on of with and or that which this it is are be so i you we can could would please make create build write do give want need new some from
  zrob zrobic stworz napisz zbuduj dla mnie mi moj moja moje na w we z ze do o od i oraz a ale to ten ta te jest ktory ktora ktore zeby aby chce chcialbym chcialabym prosze nowy nowa nowe jakis jakas jakies`.split(/\s+/),
);
/** What a question is about, in up to four words: "make for me a script to open a door" is script-open-door. */
const gist = (title: string) => {
  const all = title.split(/\s+/).map(slug).filter(Boolean);
  const left = all.filter((w) => !FILLER.has(w));
  return slug((left.length ? left : all).slice(0, 4).join(" "));
};

/** What a project's folder is called when nobody named it: after its package, its page or its README, else its title. */
export function folderName(files: CodeFile[], title = ""): string {
  const text = (p: string) => files.find((f) => f.path === p)?.text ?? "";
  // "Tide clock | Home" is Tide clock.
  const plain = (s?: string) =>
    slug((s ?? "").split(/\s[|–—·:-]\s|: /)[0].replace(/&\w+;/g, " "))
      .split("-")
      .slice(0, 4)
      .join("-");
  return (
    plain(/"name"\s*:\s*"([^"]+)"/.exec(text("package.json"))?.[1]) ||
    plain(/<title>([^<]+)<\/title>/i.exec(text("index.html"))?.[1]) ||
    plain(/^#\s+(.+)$/m.exec(text("README.md"))?.[1]) ||
    gist(title)
  );
}
