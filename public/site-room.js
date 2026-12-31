/*
 * The workshop's own small bundler and server: it runs a project of Next.js, React, Vue, Svelte and others inside the
 * closed frame of the preview (src/lib/code/site.ts puts the page together). There is no network in there, so the
 * libraries come along from public/kit, and what a server would do (server components, route handlers, actions,
 * loaders) is done right here.
 */
(() => {
  "use strict";
  const { run, files, kind, path: first } = window.__site;
  const ORIGIN = "http://localhost:3000";
  const tell = (level, text) => parent.postMessage({ krixPreview: run, level, text: String(text) }, "*");
  const has = (p) => Object.prototype.hasOwnProperty.call(files, p);
  const isObject = (v) => v !== null && typeof v === "object";

  // ---------- telling what went wrong ----------

  let sheet;
  /** Shown over the page as well, when nothing else is to be seen. */
  function fail(e, over = true) {
    if (e?.__told) return;
    const text = e instanceof Error ? e.message : String(e);
    if (isObject(e)) try { e.__told = true; } catch { /* frozen */ }
    if (!over || !e?.__shown) console.error(e instanceof Error ? e : text);
    if (!over) return;
    sheet?.remove();
    sheet = document.createElement("div");
    sheet.style.cssText = "position:fixed;inset:0;z-index:2147483646;overflow:auto;background:#000;color:#fff;font:14px/1.6 ui-sans-serif,system-ui,sans-serif;padding:max(24px,8vh) max(20px,8vw)";
    const h = document.createElement("p");
    h.textContent = "This page couldn’t run";
    h.style.cssText = "margin:0 0 10px;font-weight:600;font-size:17px";
    const p = document.createElement("pre");
    p.textContent = text;
    p.style.cssText = "margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.6 ui-monospace,monospace;color:#c8c8c8";
    sheet.append(h, p);
    document.documentElement.append(sheet);
  }
  // A mistake that leaves nothing on the page: say it there, not only in the console.
  const bare = (e) => setTimeout(() => { if (e && !sheet && document.body && !document.body.innerText.trim() && !document.querySelector("canvas, svg, img, video, input, button")) { fail(isObject(e) ? Object.assign(e, { __told: false, __shown: true }) : e, true); } }, 150);
  const quiet = (e) => isObject(e) && typeof e.digest === "string";
  addEventListener("error", (e) => quiet(e.error) || bare(e.error));
  addEventListener("unhandledrejection", (e) => quiet(e.reason) || bare(e.reason));
  const clearSheet = () => { sheet?.remove(); sheet = null; };

  // ---------- the address: a page of its own, though the frame has none ----------

  const at = { url: new URL(ORIGIN + (/^\/(?!\/)/.test(first || "") ? first : "/")) };
  const entries = [{ url: at.url.href, state: null }];
  let index = 0;
  /** Set by whoever draws pages by themselves: goes to an address as a click on a link would. */
  let visit = null;
  const said = () => tell("path", JSON.stringify([at.url.pathname + at.url.search + at.url.hash, index > 0, index < entries.length - 1]));
  const place = (u) => { at.url = new URL(u, at.url); said(); };
  const pop = () => dispatchEvent(new PopStateEvent("popstate", { state: entries[index].state }));
  const history = {
    get length() { return entries.length; },
    get state() { return entries[index].state; },
    scrollRestoration: "auto",
    pushState(state, _t, u) { const url = new URL(u ?? at.url.href, at.url).href; entries.splice(++index, Infinity, { url, state }); place(url); },
    replaceState(state, _t, u) { const url = new URL(u ?? at.url.href, at.url).href; entries[index] = { url, state }; place(url); },
    go(n = 0) { const to = index + n; if (!n) return reload(); if (!entries[to]) return; setTimeout(() => { index = to; place(entries[to].url); pop(); }); },
    back() { history.go(-1); },
    forward() { history.go(1); },
  };
  const reload = () => tell("reload", "");
  const leave = (u, replace) => {
    const url = new URL(u, at.url);
    if (url.origin !== ORIGIN) return console.warn(`This would leave the preview: ${url.href}`);
    const same = url.pathname + url.search === at.url.pathname + at.url.search;
    history[replace ? "replaceState" : "pushState"](null, "", url.href);
    if (same && url.hash) return document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView();
    if (visit) visit(); else pop();
  };
  const location = {
    get href() { return at.url.href; }, set href(v) { leave(v); },
    get pathname() { return at.url.pathname; }, set pathname(v) { leave(v); },
    get search() { return at.url.search; }, set search(v) { leave(at.url.pathname + "?" + String(v).replace(/^\?/, "")); },
    get hash() { return at.url.hash; }, set hash(v) { leave("#" + String(v).replace(/^#/, "")); dispatchEvent(new HashChangeEvent("hashchange")); },
    origin: ORIGIN, protocol: "http:", host: "localhost:3000", hostname: "localhost", port: "3000", ancestorOrigins: [],
    assign: (u) => leave(u), replace: (u) => leave(u, true), reload, toString: () => at.url.href,
  };
  const real = window;
  const bound = new Map();
  /** The window as a project sees it: the same one, with the address of the preview. */
  const win = new Proxy(real, {
    get(_t, k) {
      if (k === "location") return location;
      if (k === "history") return history;
      if (k === "window" || k === "self" || k === "globalThis" || k === "top" || k === "parent") return win;
      const v = real[k];
      if (typeof v !== "function" || typeof k !== "string" || !/^[a-z]/.test(k) || v.prototype) return v;
      if (bound.get(k)?.[0] !== v) bound.set(k, [v, v.bind(real)]);
      return bound.get(k)[1];
    },
    set(_t, k, v) { if (k === "location") leave(v); else real[k] = v; return true; },
    has: (_t, k) => k in real,
    getOwnPropertyDescriptor: (_t, k) => { const d = Reflect.getOwnPropertyDescriptor(real, k); return d && { ...d, configurable: true }; },
  });
  addEventListener("message", (e) => {
    const d = e.data;
    if (e.source !== parent || !d || d.krixPreview !== run) return;
    if (typeof d.go === "string") leave(d.go);
    if (typeof d.step === "number") history.go(d.step);
  });
  // A plain link stays inside, whatever draws the page. Links that take care of themselves have stopped the event by now.
  addEventListener("click", (e) => {
    const a = e.target instanceof Element && e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey) return;
    const to = a.getAttribute("href");
    e.preventDefault();
    if (/^(mailto|tel|javascript):/i.test(to)) return;
    const url = new URL(to, at.url);
    if (url.origin !== ORIGIN) return console.log(`A link to ${url.href}. The preview stays on its own pages.`);
    leave(url.href);
  });
  addEventListener("popstate", () => visit?.(true));

  // ---------- pictures and other files, by their path ----------

  const TYPES = { svg: "image/svg+xml", json: "application/json", txt: "text/plain", html: "text/html", xml: "application/xml", css: "text/css", js: "text/javascript", md: "text/markdown", webmanifest: "application/manifest+json" };
  const typeOf = (p) => TYPES[p.split(".").pop().toLowerCase()] ?? "text/plain";
  const address = (p) => (files[p].startsWith("data:") ? files[p] : `data:${typeOf(p)};charset=utf-8,${encodeURIComponent(files[p])}`);
  const PUBLIC = ["public/", "static/", ""];
  const publicFile = (href) => { let p; try { p = decodeURIComponent(new URL(href, ORIGIN).pathname).slice(1); } catch { return; } return p ? PUBLIC.map((d) => d + p).find(has) : undefined; };
  const asset = (href) => { if (typeof href !== "string" || /^(data|blob):/.test(href)) return href; let u; try { u = new URL(href, at.url); } catch { return href; } const p = u.origin === ORIGIN && publicFile(u.href); return p ? address(p) : href; };
  const swap = (el) => { for (const n of ["src", "href", "poster"]) { const v = el.getAttribute(n); if (!v || (n === "href" && !/^(image|use|link)$/i.test(el.localName)) || el.localName === "script" || el.localName === "iframe") continue; const to = asset(v); if (to !== v) el.setAttribute(n, to); } };
  new MutationObserver((list) => { for (const m of list) { if (m.type === "attributes") swap(m.target); else for (const n of m.addedNodes) if (n.nodeType === 1) { swap(n); n.querySelectorAll("[src],[poster],image[href],use[href]").forEach(swap); } } }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["src", "poster"] });

  // ---------- styles ----------

  const styled = new Map();
  const TAILWIND = /@tailwind\b|@import\s+["']tailwindcss|@apply\b|@theme\b|@utility\b|@custom-variant\b|@reference\b|@layer\s+(base|components|utilities)\s*\{/;
  const putStyle = (id, text, wind) => {
    let el = styled.get(id);
    if (!el) { el = document.createElement("style"); el.dataset.from = id; styled.set(id, el); (document.head ?? document.documentElement).append(el); }
    if (wind) el.type = "text/tailwindcss";
    el.textContent = text;
  };
  const cssUrls = (text, from) => text.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (all, _q, href) => { const p = /^(data:|https?:|#)/.test(href) ? null : (find(from, href) ?? publicFile(href)); return p ? `url("${address(p)}")` : all; });
  /** What Sass is used for most: variables, comments and nesting. The last one browsers do themselves. */
  const sass = (text) => {
    const vars = {};
    text = text.replace(/^[ \t]*\/\/.*$/gm, "").replace(/^\s*(\$[\w-]+)\s*:\s*([^;]+?)(?:\s*!default)?;/gm, (_a, k, v) => ((vars[k] = v), ""));
    for (let i = 0; i < 4; i++) text = text.replace(/#\{\s*(\$[\w-]+)\s*\}|(\$[\w-]+)/g, (a, x, y) => vars[x ?? y] ?? a);
    return text;
  };
  const joinCss = (path, seen = new Set()) => {
    if (seen.has(path)) return "";
    seen.add(path);
    let text = files[path];
    if (/\.(scss|sass)$/.test(path)) text = sass(text);
    text = text.replace(/@(?:import|use)\s+(?:url\()?\s*["']([^"']+)["']\s*\)?([^;]*);/g, (all, href, rest) => {
      const p = find(path, href) ?? find(path, `./${href}`) ?? find(path, `./_${href}.scss`);
      if (p) return joinCss(p, seen);
      if (/^tailwindcss(\/|$)/.test(href)) return all;
      return /^https?:/.test(href) ? "" : `/* ${href}${rest.replace(/\*\//g, "")} isn't part of the preview */`;
    });
    return cssUrls(text, path);
  };
  /** Version 3 of Tailwind, said in the words of version 4. */
  const wind = (text) => {
    text = text.replace(/@(plugin|source|config|reference)\s+[^;{]+;/g, "").replace(/@tailwind\s+base\s*;/g, "@import \"tailwindcss\";").replace(/@tailwind\s+(components|utilities|screens|variants)\s*;/g, "");
    return text;
  };
  let theme = null;
  const windTheme = () => {
    if (theme !== null) return theme;
    theme = "";
    const conf = Object.keys(files).find((p) => /^tailwind\.config\.[cm]?[jt]s$/.test(p));
    if (!conf) return theme;
    try {
      let c = need(conf);
      c = c.default ?? c;
      const t = c.theme ?? {};
      const out = [];
      const walk = (o, name) => { for (const [k, v] of Object.entries(o ?? {})) { const n = k === "DEFAULT" ? name : `${name}-${k}`; if (isObject(v) && !Array.isArray(v)) walk(v, n); else if (typeof v === "string" || Array.isArray(v)) out.push(`${n}: ${Array.isArray(v) ? v.flat().filter((x) => typeof x === "string").join(", ") : v.replace(/\s*\/\s*<alpha-value>/, "")};`); } };
      for (const [key, name] of [["colors", "--color"], ["fontFamily", "--font"], ["borderRadius", "--radius"], ["boxShadow", "--shadow"], ["screens", "--breakpoint"], ["spacing", "--spacing"], ["animation", "--animate"], ["maxWidth", "--container"]]) for (const from of [t[key], t.extend?.[key]]) if (isObject(from)) walk(from, name);
      const frames = { ...t.keyframes, ...t.extend?.keyframes };
      const css = (o) => Object.entries(o).map(([k, v]) => (isObject(v) ? `${k}{${css(v)}}` : `${k.replace(/[A-Z]/g, (x) => `-${x.toLowerCase()}`)}:${v};`)).join("");
      theme = `@theme{${out.join("")}}${Object.entries(frames).map(([k, v]) => `@keyframes ${k}{${css(v)}}`).join("")}`;
      if (String(c.darkMode).startsWith("class")) theme += "@custom-variant dark (&:where(.dark, .dark *));";
    } catch (e) { console.warn(`${conf}: ${e.message}`); }
    return theme;
  };
  const useStyle = (id, text) => { if (TAILWIND.test(text)) { startWind(); putStyle(id, wind(text) + (/@tailwind\b|@import\s+["']tailwindcss/.test(text) ? windTheme() : ""), true); } else putStyle(id, text); };
  let windy = false;
  const startWind = () => { if (windy || !window.__tailwind) return; windy = true; window.__tailwind(); };
  const hash = (s) => { let h = 5381; for (const c of s) h = (h * 33) ^ c.charCodeAt(0); return (h >>> 0).toString(36).slice(0, 5); };
  const cssModule = (path) => {
    const names = {};
    const text = joinCss(path);
    const tail = hash(path);
    // Names are only looked for outside of strings, brackets and declarations.
    const out = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/:global\(([^)]*)\)/g, "$1").replace(/"[^"]*"|'[^']*'|\([^()]*\d[^()]*\)|\.(-?[A-Za-z_][\w-]*)(?=[^{};]*\{)/g, (all, n) => (n ? `.${(names[n] = `${n}_${tail}`)}` : all)).replace(/composes\s*:[^;]+;/g, "");
    for (const m of text.matchAll(/\.(-?[A-Za-z_][\w-]*)\s*\{[^}]*composes\s*:\s*([\w\s-]+?)\s*;/g)) names[m[1]] += ` ${m[2].split(/\s+/).map((n) => names[n] ?? n).join(" ")}`;
    useStyle(path, out);
    return { ...names, __esModule: true, default: names };
  };

  // ---------- finding a file ----------

  const ENDS = ["", ".tsx", ".ts", ".jsx", ".js", ".mjs", ".cjs", ".vue", ".svelte", ".json", ".css", ".scss", ".mdx", ".svelte.ts", ".svelte.js", "/index.tsx", "/index.ts", "/index.jsx", "/index.js", "/index.vue"];
  const readJson = (p) => { if (!has(p)) return {}; try { return JSON.parse(files[p]); } catch { try { return JSON.parse(files[p].replace(/("(?:\\.|[^"\\])*")|\/\/.*$|\/\*[\s\S]*?\*\//gm, "$1").replace(/,(\s*[}\]])/g, "$1")); } catch { return {}; } } };
  const paths = (() => {
    const all = [];
    for (const c of ["tsconfig.json", "jsconfig.json", "tsconfig.app.json"]) { const o = readJson(c).compilerOptions ?? {}; const base = (o.baseUrl ?? ".").replace(/^\.\/?/, ""); for (const [k, v] of Object.entries(o.paths ?? {})) all.push([k.replace(/\*$/, ""), [v].flat().map((x) => (base ? `${base}/` : "") + String(x).replace(/^\.\//, "").replace(/\*$/, ""))]); }
    return [...all, ["$lib/", ["src/lib/"]], ["$lib", ["src/lib/index"]], ["@/", ["src/", "app/", ""]], ["~/", ["app/", "src/", ""]], ["~~/", [""]], ["@@/", [""]], ["#shared/", ["shared/"]]];
  })();
  const plain = (p) => { const out = []; for (const s of p.split("/")) if (s === "..") out.pop(); else if (s && s !== ".") out.push(s); return out.join("/"); };
  const tries = (p) => { p = plain(p); const hit = ENDS.map((e) => p + e).find(has); if (hit) return hit; const js = /\.([cm]?)js(x?)$/.exec(p); return js ? [".ts", ".tsx"].map((e) => p.slice(0, js.index) + e).find(has) : undefined; };
  function find(from, spec) {
    spec = spec.replace(/[?#].*$/, "");
    if (spec.startsWith(".")) return tries(`${from.includes("/") ? from.slice(0, from.lastIndexOf("/")) : ""}/${spec}`);
    if (spec.startsWith("/")) return tries(spec) ?? publicFile(spec);
    for (const [k, to] of paths) if (k && spec.startsWith(k)) for (const t of to) { const p = tries(t + spec.slice(k.length)); if (p) return p; }
    return undefined;
  }

  // ---------- packages ----------

  const kit = new Map();
  for (const [names, make] of window.__kit) { let got; for (const n of names) kit.set(n, () => { if (!got) { const m = { exports: {} }; make((d) => pack(d), m, m.exports, win, document, location, history); got = m.exports; } return got[n]; }); }
  /** What stands in for a package: made when somebody asks for it. */
  const stand = new Map();
  const ready = new Map();
  /** Of client libraries: server components hand these on instead of calling them. */
  const clients = new WeakSet();
  const mark = (m, deep = 1) => { if (!isObject(m) && typeof m !== "function") return; for (const k of Object.keys(m)) { let v; try { v = m[k]; } catch { continue; } if (typeof v === "function") clients.add(v); else if (deep && isObject(v) && !v.$$typeof) mark(v, deep - 1); } };
  function pack(name) {
    if (ready.has(name)) return ready.get(name);
    const make = stand.get(name) ?? kit.get(name) ?? stand.get(name.replace(/^node:/, "")) ?? [...stand].find(([k]) => k.endsWith("/*") && name.startsWith(k.slice(0, -1)))?.[1];
    if (!make) { const e = new Error(`The preview doesn’t have the package “${name}”.`); e.missing = name; throw e; }
    const m = make(name);
    if (!/^(react|preact|vue|svelte)(\/|$)/.test(name)) mark(m);
    ready.set(name, m);
    return m;
  }
  const esm = (o) => Object.assign(o, { __esModule: true, default: o.default ?? o });

  // ---------- running a file ----------

  if (kind === "preact") for (const n of ["react", "react-dom", "react-dom/client"]) stand.set(n, () => { const c = pack("preact/compat"); return { ...c, __esModule: true, default: c, createRoot: (el) => ({ render: (v) => c.render(v, el), unmount: () => c.render(null, el) }) }; });
  // Words of a library to itself, not about the project.
  for (const k of ["info", "error", "warn"]) { const was = console[k]; console[k] = (...a) => { if (typeof a[0] === "string" && /React DevTools|Encountered a script tag while rendering|cdn\.tailwindcss|development build of Vue|<Suspense> is an experimental|Invalid hook call|You are running a development/.test(a[0])) return; was.apply(console, a); }; }

  const env = { NODE_ENV: "development", PORT: "3000", NEXT_PUBLIC_SITE_URL: ORIGIN };
  for (const p of [".env.example", ".env", ".env.development", ".env.local"]) if (has(p)) for (const m of files[p].matchAll(/^\s*(?:export\s+)?([\w.]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|(.*?))\s*$/gm)) env[m[1]] = m[2] ?? m[3] ?? m[4] ?? "";
  const process = { env, argv: ["node", "index.js"], platform: "linux", version: "v22.12.0", versions: { node: "22.12.0" }, browser: true, cwd: () => "/", exit() {}, on() {}, once() {}, uptime: () => performance.now() / 1000, memoryUsage: () => ({ rss: 6e7, heapUsed: 3e7, heapTotal: 5e7 }), nextTick: (f, ...a) => queueMicrotask(() => f(...a)), hrtime: Object.assign(() => [Math.floor(performance.now() / 1000), 0], { bigint: () => BigInt(Math.round(performance.now() * 1e6)) }), stdout: { write: (s) => console.log(String(s).replace(/\n$/, "")) } };
  const Buffer = { from: (v, how) => { const b = typeof v === "string" ? (how === "base64" ? Uint8Array.from(atob(v), (c) => c.charCodeAt(0)) : how === "hex" ? Uint8Array.from(v.match(/../g) ?? [], (x) => parseInt(x, 16)) : new TextEncoder().encode(v)) : new Uint8Array(v); b.toString = (to) => (to === "base64" ? btoa(String.fromCharCode(...b)) : to === "hex" ? [...b].map((x) => x.toString(16).padStart(2, "0")).join("") : new TextDecoder().decode(b)); return b; }, isBuffer: (b) => b instanceof Uint8Array };

  const JSX = kind === "preact" ? "preact" : "react";
  const { transform } = pack("sucrase");
  const line = (e) => String(e?.message ?? e).replace(/^Error transforming [^:]*: /, "").replace(/\((\d+):\d+\)/, "(line $1)");
  function compile(path, text, ts) {
    try {
      const code = transform(text.replace(/^#!.*/, ""), { transforms: [...(ts ? ["typescript"] : []), ...(/\.(tsx|jsx|js|mjs|mdx)$/.test(path) ? ["jsx"] : []), "imports"], jsxRuntime: "automatic", jsxImportSource: jsxFrom(text), filePath: path, disableESTransforms: true, production: true }).code;
      return code.replace(/\bimport\.meta\b/g, "__meta").replaceAll("Promise.resolve().then(() => _interopRequireWildcard(require(", "__meta.load(() => _interopRequireWildcard(require(");
    } catch (e) { throw Object.assign(new Error(`${path}: ${line(e)}`), { name: "SyntaxError" }); }
  }
  const jsxFrom = (text) => /@jsxImportSource\s+(\S+)/.exec(text)?.[1] ?? (kind === "server" ? "hono/jsx" : JSX);
  const meta = (path) => ({
    env: { ...env, MODE: "development", DEV: true, PROD: false, SSR: false, BASE_URL: "/" },
    url: `${ORIGIN}/${path}`, client: true, server: false, hot: undefined,
    load: (f) => new Promise((ok) => setTimeout(ok)).then(f),
    resolve: (s) => find(path, s) ?? s,
    glob: (what, o = {}) => {
      const all = {};
      for (const g of [what].flat()) {
        const abs = g.startsWith("/") ? g.slice(1) : g.startsWith(".") ? plain(`${path.slice(0, path.lastIndexOf("/") + 1)}${g}`) : paths.filter(([k]) => k && g.startsWith(k)).map(([k, t]) => t[0] + g.slice(k.length))[0] ?? g;
        const re = new RegExp(`^${abs.replace(/[.+^$()|[\]\\]/g, "\\$&").replace(/\{([^}]*)\}/g, (_a, x) => `(${x.replace(/,/g, "|")})`).replace(/\*\*\/?/g, "\0").replace(/\*/g, "[^/]*").replace(/\0/g, "(?:.*/)?")}$`);
        const dir = path.split("/").slice(0, -1);
        for (const p of Object.keys(files)) if (re.test(p)) { const key = g.startsWith("/") ? `/${p}` : (() => { const a = p.split("/"); let i = 0; while (i < dir.length && a[i] === dir[i]) i++; return (i < dir.length ? "../".repeat(dir.length - i) : "./") + a.slice(i).join("/"); })(); const get = () => { const m = /raw/.test(String(o.query ?? o.as ?? "")) ? { default: files[p] } : need(p); return o.import ? m[o.import] : m; }; all[key] = o.eager ? get() : async () => get(); }
      }
      return all;
    },
  });

  const mods = new Map();
  /** Which files say "use client" or "use server" at their top. */
  const says = (p) => /^(?:\s|\/\/[^\n]*\n|\/\*(?:[^*]|\*(?!\/))*\*\/)*["']use (client|server)["']/.exec(files[p])?.[1];
  let act = (f) => f;
  function need(path, how = "") {
    const key = path + how;
    if (mods.has(key)) return mods.get(key).exports;
    const m = { exports: {} };
    mods.set(key, m);
    try { load(path, how, m); } catch (e) { mods.delete(key); throw e; }
    return m.exports;
  }
  function load(path, how, m) {
    const text = files[path];
    if (/[?&]raw\b/.test(how)) return void (m.exports = esm({ default: text }));
    if (/\.module\.(css|scss|sass)$/.test(path)) return void (m.exports = cssModule(path));
    if (/\.(css|scss|sass)$/.test(path)) { const css = joinCss(path); if (!/[?&](inline|url)\b/.test(how)) useStyle(path, css); return void (m.exports = esm({ default: css })); }
    if (path.endsWith(".json")) return void (m.exports = Object.assign({}, readJson(path), { __esModule: true, default: readJson(path) }));
    if (text.startsWith("data:") || /\.(svg|png|jpe?g|gif|webp|avif|ico|mp3|mp4|webm|woff2?|ttf|otf|txt|md)$/.test(path)) {
      if (path.endsWith(".svg") && (/[?&](react|component)\b/.test(how))) return void (m.exports = esm({ default: svgPart(text) }));
      const src = address(path);
      const box = /viewBox=["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(text);
      return void (m.exports = esm({ default: kind === "next" && !/[?&]url\b/.test(how) ? { src, width: box ? +box[1] : undefined, height: box ? +box[2] : undefined, blurDataURL: src } : src, ReactComponent: path.endsWith(".svg") ? svgPart(text) : undefined }));
    }
    let code;
    if (path.endsWith(".vue")) code = compile(path, vuePart(path, text), true);
    else if (path.endsWith(".svelte")) code = compile(path, sveltePart(path, text), false);
    else if (/\.svelte\.[jt]s$/.test(path)) code = compile(path, svelteModule(path, text), false);
    else if (/\.[cm]?[jt]sx?$/.test(path)) code = compile(path, auto(path, text), /\.[cm]?tsx?$/.test(path));
    else throw new Error(`${path}: the preview can’t open this kind of file.`);
    runCode(path, code, m);
    if (says(path) === "client") mark(m.exports, 0);
    if (says(path) === "server") for (const [k, v] of Object.entries(m.exports)) if (typeof v === "function") m.exports = { ...m.exports, [k]: act(v) };
  }
  function runCode(path, code, m, later) {
    const require = (spec) => {
      if (/^(server|client)-only$/.test(spec)) return {};
      const how = /[?].*$/.exec(spec)?.[0] ?? "";
      const p = find(path, spec);
      if (p) return need(p, how);
      if (/^[./]|^(@|~|\$lib)\//.test(spec)) throw new Error(`${path}: there is no file “${spec}”.`);
      if (/\.(css|scss)$/.test(spec)) return {};
      try { return pack(spec); } catch (e) { if (e.missing === spec) e.message = `${path}: ${e.message}`; throw e; }
    };
    const f = __value(`(${later ? "async " : ""}function(exports,require,module,__filename,__dirname,__meta,window,location,history,process,Buffer,global){${code}\n})\n//# sourceURL=${path}`);
    return f.call(undefined, m.exports, require, m, path, path.slice(0, Math.max(0, path.lastIndexOf("/"))), meta(path), win, location, history, process, Buffer, win);
  }
  /** Names a framework brings in without an import (Nuxt). */
  let auto = (_path, text) => text;
  const svgPart = (text) => { const R = pack("react"); return (props) => { const d = new DOMParser().parseFromString(text, "image/svg+xml").documentElement; const own = Object.fromEntries([...d.attributes].map((a) => [a.name === "class" ? "className" : a.name.replace(/[-:]([a-z])/g, (_x, c) => c.toUpperCase()), a.value])); return R.createElement("svg", { ...own, ...props, dangerouslySetInnerHTML: { __html: d.innerHTML } }); }; };

  // ---------- one file, one component: Vue and Svelte ----------

  function vuePart(path, text) {
    const sfc = pack("@vue/compiler-sfc");
    const { descriptor: d, errors } = sfc.parse(text, { filename: path });
    if (errors.length) throw new Error(`${path}: ${errors[0].message}`);
    const id = hash(path);
    const scoped = d.styles.some((s) => s.scoped);
    const ts = /tsx?/.test(d.script?.lang ?? d.scriptSetup?.lang ?? "");
    const opts = { scopeId: `data-v-${id}`, scoped, expressionPlugins: ts ? ["typescript"] : [] };
    let code;
    const names = {};
    d.styles.forEach((s, i) => {
      let css = /scss|sass/.test(s.lang ?? "") ? sass(s.content) : s.content;
      css = cssUrls(css, path);
      if (s.module) { const tail = hash(path + i); css = css.replace(/\.(-?[A-Za-z_][\w-]*)(?=[^{};]*\{)/g, (_a, n) => `.${(names[n] = `${n}_${tail}`)}`); }
      if (s.scoped) { const r = sfc.compileStyle({ source: css, filename: path, id: `data-v-${id}`, scoped: true }); if (r.errors.length) throw new Error(`${path}: ${r.errors[0].message}`); css = r.code; }
      useStyle(`${path}#${i}`, css);
    });
    if (d.scriptSetup || d.script) {
      if (d.scriptSetup) d.scriptSetup.content = auto(path, d.scriptSetup.content, d.template?.content);
      const src = d.scriptSetup && auto(path, text, d.template?.content) !== text ? sfc.parse(text.replace(/(<script\b[^>]*\bsetup\b[^>]*>)/, (m) => m + auto.head(path, text)), { filename: path }).descriptor : d;
      const s = sfc.compileScript(src, { id, inlineTemplate: Boolean(d.scriptSetup), templateOptions: { id, compilerOptions: opts }, genDefaultAs: "__c" });
      code = s.content;
      if (!d.scriptSetup && d.template) { const t = sfc.compileTemplate({ source: d.template.content, filename: path, id, compilerOptions: { ...opts, bindingMetadata: s.bindings } }); if (t.errors.length) throw new Error(`${path}: ${t.errors[0].message ?? t.errors[0]}`); code += `\n${t.code.replace(/export function render/, "function render")}\n__c.render = render;`; }
    } else { const t = sfc.compileTemplate({ source: d.template?.content ?? "", filename: path, id, compilerOptions: opts }); if (t.errors.length) throw new Error(`${path}: ${t.errors[0].message ?? t.errors[0]}`); code = `${t.code.replace(/export function render/, "function render")}\nconst __c = { render };`; }
    return `${code}\n${scoped ? `__c.__scopeId = "data-v-${id}";` : ""}__c.__name ??= ${JSON.stringify(path.split("/").pop().replace(".vue", ""))};${Object.keys(names).length ? `__c.__cssModules = { $style: ${JSON.stringify(names)} };` : ""}\nexport default __c;`;
  }
  function sveltePart(path, text) {
    const { compile } = pack("svelte/compiler");
    // Tailwind reads styles itself; Svelte would stumble over its words.
    text = text.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/g, (all, css) => (TAILWIND.test(css) ? (useStyle(path, css), "\n") : /lang=["']s[ac]ss/.test(all) ? `<style>${sass(css)}</style>` : all));
    try {
      const r = compile(text, { filename: path, generate: "client", css: "external", dev: false });
      if (r.css?.code) putStyle(path, cssUrls(r.css.code, path));
      for (const w of r.warnings.slice(0, 5)) if (!/^a11y|css_unused|deprecated/.test(w.code)) console.warn(`${path}: ${w.message.split("\n")[0]}${w.start ? ` (line ${w.start.line})` : ""}`);
      return r.js.code;
    } catch (e) { throw Object.assign(new Error(`${path}: ${e.message.split("\n")[0]}${e.start ? ` (line ${e.start.line})` : ""}`), { name: "SyntaxError" }); }
  }
  const svelteModule = (path, text) => pack("svelte/compiler").compileModule(transform(text, { transforms: path.endsWith(".ts") ? ["typescript"] : [], disableESTransforms: true }).code, { filename: path, generate: "client", dev: false }).js.code;

  Object.assign(window.__room = {}, { files, kind, has, need, pack, stand, ready, clients, mark, esm, fail, clearSheet, asset, env, says, find, at, history, location, leave, win, ORIGIN, tell, publicFile, address, typeOf, isObject, compile, runCode, readJson, startWind, useStyle, windTheme, wind, putStyle, hash, said, setVisit: (f) => (visit = f), setAct: (f) => (act = f), setAuto: (f) => (auto = f), process, Buffer });
  auto.head = () => "";
})();
//# sourceURL=site-room
