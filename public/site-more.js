/* Everything in the preview that isn't Next.js: pages built with Vite, Nuxt, SvelteKit, and servers such as Hono and Express. */
(() => {
  "use strict";
  const R = window.__room;
  const { files, has, need, pack, stand, esm, at, history, leave, isObject, ORIGIN, Request, Response, kind } = R;
  const names = Object.keys(files);

  // ---------- Express, as far as small servers use it ----------

  const router = () => {
    const stack = [];
    const test = (path, end) => {
      if (path instanceof RegExp) return (p) => { const m = path.exec(p); return m && { params: { ...m.slice(1) }, base: "" }; };
      const keys = [];
      const src = path === "/" && !end ? "" : path.replace(/\/$/, "").replace(/[.+^$()|[\]\\]/g, "\\$&").replace(/\{?\/(?::(\w+)(\?)?|\*(\w*))\}?/g, (_a, k, opt, star) => { keys.push(k ?? (star || "0")); return k ? (opt ? "(?:/([^/]+))?" : "/([^/]+)") : "(?:/(.*))?"; });
      const re = new RegExp(`^${src}${end ? "/?$" : "(?=/|$)"}`, "i");
      return (p) => { const m = re.exec(p); return m && { params: Object.fromEntries(keys.map((k, i) => [k, m[i + 1] === undefined ? undefined : decodeURIComponent(m[i + 1])])), base: m[0] }; };
    };
    const run = (req, res, out) => {
      let i = 0;
      const { url, path, params, baseUrl } = req;
      const next = async (err) => {
        Object.assign(req, { url, path, params, baseUrl });
        if (err === "route") err = undefined;
        while (i < stack.length) {
          const s = stack[i++];
          if (s.method && s.method !== req.method && !(s.method === "GET" && req.method === "HEAD")) continue;
          const m = [s.path].flat().map((p) => test(p, Boolean(s.method))(path)).find(Boolean);
          if (!m || (s.f.length === 4) !== Boolean(err)) continue;
          req.params = { ...params, ...m.params };
          if (!s.method) { req.path = path.slice(m.base.length) || "/"; req.url = req.path + url.slice(path.length); req.baseUrl = baseUrl + m.base; }
          try { return await (err ? s.f(err, req, res, next) : s.f(req, res, next)); } catch (e) { return next(e ?? new Error("Unknown error")); }
        }
        return out(err);
      };
      return next();
    };
    const app = (req, res, next) => run(req, res, next);
    const add = (method) => (path, ...f) => { if (typeof path === "function") { f.unshift(path); path = "/"; } for (const x of f.flat(9)) stack.push({ method, path, f: x }); return app; };
    app.use = (path, ...f) => { if (typeof path === "function" || (Array.isArray(path) && typeof path[0] === "function")) { f.unshift(path); path = "/"; } for (const x of f.flat(9)) stack.push({ path, f: x }); return app; };
    for (const m of ["get", "post", "put", "patch", "delete", "options", "head"]) app[m] = add(m.toUpperCase());
    app.all = (path, ...f) => { for (const x of f.flat(9)) for (const m of ["GET", "POST", "PUT", "PATCH", "DELETE"]) stack.push({ method: m, path, f: x }); return app; };
    app.route = (path) => { const r = {}; for (const m of ["get", "post", "put", "patch", "delete", "all"]) r[m] = (...f) => (app[m](path, ...f), r); return r; };
    app.param = () => app;
    app.stack = stack;
    return app;
  };
  let server = null;
  let routes = () => [];
  const listen = (handle, list) => (port, ...rest) => { server = handle; if (list) routes = list; const f = rest.find((x) => typeof x === "function"); const s = { close() {}, address: () => ({ port: typeof port === "number" ? port : 3000 }), on: () => s }; setTimeout(() => f?.()); return s; };
  const listed = (stack, base = "") => stack.flatMap((s) => (s.f.stack ? listed(s.f.stack, base + (s.path === "/" ? "" : s.path)) : s.method ? [[s.method, (base + (s.path === "/" ? "" : s.path)) || "/"]] : []));
  const pass = () => (_q, _s, next) => next();
  stand.set("express", () => {
    const express = () => {
      const app = router();
      const set = { env: "development" };
      const get = app.get;
      app.get = (a, ...f) => (f.length ? get(a, ...f) : set[a]);
      app.set = (k, v) => ((set[k] = v), app);
      app.enable = app.disable = app.engine = () => app;
      app.locals = {};
      app.handle = (req, res) => { res.app = req.app = app; return app(req, res, (err) => { if (err) { R.fail(err, false); res.status(err.status ?? err.statusCode ?? 500).type("text").end(err.message ?? "Internal Server Error"); } else res.status(404).type("text").end(`Cannot ${req.method} ${req.originalUrl}`); }); };
      app.listen = listen(app.handle, () => listed(app.stack));
      return app;
    };
    const fixed = (dir) => (req, res, next) => { const base = String(dir).split("/").filter((s) => s && s !== ".").join("/"); const p = [req.path, `${req.path}/index.html`].map((x) => (base ? `${base}/` : "") + x.split("/").filter(Boolean).join("/")).find(has); return p && req.method === "GET" ? res.type(R.typeOf(p)).end(files[p]) : next(); };
    return Object.assign(express, { Router: router, json: pass, urlencoded: pass, text: pass, raw: pass, static: fixed, default: express, __esModule: true });
  });
  for (const n of ["cors", "helmet", "morgan", "compression", "cookie-parser", "body-parser", "express-rate-limit", "method-override"]) stand.set(n, () => Object.assign(() => pass(), { json: pass, urlencoded: pass, rateLimit: pass, default: pass, __esModule: true }));
  stand.set("http", () => esm({ createServer: (o, f) => { const h = typeof o === "function" ? o : f; const s = { on: (n, g) => (n === "request" && (server = g), s), close() {} }; s.listen = listen(h?.handle ?? h); return s; }, STATUS_CODES: {} }));
  stand.set("@hono/node-server", () => ({ __esModule: true, serve: (o, f) => { web = o.fetch ? (r) => o.fetch(r, env()) : null; setTimeout(() => f?.({ port: o.port ?? 3000, address: "localhost" })); return { close() {} }; } }));
  stand.set("@hono/node-server/serve-static", () => ({ __esModule: true, serveStatic: serveFiles }));
  stand.set("hono/cloudflare-workers", () => ({ __esModule: true, serveStatic: serveFiles }));
  function serveFiles(o = {}) { return async (c, next) => { const p = [o.path, `${o.root ?? ""}/${c.req.path}`, `${o.root ?? ""}/${c.req.path}/index.html`].filter(Boolean).map((x) => x.split("/").filter((s) => s && s !== ".").join("/")).find(has); return p ? c.body(files[p], 200, { "content-type": R.typeOf(p) }) : next(); }; }

  // ---------- Workers: what the binding of a small one gives ----------

  let web = null;
  const store = () => { const m = new Map(); return { get: async (k, t) => { const v = m.get(k); return v === undefined ? null : (t?.type ?? t) === "json" ? JSON.parse(v) : v; }, put: async (k, v) => void m.set(k, String(v)), delete: async (k) => void m.delete(k), list: async ({ prefix = "" } = {}) => ({ keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) }; };
  let bound;
  const env = () => { if (bound) return bound; const c = R.readJson(["wrangler.jsonc", "wrangler.json"].find(has) ?? ""); bound = { ...R.env, ...c.vars }; for (const k of c.kv_namespaces ?? []) bound[k.binding] = store(); for (const m of (files["wrangler.toml"] ?? "").matchAll(/\[\[kv_namespaces\]\]\s*[\s\S]*?binding\s*=\s*"(\w+)"/g)) bound[m[1]] = store(); bound.ASSETS = { fetch: async (r) => { const p = R.publicFile(typeof r === "string" ? r : r.url); return p ? new Response(files[p], { headers: { "content-type": R.typeOf(p) } }) : new Response("Not found", { status: 404 }); } }; return bound; };

  /** What a server sent, shown: a page as a page, all else with its status and a way to ask again. */
  async function visitServer(req = new Request(at.url.href)) {
    const res = await R.ask(req);
    if (res.url && res.url !== at.url.href && req.method !== "HEAD") history.replaceState(null, "", res.url);
    const type = res.headers.get("content-type") ?? "";
    const body = await res.text();
    R.clearSheet();
    if (type.includes("html")) return putPage(body);
    bench(req, res, type, body);
  }
  const el = (tag, css, ...kids) => { const e = document.createElement(tag); e.style.cssText = css; e.append(...kids); return e; };
  function bench(req, res, type, body) {
    let nice = body;
    if (type.includes("json")) try { nice = JSON.stringify(JSON.parse(body), null, 2); } catch { /* as it is */ }
    const FIELD = "font:13px ui-monospace,monospace;background:none;color:#fff;border:1px solid #2c2c2c;border-radius:10px;padding:10px 12px;min-width:0";
    const method = el("select", `${FIELD};background:#000`);
    for (const m of ["GET", "POST", "PUT", "PATCH", "DELETE"]) method.append(new Option(m, m, false, m === req.method));
    method.setAttribute("aria-label", "Method");
    const path = el("input", `${FIELD};flex:1`);
    path.value = at.url.pathname + at.url.search;
    path.setAttribute("aria-label", "Path");
    const send = el("button", "font:600 13px ui-sans-serif,system-ui;background:#fff;color:#000;border:0;border-radius:10px;padding:0 18px;cursor:pointer", "Send");
    const data = el("textarea", `${FIELD};width:100%;box-sizing:border-box;margin-top:8px;min-height:84px;resize:vertical`);
    data.placeholder = '{ "name": "Ada" }';
    data.setAttribute("aria-label", "Body, as JSON");
    data.value = bench.said ?? "";
    const turn = () => (data.hidden = /GET|DELETE/.test(method.value));
    method.onchange = turn;
    turn();
    const form = el("form", "margin:0", el("div", "display:flex;gap:8px", method, path, send), data);
    form.onsubmit = (e) => { e.preventDefault(); bench.said = data.value; history.replaceState(null, "", new URL(path.value || "/", ORIGIN).href); void visitServer(new Request(at.url.href, { method: method.value, ...(data.hidden || !data.value ? {} : { body: data.value, headers: { "content-type": "application/json" } }) })).catch(R.fail); };
    const known = [...new Map(routes().map((r) => [r.join(" "), r])).values()].filter(([m]) => m !== "ALL").slice(0, 30);
    const list = el("div", "display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:14px");
    for (const [m, p] of known) { const b = el("button", "font:12px ui-monospace,monospace;color:#9a9a9a;background:none;border:0;padding:4px 0;cursor:pointer", `${m} ${p}`); b.type = "button"; b.onclick = () => { method.value = m; path.value = p; turn(); path.focus(); if (m === "GET" && !/[:*]/.test(p)) form.requestSubmit(); }; list.append(b); }
    document.body.replaceChildren(el("main", "max-width:820px;margin:0 auto;padding:24px 20px;font:14px/1.6 ui-sans-serif,system-ui", form, list, el("p", "margin:24px 0 8px;color:#9a9a9a;font-size:13px", el("b", `color:${res.status < 400 ? "#fff" : "#ff6b6b"};margin-right:10px`, String(res.status)), type.split(";")[0] || "no type"), el("pre", "margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.65 ui-monospace,monospace", nice || "(empty)")));
    document.documentElement.style.cssText = "background:#000;color:#fff;color-scheme:dark";
    document.body.style.margin = "0";
  }

  // ---------- a page as it is written: index.html with what it asks for ----------

  async function putPage(html, from = "index.html") {
    const doc = new DOMParser().parseFromString(html, "text/html");
    document.documentElement.removeAttribute("style");
    document.body?.removeAttribute("style");
    for (const [a, b] of [[doc.documentElement, document.documentElement], [doc.body, document.body]]) for (const x of a.attributes) b.setAttribute(x.name, x.value);
    const scripts = [...doc.querySelectorAll("script")];
    for (const s of scripts) s.remove();
    if (doc.title) document.title = doc.title;
    if (scripts.some((s) => /cdn\.tailwindcss|@tailwindcss\/browser/.test(s.src))) { R.useStyle("tailwind", '@import "tailwindcss";'); }
    document.querySelectorAll("[data-page]").forEach((x) => x.remove());
    for (const n of [...doc.head.children]) {
      if (/^(title|base)$/i.test(n.localName) || n.httpEquiv) continue;
      if (n.localName === "link") { const f = /stylesheet/i.test(n.rel) && (R.find(from, `./${n.getAttribute("href")}`) ?? R.publicFile(new URL(n.getAttribute("href"), at.url).href)); if (f) need(f); continue; }
      if (n.localName === "style" && n.type === "text/tailwindcss") { R.useStyle("page", n.textContent.includes("@import") ? n.textContent : `@import "tailwindcss";${n.textContent}`); continue; }
      n.dataset.page = "";
      document.head.append(document.importNode(n, true));
    }
    document.body.replaceChildren(...[...doc.body.childNodes].map((n) => document.importNode(n, true)));
    const late = [];
    for (const s of scripts) {
      const src = s.getAttribute("src");
      const f = src && (R.find(from, src.startsWith("/") ? src : `./${src}`) ?? R.publicFile(new URL(src, at.url).href));
      if (/json|importmap|template/.test(s.type)) { document.body.append(document.importNode(s, true)); continue; }
      if (src && !f) { if (!/tailwindcss/.test(src)) console.warn(`${src} isn’t in the project, and the preview has no network.`); continue; }
      if (s.type === "module" || /babel|jsx|typescript/.test(s.type)) late.push(f ? () => runEntry(f) : () => { const p = `${from.replace(/\.html$/, "")}-inline.tsx`; const m = { exports: {} }; return R.runCode(p, R.compile(p, s.textContent, true), m, true); });
      else { const run = () => { const e = document.createElement("script"); e.textContent = `${f ? files[f] : s.textContent}\n//# sourceURL=${f || from}`; document.body.append(e); }; if (s.defer) late.push(run); else run(); }
    }
    for (const f of late) await f();
    document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true }));
  }
  /** The first file may wait at its top level. */
  const runEntry = async (f) => {
    if (/\.[cm]?[jt]sx?$/.test(f) && /^\s*(?:const|let|var)?[^\n]*\bawait\b/m.test(files[f])) try { return need(f); } catch (e) { if (!/await/.test(e.message)) throw e; const m = { exports: {} }; return R.runCode(f, R.compile(f, files[f], /tsx?$/.test(f)), m, true); }
    return need(f);
  };

  // ---------- projects drawn in the browser ----------

  const first = (...list) => list.flatMap((n) => [`src/${n}`, n, `app/${n}`]).flatMap((n) => (/\.\w+$/.test(n) ? [n] : [".tsx", ".jsx", ".ts", ".js"].map((e) => n + e))).find(has);
  async function startPage() {
    const page = ["index.html", "public/index.html", "src/index.html"].find(has) ?? names.find((n) => n.endsWith(".html"));
    const entry = first("main", "index");
    const app = first("App", "App.vue", "App.svelte", "app.vue");
    if (page) {
      await putPage(files[page], page);
      if (!/<script\b/i.test(files[page]) && entry) await runEntry(entry);
      return;
    }
    document.body.innerHTML = '<div id="root"></div><div id="app"></div>';
    if (entry && /\b(createRoot|render|createApp|mount)\s*\(/.test(files[entry])) return void (await runEntry(entry));
    const css = names.find((n) => /(^|\/)(index|globals?|app|main|style)\.(css|scss)$/i.test(n));
    if (css) need(css);
    // Only the pieces: the usual way to start them is known.
    const part = app ?? names.find((n) => /\.(tsx|jsx|vue|svelte)$/.test(n) && /export default|<template|<script/.test(files[n]));
    if (!part) throw new Error("There is nothing to start: no index.html, src/main or App.");
    const C = need(part).default;
    const place = document.getElementById("root");
    if (part.endsWith(".vue")) pack("vue").createApp(C).mount(place);
    else if (part.endsWith(".svelte")) pack("svelte").mount(C, { target: place });
    else if (kind === "preact") pack("preact").render(pack("preact").h(C), place);
    else pack("react-dom/client").createRoot(place).render(pack("react").createElement(C));
  }
  stand.set("react-dom/client.js", () => pack("react-dom/client"));
  stand.set("virtual:pwa-register", () => ({ __esModule: true, registerSW() {} }));

  // ---------- Nuxt ----------

  async function startNuxt() {
    const V = pack("vue");
    const VR = pack("vue-router");
    const src = has("app.vue") || names.some((n) => /^pages\//.test(n)) ? "" : "app/";
    const states = new Map();
    const useState = (key, init) => { if (typeof key === "function") [key, init] = [String(key), key]; if (!states.has(key)) states.set(key, V.ref(typeof init === "function" ? init() : init)); return states.get(key); };
    const $fetch = async (u, o = {}) => { const url = new URL(u, ORIGIN); for (const [k, v] of Object.entries(o.query ?? o.params ?? {})) if (v != null) url.searchParams.set(k, v); const json = isObject(o.body) && !(o.body instanceof FormData); const r = await window.fetch(url.href, { method: o.method, headers: { ...(json && { "content-type": "application/json" }), ...o.headers }, body: json ? JSON.stringify(o.body) : o.body }); const t = await r.text(); let d = t; try { d = JSON.parse(t); } catch { /* words */ } if (!r.ok) throw Object.assign(new Error(d?.message ?? r.statusText), { statusCode: r.status, data: d }); return d; };
    const useAsyncData = (key, f, o) => { if (typeof key === "function") [f, o] = [key, f]; const data = V.ref(o?.default?.() ?? null), error = V.ref(null), pending = V.ref(true), status = V.ref("pending"); const go = async () => { pending.value = true; status.value = "pending"; try { const d = await f(); data.value = o?.transform ? o.transform(d) : d; status.value = "success"; error.value = null; } catch (e) { error.value = e; status.value = "error"; } pending.value = false; }; const out = { data, error, pending, status, refresh: go, execute: go, clear: () => (data.value = null) }; const p = o?.immediate === false ? Promise.resolve() : go(); if (o?.watch) V.watch(o.watch, go); return Object.assign(p.then(() => out), out); };
    const useFetch = (u, o = {}) => { const url = () => (typeof u === "function" ? u() : V.unref(u)); return useAsyncData("", () => $fetch(url(), { ...o, query: V.toValue(o.query ?? o.params) && Object.fromEntries(Object.entries(V.toValue(o.query ?? o.params)).map(([k, v]) => [k, V.toValue(v)])), body: V.toValue(o.body) }), { ...o, watch: [typeof u === "string" ? null : u, ...[o.watch ?? []].flat()].filter(Boolean).length ? [typeof u === "string" ? null : u, ...[o.watch ?? []].flat()].filter(Boolean) : undefined }); };
    const head = (h) => { V.watchEffect(() => { const v = V.toValue(h); const t = V.toValue(v?.title); if (t) document.title = t; }); };
    const wrong = (e) => Object.assign(new Error(e.statusMessage ?? e.message ?? String(e)), isObject(e) ? e : {});
    const readConf = () => { try { const f = names.find((n) => /^nuxt\.config\.[jt]s$/.test(n)); return f ? (need(f).default ?? {}) : {}; } catch (e) { R.fail(e, false); return {}; } };
    let conf = {};
    const nuxt = {
      useState, $fetch, useFetch, useAsyncData, useLazyFetch: useFetch, useLazyAsyncData: useAsyncData, useHead: head, useSeoMeta: head, definePageMeta() {}, defineNuxtConfig: (c) => c, defineNuxtPlugin: (p) => p, defineNuxtRouteMiddleware: (f) => f, useRuntimeConfig: () => ({ ...conf.runtimeConfig, public: { ...conf.runtimeConfig?.public } }), useNuxtApp: () => ({ $fetch, vueApp: null }), navigateTo: (to) => theRouter.push(to), createError: wrong, showError: (e) => R.fail(wrong(e)), clearError() {}, useRequestHeaders: () => ({}), useRequestURL: () => new URL(at.url.href), refreshNuxtData: async () => {}, setPageLayout() {},
      useCookie: (n, o) => { const r = V.ref(R.getCookie(n) ?? o?.default?.() ?? null); V.watch(r, (v) => R.setCookie(n, v === null || v === undefined ? null : isObject(v) ? JSON.stringify(v) : String(v))); return r; },
      useRoute: VR.useRoute, useRouter: VR.useRouter,
    };
    const V_NAMES = ["ref", "computed", "reactive", "readonly", "watch", "watchEffect", "onMounted", "onUnmounted", "onBeforeMount", "onBeforeUnmount", "onUpdated", "nextTick", "toRef", "toRefs", "toValue", "unref", "isRef", "shallowRef", "triggerRef", "provide", "inject", "h", "useSlots", "useAttrs", "useTemplateRef", "useId", "defineAsyncComponent", "defineComponent", "markRaw", "toRaw", "effectScope", "customRef", "onErrorCaptured"];
    const known = new Map([...V_NAMES.map((n) => [n, "vue"]), ...Object.keys(nuxt).map((n) => [n, "#imports"]), ...(/pinia/.test(files["package.json"] ?? "") ? [["defineStore", "pinia"], ["storeToRefs", "pinia"]] : [])]);
    // What lies in composables, utils and stores is known by its name, as in Nuxt.
    for (const f of names) if (new RegExp(`^${src}(composables|utils|stores)/.*\\.[jt]s$`).test(f) || /^shared\/(utils|types)\/.*\.ts$/.test(f)) { for (const m of files[f].matchAll(/^\s*export\s+(?:async\s+)?(?:const|let|function|class)\s+([\w$]+)/gm)) known.set(m[1], `/${f}`); if (/^\s*export\s+default/m.test(files[f])) known.set(f.split("/").pop().replace(/\.[jt]s$/, "").replace(/-(\w)/g, (_a, c) => c.toUpperCase()), `/${f}|default`); }
    const bring = (path, text) => { const out = []; for (const [n, from] of known) { if (`/${path}` === from.split("|")[0] || !new RegExp(`(?<![\\w$.'"-])${n.replace(/[\\$]/g, "\\$&")}(?![\\w$])`).test(text)) continue; if (new RegExp(`\\b(?:const|let|var|function|class)\\s+${n.replace(/[\\$]/g, "\\$&")}\\b|import[^;\\n]*\\b${n.replace(/[\\$]/g, "\\$&")}\\b[^;\\n]*from`).test(text)) continue; const [spec, d] = from.split("|"); out.push(d ? `import ${n} from "${spec}";` : `import { ${n} } from "${spec}";`); } return out.join(""); };
    const auto = (path, text) => (path.endsWith(".vue") || !/^server\//.test(path) ? bring(path, text) : bringServer(text)) + text;
    auto.head = (path, text) => bring(path, text);
    R.setAuto(auto);
    stand.set("#imports", () => ({ __esModule: true, ...V, ...nuxt }));
    stand.set("#app", () => ({ __esModule: true, ...nuxt }));
    stand.set("nuxt/app", () => ({ __esModule: true, ...nuxt }));
    stand.set("nuxt/config", () => ({ __esModule: true, ...nuxt }));

    // server/api and server/routes, in the way of h3
    const body = async (e) => { const t = await e.req_.clone().text(); try { return JSON.parse(t); } catch { return Object.fromEntries(new URLSearchParams(t)); } };
    const h3 = { defineEventHandler: (f) => f, eventHandler: (f) => f, defineCachedEventHandler: (f) => f, readBody: body, readValidatedBody: async (e, f) => (f.parse ?? f)(await body(e)), getQuery: (e) => Object.fromEntries(new URL(e.req_.url).searchParams), getRouterParam: (e, n) => e.context.params[n], getRouterParams: (e) => e.context.params, setResponseStatus: (e, n) => void (e.status = n), setHeader: (e, k, v) => e.headers.set(k, v), setResponseHeader: (e, k, v) => e.headers.set(k, v), getHeader: (e, k) => e.req_.headers.get(k), getRequestHeader: (e, k) => e.req_.headers.get(k), getCookie: (_e, n) => R.getCookie(n), setCookie: (_e, n, v, o) => R.setCookie(n, v, o), deleteCookie: (_e, n) => R.setCookie(n, null), createError: wrong, sendRedirect: (e, to, n = 302) => new Response(null, { status: n, headers: { location: to } }), getMethod: (e) => e.method, getRequestURL: (e) => new URL(e.req_.url), useRuntimeConfig: nuxt.useRuntimeConfig, useStorage: () => { const s = kept; return { getItem: s.get, setItem: s.put, removeItem: s.delete, getKeys: async () => (await s.list()).keys.map((k) => k.name) }; }, $fetch };
    const kept = store();
    stand.set("h3", () => ({ __esModule: true, ...h3 }));
    const bringServer = (text) => { const used = Object.keys(h3).filter((n) => new RegExp(`(?<![\\w$.])${n.replace(/[\\$]/g, "\\$&")}(?![\\w$])`).test(text) && !new RegExp(`import[^;\\n]*\\b${n.replace(/[\\$]/g, "\\$&")}\\b`).test(text)); const own = names.filter((f) => /^server\/utils\/.*\.[jt]s$/.test(f)).flatMap((f) => [...files[f].matchAll(/^\s*export\s+(?:async\s+)?(?:const|let|function)\s+([\w$]+)/gm)].map((m) => [m[1], f])).filter(([n]) => new RegExp(`(?<![\\w$.])${n}(?![\\w$])`).test(text) && !new RegExp(`\\b(const|let|function)\\s+${n}\\b`).test(text)); return `${used.length ? `import { ${used.join(", ")} } from "h3";` : ""}${own.map(([n, f]) => `import { ${n} } from "/${f}";`).join("")}`; };
    const api = R.tree();
    for (const f of names) { const m = /^server\/(api|routes)\/(.*)\.[jt]s$/.exec(f); if (!m) continue; const [, how = "any"] = /\.(get|post|put|patch|delete)$/.exec(m[2]) ?? []; const segs = [...(m[1] === "api" ? ["api"] : []), ...m[2].replace(/\.(get|post|put|patch|delete)$/, "").split("/")]; if (segs.at(-1) === "index") segs.pop(); R.plant(api, segs, how, f); }
    R.answer = async (req) => {
      const how = req.method.toLowerCase();
      const found = R.walk(api, R.split(new URL(req.url).pathname), [how, "any"]);
      if (!found) return null;
      const f = found.chain.at(-1).files;
      const e = { req_: req, method: req.method, path: new URL(req.url).pathname, context: { params: found.params }, headers: new Headers(), status: 200, node: { req: { method: req.method } } };
      try { const v = await need(f[how] ?? f.any).default(e); if (v instanceof window.Response) return v; return isObject(v) || typeof v === "number" || typeof v === "boolean" ? Response.json(v, { status: e.status, headers: e.headers }) : new Response(v ?? null, { status: v == null && e.status === 200 ? 204 : e.status, headers: e.headers }); } catch (x) { if (!x.statusCode) R.fail(x, false); return Response.json({ statusCode: x.statusCode ?? 500, message: x.message }, { status: x.statusCode ?? 500 }); }
    };

    conf = readConf();
    const paths = names.filter((n) => n.startsWith(`${src}pages/`) && n.endsWith(".vue"));
    const metaOf = (f) => { const m = /definePageMeta\s*\(\s*(\{[\s\S]*?\})\s*\)/.exec(files[f]); if (!m) return {}; try { return __value(`(${m[1]})`); } catch { return {}; } };
    const recs = paths.map((f) => ({ path: `/${f.slice(src.length + 6, -4).split("/").filter((s) => s !== "index").map((s) => s.replace(/^\[\.\.\.(\w+)\]$/, ":$1(.*)*").replace(/\[\[(\w+)\]\]/g, ":$1?").replace(/\[(\w+)\]/g, ":$1")).join("/")}`, name: f.slice(src.length + 6, -4).replace(/\//g, "-"), component: () => Promise.resolve(need(f).default), meta: metaOf(f) }));
    const theRouter = VR.createRouter({ history: VR.createWebHistory(), routes: recs.length ? recs : [{ path: "/:all(.*)*", component: { render: () => null } }], scrollBehavior: () => ({ top: 0 }) });
    for (const f of names.filter((n) => new RegExp(`^${src}middleware/`).test(n))) { const g = f.includes(".global."); const n = f.split("/").pop().replace(/(\.global)?\.[jt]s$/, ""); theRouter.beforeEach(async (to, from) => { if (g || [to.meta.middleware ?? []].flat().includes(n)) return (await need(f).default(to, from)) ?? undefined; }); }
    nuxt.navigateTo = (to, o) => (o?.external ? leave(to) : inGuard() ? to : theRouter.push(to));
    const inGuard = () => /beforeEach|runGuardQueue|middleware\//.test(new Error().stack ?? "");
    const layouts = Object.fromEntries(names.filter((n) => n.startsWith(`${src}layouts/`)).map((n) => [n.split("/").pop().replace(".vue", ""), n]));
    const NuxtLayout = { name: "NuxtLayout", props: { name: { type: [String, Boolean], default: undefined } }, setup: (p, { slots }) => { const r = VR.useRoute(); return () => { const n = p.name ?? r.meta.layout ?? "default"; return n && layouts[n] ? V.h(need(layouts[n]).default, null, slots) : slots.default?.(); }; } };
    const NuxtPage = { name: "NuxtPage", setup: () => () => V.h(VR.RouterView, null, { default: ({ Component, route }) => Component && V.h(V.Suspense, null, { default: () => V.h("div", { key: route.path, style: "display:contents" }, [V.h(Component)]) }) }) };
    const appFile = [`${src}app.vue`, "app.vue"].find(has);
    const App = appFile ? need(appFile).default : { render: () => V.h(NuxtLayout, null, { default: () => V.h(NuxtPage) }) };
    for (const f of [conf.css ?? []].flat()) { const p = R.find("", String(f)) ?? R.find("", String(f).replace(/^[~@]+\//, "/")); if (p) need(p); }
    document.body.innerHTML = '<div id="__nuxt"></div>';
    const app = V.createApp({ render: () => V.h(V.Suspense, null, { default: () => V.h(App) }) });
    if (/pinia/.test(files["package.json"] ?? "") || names.some((n) => /pinia|defineStore/.test(files[n]))) app.use(pack("pinia").createPinia());
    app.use(theRouter);
    app.component("NuxtLayout", NuxtLayout).component("NuxtPage", NuxtPage).component("ClientOnly", { setup: (_p, { slots }) => () => slots.default?.() }).component("NuxtLink", { props: ["to", "href", "external"], setup: (p, { slots, attrs }) => () => V.h(VR.RouterLink, { to: p.to ?? p.href ?? "/", ...attrs }, slots) }).component("NuxtImg", { inheritAttrs: false, setup: (_p, { attrs }) => () => V.h("img", attrs) }).component("NuxtLoadingIndicator", { render: () => null }).component("NuxtRouteAnnouncer", { render: () => null });
    for (const f of names) { const m = new RegExp(`^${src}components/(.*)\\.vue$`).exec(f); if (!m) continue; const words = m[1].split("/").flatMap((s) => s.split(/[-_.]/)).filter((s) => s && s !== "index").map((s) => s[0].toUpperCase() + s.slice(1)); const name = words.filter((w, i) => i === words.length - 1 || !words[i + 1].startsWith(w)).join(""); app.component(name, V.defineAsyncComponent(async () => need(f).default)); }
    app.config.errorHandler = (e) => R.fail(e);
    app.mount("#__nuxt");
  }

  // ---------- SvelteKit ----------

  async function startKit() {
    const S = pack("svelte");
    const { writable } = pack("svelte/store");
    const base = "src/routes/";
    const tree = R.tree();
    for (const f of names) { if (!f.startsWith(base)) continue; const segs = f.slice(base.length).split("/"); const n = segs.pop(); const m = /^\+(page|layout|error|server)(@[^.]*)?(\.server)?\.(svelte|[jt]s)$/.exec(n); if (m) R.plant(tree, segs, m[1] + (m[4] === "svelte" ? "" : m[1] === "server" ? "" : m[3] ? "-server" : "-load"), f); }
    const page = writable({ url: new URL(at.url.href), params: {}, data: {}, form: null, status: 200, error: null, route: { id: "/" }, state: {} });
    const busy = writable(null);
    const wrong = (status, body) => { throw Object.assign(new Error(body?.message ?? body ?? "Error"), { status, body: isObject(body) ? body : { message: body }, kit: "error", __told: true }); };
    const move = (status, to) => { throw Object.assign(new Error("redirect"), { status, location: String(to), kit: "redirect", __told: true }); };
    class Fail { constructor(status, data) { this.status = status; this.data = data; } }
    stand.set("@sveltejs/kit", () => ({ __esModule: true, error: wrong, redirect: move, fail: (s, d) => new Fail(s, d), json: (d, o) => Response.json(d, o), text: (d, o) => new Response(d, o), isRedirect: (e) => e?.kit === "redirect", isHttpError: (e) => e?.kit === "error" }));
    const go = async (u, o) => { leave(String(u), o?.replaceState); await settled; };
    let settled = Promise.resolve();
    const leaveHooks = { after: new Set(), before: new Set() };
    stand.set("$app/navigation", () => ({ __esModule: true, goto: go, invalidate: () => draw(true), invalidateAll: () => draw(true), refreshAll: () => draw(true), preloadData: async () => {}, preloadCode: async () => {}, afterNavigate: (f) => { S.onMount(() => { f({ from: null, to: { url: new URL(at.url.href) }, type: "enter" }); leaveHooks.after.add(f); return () => leaveHooks.after.delete(f); }); }, beforeNavigate() {}, onNavigate() {}, pushState: (u, s) => history.pushState(s, "", u || at.url.href), replaceState: (u, s) => history.replaceState(s, "", u || at.url.href), disableScrollHandling() {} }));
    stand.set("$app/stores", () => ({ __esModule: true, page, navigating: busy, updated: writable(false), getStores: () => ({ page, navigating: busy }) }));
    const live = pack("svelte/reactivity").fromStore?.(page) ?? pack("svelte/store").fromStore(page);
    stand.set("$app/state", () => ({ __esModule: true, page: new Proxy({}, { get: (_t, k) => live.current[k] }), navigating: { to: null, from: null }, updated: { current: false } }));
    stand.set("$app/environment", () => ({ __esModule: true, browser: true, dev: true, building: false, version: "preview" }));
    stand.set("$app/paths", () => ({ __esModule: true, base: "", assets: "", resolve: (p, q = {}) => p.replace(/\[+(?:\.\.\.)?(\w+)\]+/g, (_a, k) => q[k] ?? "") }));
    stand.set("$app/server", () => ({ __esModule: true, getRequestEvent: () => ({}), read: () => new Response() }));
    const open = Object.fromEntries(Object.entries(R.env).filter(([k]) => k.startsWith("PUBLIC_")));
    for (const [n, v] of [["$env/static/public", open], ["$env/static/private", R.env], ["$env/dynamic/public", { env: open }], ["$env/dynamic/private", { env: R.env }]]) stand.set(n, () => ({ __esModule: true, ...v }));
    const cookies = { get: R.getCookie, set: (n, v, o) => R.setCookie(n, v, { httpOnly: true, ...o }), delete: (n) => R.setCookie(n, null), getAll: () => [...R.jar.keys()].map((name) => ({ name, value: R.getCookie(name) })) };
    const hooks = names.find((n) => /^src\/hooks\.server\.[jt]s$/.test(n));
    const eventOf = (req, params, id) => ({ request: req, url: new URL(req.url), params, cookies, locals: {}, fetch: window.fetch, route: { id }, platform: { env: env() }, setHeaders() {}, depends() {}, getClientAddress: () => "127.0.0.1", isDataRequest: false });
    const guarded = async (event, f) => { const h = hooks && need(hooks).handle; if (!h) return f(event); let out; const res = await h({ event, resolve: async (e) => { out = await f(e); return out instanceof window.Response ? out : new Response(""); } }); return out instanceof window.Response || out === undefined ? res : out; };
    stand.set("@sveltejs/kit/hooks", () => ({ __esModule: true, sequence: (...f) => ({ event, resolve }) => { const at_ = (i) => (e) => (i < f.length ? f[i]({ event: e, resolve: at_(i + 1) }) : resolve(e)); return at_(0)(event); } }));

    const idOf = (chain) => `/${chain.slice(1).map((n) => n.seg).join("/")}`;
    async function loadAll(found, req) {
      const url = new URL(req.url);
      const last = found.chain.at(-1);
      const event = eventOf(req, found.params, idOf(found.chain));
      return guarded(event, async (ev) => {
        const parts = [];
        let data = {};
        for (const n of found.chain) for (const k of n === last ? ["layout", "page"] : ["layout"]) {
          if (!n.files[k] && !n.files[`${k}-server`] && !n.files[`${k}-load`]) continue;
          const before = data;
          let mine = {};
          const parent = async () => before;
          if (n.files[`${k}-server`]) mine = (await need(n.files[`${k}-server`]).load?.({ ...ev, parent })) ?? {};
          if (n.files[`${k}-load`]) mine = (await need(n.files[`${k}-load`]).load?.({ ...ev, url, data: mine, parent })) ?? mine;
          data = { ...data, ...mine };
          if (n.files[k]) parts.push({ C: need(n.files[k]).default, data });
        }
        return { parts, data };
      });
    }
    // Each part holds the next one: written in Svelte, so that what changes changes and the rest stays.
    files["__kit.svelte"] = "<script>import Self from './__kit.svelte'; let { parts, i = 0, form } = $props(); const P = $derived(parts[i]?.C); </script>{#if P}{#if i < parts.length - 1}<P data={parts[i].data} {form}><Self {parts} i={i + 1} {form} /></P>{:else}{#key P}<P data={parts[i].data} {form} />{/key}{/if}{/if}";
    files["__root.svelte"] = "<script>import Kit from './__kit.svelte'; let { from } = $props(); let now = $state.raw(null); $effect.pre(() => from.subscribe((v) => (now = v))); </script>{#if now}<Kit parts={now.parts} form={now.form} />{/if}";
    const shown = writable(null);
    let mounted = false;
    let turn = 0;
    let form = null;
    const Broken = (e, status) => { page.update((p) => ({ ...p, status, error: { message: e.message, ...e.body } })); };
    function draw(still) { return (settled = (async () => {
      const mine = ++turn;
      const parts = R.split(at.url.pathname);
      const found = R.walk(tree, parts, ["page", "page-server"]);
      try {
        if (!found) wrong(404, "Not Found");
        const got = await loadAll(found, new Request(at.url.href));
        if (mine !== turn) return;
        if (got instanceof window.Response) { const to = got.headers.get("location"); if (to) return leave(to, true); wrong(got.status, await got.text()); }
        if (!still) form = null;
        page.set({ url: new URL(at.url.href), params: found.params, data: got.data, form, status: 200, error: null, route: { id: idOf(found.chain) }, state: {} });
        shown.set({ parts: got.parts, form });
      } catch (e) {
        if (mine !== turn) return;
        if (e?.kit === "redirect") return leave(e.location, true);
        if (e?.kit !== "error") { R.fail(e, !tree.files.error); if (!tree.files.error) return; }
        Broken(e, e.status ?? 500);
        if (tree.files.error) shown.set({ parts: [...(tree.files.layout ? [{ C: need(tree.files.layout).default, data: {} }] : []), { C: need(tree.files.error).default, data: {} }], form: null });
        else return R.fail(new Error(`${e.status ?? 500}: ${e.message}`));
      }
      R.clearSheet();
      if (!mounted) { mounted = true; document.body.innerHTML = '<div style="display:contents"></div>'; S.mount(need("__root.svelte").default, { target: document.body.firstChild, props: { from: shown } }); }
      S.flushSync();
      if (!still) { scrollTo(0, 0); for (const f of leaveHooks.after) f({ from: null, to: { url: new URL(at.url.href) }, type: "link" }); }
    })()); }

    // Forms: the action of the page they point at, and then the page again with what it said.
    const act = async (u, data) => {
      const url = new URL(u, at.url);
      const found = R.walk(tree, R.split(url.pathname), ["page-server", "page"]);
      const actions = found && found.chain.at(-1).files["page-server"] ? need(found.chain.at(-1).files["page-server"]).actions : null;
      const name = [...url.searchParams.keys()].find((k) => k.startsWith("/"))?.slice(1) ?? "default";
      if (!actions?.[name]) throw new Error(`There is no action “${name}” for ${url.pathname}.`);
      try {
        const r = await guarded(eventOf(new Request(url.href, { method: "POST", body: data }), found.params, idOf(found.chain)), (e) => actions[name](e));
        return r instanceof Fail ? { type: "failure", status: r.status, data: r.data } : { type: "success", status: 200, data: r };
      } catch (e) { if (e?.kit === "redirect") return { type: "redirect", status: e.status, location: e.location }; if (e?.kit === "error") return { type: "error", status: e.status, error: e }; R.fail(e, false); return { type: "error", status: 500, error: e }; }
    };
    const apply = async (r) => { if (r.type === "redirect") return leave(r.location); if (r.type === "error") return R.fail(r.error); form = r.data ?? null; await draw(true); };
    stand.set("$app/forms", () => ({ __esModule: true, applyAction: apply, deserialize: JSON.parse, enhance: (el_, submit) => { const on = async (e) => { e.preventDefault(); e.stopPropagation(); const by = e.submitter; const data = new FormData(el_, by); let stop = false; const u = new URL(by?.getAttribute("formaction") ?? el_.getAttribute("action") ?? "", at.url); const back = await submit?.({ formElement: el_, formData: data, action: u, submitter: by, cancel: () => (stop = true), controller: new AbortController() }); if (stop) return; const result = await act(u, data); const update = async (o) => { if (result.type === "success" && o?.reset !== false) el_.reset(); await apply(result); }; if (back) await back({ result, update, formElement: el_, formData: data, action: u }); else await update(); }; el_.addEventListener("submit", on); return { destroy: () => el_.removeEventListener("submit", on) }; } }));
    addEventListener("submit", (e) => { const f = e.target; if (e.defaultPrevented || f.method !== "post") return; e.preventDefault(); void act(e.submitter?.getAttribute("formaction") ?? f.getAttribute("action") ?? "", new FormData(f, e.submitter)).then(apply).catch(R.fail); });
    R.answer = async (req) => {
      const found = R.walk(tree, R.split(new URL(req.url).pathname), ["server"]);
      if (!found) return null;
      const m = need(found.chain.at(-1).files.server);
      const f = m[req.method] ?? m.fallback;
      if (!f) return new Response("Method not allowed", { status: 405 });
      try { return await guarded(eventOf(req, found.params, idOf(found.chain)), (e) => f(e)); } catch (e) { if (e?.kit === "redirect") return new Response(null, { status: e.status, headers: { location: e.location } }); if (e?.kit === "error") return Response.json(e.body, { status: e.status }); throw e; }
    };
    R.setVisit(() => void draw(false));
    await draw(false);
  }

  // ---------- servers ----------

  async function startServer(main, behind) {
    const m = need(main);
    const app = m.default ?? m;
    if (web || server) { /* it listens by itself */ }
    else if (typeof app?.fetch === "function") { web = (r) => app.fetch(r, env(), { waitUntil() {}, passThroughOnException() {} }); if (Array.isArray(app.routes)) routes = () => app.routes.filter((r) => r.method !== "ALL").map((r) => [r.method, r.path]); }
    else if (typeof app?.handle === "function") { server = app.handle; routes = () => listed(app.stack); }
    else throw new Error(`${main}: it neither listens on a port nor exports something with fetch().`);
    R.answer = async (req) => { const r = web ? await web(req) : await R.nodeAnswer(server, req); return r?.status === 404 && req.method === "GET" && R.publicFile(req.url) ? null : r; };
    if (behind) return;
    addEventListener("submit", (e) => { const f = e.target; if (e.defaultPrevented) return; e.preventDefault(); const u = new URL(e.submitter?.getAttribute("formaction") ?? f.getAttribute("action") ?? at.url.href, at.url); const data = new FormData(f, e.submitter); if (f.method === "get") { u.search = new URLSearchParams(data); return leave(u.href); } history.pushState(null, "", u.href); void visitServer(new Request(u.href, { method: "POST", body: f.enctype.includes("multipart") ? data : new URLSearchParams(data) })).catch(R.fail); });
    R.setVisit(() => void visitServer().catch(R.fail));
    await visitServer();
  }

  /** A page with a server beside it: the server answers what the page asks for. */
  const withServer = async () => {
    if (window.__site.main) try { await startServer(window.__site.main, true); } catch (e) { R.fail(e, false); }
    return startPage();
  };
  R.start = kind === "nuxt" ? startNuxt : kind === "kit" ? startKit : kind === "server" ? () => startServer(window.__site.main) : withServer;
})();
//# sourceURL=site-more
