/* Next.js in the preview: the App Router with server components, actions and route handlers, and the Pages Router. */
(() => {
  "use strict";
  const R = window.__room;
  const { files, has, need, pack, stand, esm, at, history, location, leave, clients, isObject, asset, ORIGIN, Request, Response } = R;
  const React = pack("react");
  const { createElement: h, Fragment, Suspense, isValidElement, startTransition } = React;
  const { createRoot } = pack("react-dom/client");
  const root = ["src/", ""].find((d) => Object.keys(files).some((f) => f.startsWith(`${d}app/`) || f.startsWith(`${d}pages/`))) ?? "";
  const EXT = /\.(tsx|ts|jsx|js|mdx?)$/;

  // ---------- what a page throws on purpose ----------

  const signal = (digest, more) => Object.assign(new Error(digest), { digest, ...more, __told: true });
  const redirect = (to) => { throw signal("NEXT_REDIRECT", { to: String(to) }); };
  const notFound = () => { throw signal("NEXT_NOT_FOUND"); };
  const isSignal = (e) => typeof e?.digest === "string" && e.digest.startsWith("NEXT_");

  // ---------- hooks and parts of next/* ----------

  const Where = React.createContext({ path: "/", search: "", params: {}, segs: [] });
  const Depth = React.createContext(0);
  const useWhere = () => React.useContext(Where);
  class Params extends URLSearchParams { append() { throw new Error("useSearchParams() can only be read"); } set() { this.append(); } delete() { this.append(); } }
  /** Reads at once or after `await`, as versions before 15 and after it do. */
  const both = (v) => Object.assign(Promise.resolve(v), v, { status: "fulfilled", value: v });
  const bothOf = (o) => { const p = Promise.resolve(o); for (let t = o; t && t !== Object.prototype; t = Object.getPrototypeOf(t)) for (const k of Object.getOwnPropertyNames(t)) if (typeof o[k] === "function" && k !== "constructor" && !(k in p)) p[k] = o[k].bind(o); return p; };
  let refresh = async () => {};
  const router = { push: (u, o) => { leave(u); if (o?.scroll === false) hold = true; }, replace: (u) => leave(u, true), back: () => history.back(), forward: () => history.forward(), refresh: () => void refresh(), prefetch: async () => {} };
  let hold = false;
  stand.set("next/navigation", () => ({ __esModule: true, useRouter: () => router, usePathname: () => useWhere().path, useParams: () => useWhere().params, useSearchParams: () => { const s = useWhere().search; return React.useMemo(() => new Params(s), [s]); }, useSelectedLayoutSegments: () => useWhere().segs.slice(React.useContext(Depth)), useSelectedLayoutSegment: () => useWhere().segs[React.useContext(Depth)] ?? null, redirect, permanentRedirect: redirect, notFound, forbidden: notFound, unauthorized: notFound, unstable_rethrow: (e) => { if (isSignal(e)) throw e; }, useServerInsertedHTML() {}, ReadonlyURLSearchParams: Params, RedirectType: { push: "push", replace: "replace" } }));

  const hrefOf = (v) => { if (!isObject(v)) return String(v ?? ""); const q = v.query ? `?${new URLSearchParams(Object.entries(v.query).filter(([, x]) => x != null))}` : (v.search ?? ""); return `${v.pathname ?? at.url.pathname}${q}${v.hash ?? ""}`; };
  const Busy = React.createContext({ pending: false });
  const Link = React.forwardRef(function Link({ href, as, replace, scroll, prefetch, shallow, passHref, legacyBehavior, locale, onNavigate, onClick, children, ...rest }, ref) {
    const to = hrefOf(as ?? href);
    const click = (e) => { onClick?.(e); if (e.defaultPrevented || e.metaKey || e.ctrlKey || rest.target === "_blank" || !/^[/#?.]|^\w[^:]*$/.test(to)) return; e.preventDefault(); if (scroll === false) hold = true; leave(to, replace); };
    if (legacyBehavior && isValidElement(children)) return React.cloneElement(children, { href: to, onClick: click, ref });
    return h("a", { ...rest, href: to, onClick: click, ref }, children);
  });
  stand.set("next/link", () => ({ __esModule: true, default: Link, useLinkStatus: () => React.useContext(Busy) }));
  const Image = React.forwardRef(function Image({ src, alt = "", fill, width, height, priority, preload, quality, placeholder, blurDataURL, loader, unoptimized, sizes, style, onLoadingComplete, overrideSrc, ...rest }, ref) {
    const s = isObject(src) ? (src.default ?? src) : { src };
    const w = width ?? s.width;
    const tall = height ?? s.height;
    if (!fill && (w === undefined || tall === undefined) && !isObject(src)) console.error(`Image with src "${s.src}" is missing required "width" or "height" property, or "fill".`);
    return h("img", { ...rest, ref, alt, src: asset(s.src), width: fill ? undefined : w, height: fill ? undefined : tall, loading: priority || preload ? undefined : rest.loading ?? "lazy", decoding: "async", style: { color: "transparent", ...(fill && { position: "absolute", inset: 0, width: "100%", height: "100%" }), ...style } });
  });
  stand.set("next/image", () => ({ __esModule: true, default: Image, getImageProps: (p) => ({ props: { ...p, src: asset(isObject(p.src) ? p.src.src : p.src) } }) }));
  stand.set("next/legacy/image", () => pack("next/image"));
  stand.set("next/head", () => esm({ default: ({ children }) => h(Fragment, null, children) }));
  stand.set("next/script", () => esm({ default: function Script({ src, children, dangerouslySetInnerHTML: d, onLoad, onReady }) { React.useEffect(() => { const code = d?.__html ?? (typeof children === "string" ? children : ""); if (src) console.log(`The script ${src} isn’t loaded in the preview.`); else if (code) try { __put(code); } catch (e) { console.error(e); } onLoad?.(); onReady?.(); }, []); return null; } }));
  stand.set("next/dynamic", () => esm({ default: (load, o = {}) => { if (isObject(load)) { o = load; load = o.loader; } const Part = React.lazy(async () => { const m = await (typeof load === "function" ? load() : load); return { default: m.default ?? m }; }); const Wait = o.loading; const D = (p) => h(Suspense, { fallback: Wait ? h(Wait, { isLoading: true, pastDelay: true, error: null }) : null }, h(Part, p)); clients.add(D); return D; } }));
  stand.set("next/form", () => esm({ default: function Form({ action, onSubmit, ...rest }) { return h("form", typeof action === "function" ? { action, onSubmit, ...rest } : { ...rest, onSubmit: (e) => { onSubmit?.(e); if (e.defaultPrevented) return; e.preventDefault(); leave(`${action}?${new URLSearchParams(new FormData(e.currentTarget))}`); } }); } }));
  // Fonts come from a network. The family closest to each stands in for it.
  const face = (name) => { const n = name.replace(/_/g, " "); const stack = /mono|code/i.test(n) ? "ui-monospace, monospace" : /serif(?!.*sans)|playfair|lora|merriweather|garamond|baskerville|bodoni|fraunces|cormorant|crimson|newsreader|spectral|libre c/i.test(n) && !/sans/i.test(n) ? "ui-serif, Georgia, serif" : "ui-sans-serif, system-ui, sans-serif"; return (o = {}) => { const id = `font_${R.hash(n + (o.variable ?? ""))}`; const family = `"${n}", ${stack}`; R.putStyle(id, `.${id}{font-family:${family}}${o.variable ? `.${id}_v{${o.variable}:${family}}` : ""}`); return { className: id, variable: o.variable ? `${id}_v` : "", style: { fontFamily: family } }; }; };
  stand.set("next/font/google", () => new Proxy({ __esModule: true }, { get: (t, k) => (k in t || typeof k !== "string" ? t[k] : face(k)) }));
  stand.set("next/font/local", () => esm({ default: (o) => face("Local")(o) }));
  const sans = () => face("Geist")({ variable: "--font-geist-sans" });
  stand.set("geist/font/sans", () => ({ __esModule: true, GeistSans: sans() }));
  stand.set("geist/font/mono", () => ({ __esModule: true, GeistMono: face("Geist_Mono")({ variable: "--font-geist-mono" }) }));

  const cookieJar = { get: (n) => { const value = R.getCookie(n?.name ?? n); return value === undefined ? undefined : { name: n?.name ?? n, value }; }, getAll: (n) => [...R.jar.keys()].filter((k) => !n || k === n).map((name) => ({ name, value: R.getCookie(name) })), has: (n) => R.jar.has(n), set: (n, v, o) => void (isObject(n) ? R.setCookie(n.name, n.value, n) : R.setCookie(n, v, o)), delete: (n) => void R.jar.delete(n?.name ?? n), get size() { return R.jar.size; }, toString: () => [...R.jar].map(([k, v]) => `${k}=${v.value}`).join("; "), [Symbol.iterator]: () => cookieJar.getAll().map((c) => [c.name, c])[Symbol.iterator]() };
  let asked = new Headers();
  stand.set("next/headers", () => ({ __esModule: true, cookies: () => bothOf(cookieJar), headers: () => bothOf(asked), draftMode: () => both({ isEnabled: false, enable() {}, disable() {} }) }));

  class NextURL extends URL { constructor(u, base) { super(u, base ?? ORIGIN); } clone() { return new NextURL(this.href); } }
  class NextRequest extends Request { constructor(u, o) { super(u, o); this.nextUrl = new NextURL(this.url); this.cookies = cookieJar; this.geo = {}; this.ip = "127.0.0.1"; } }
  class NextResponse extends Response {
    constructor(b, o) { super(b, o); this.cookies = { ...cookieJar, set: (n, v, x) => void cookieJar.set(n, v, x), get: cookieJar.get, delete: cookieJar.delete }; }
    static next(o = {}) { return new NextResponse(null, { headers: { ...Object.fromEntries(new Headers(o.headers)), "x-next": "1" } }); }
    static rewrite(u, o = {}) { return new NextResponse(null, { ...o, headers: { "x-rewrite": String(u) } }); }
    static redirect(u, s = 307) { return new NextResponse(null, { status: isObject(s) ? (s.status ?? 307) : s, headers: { location: String(u) } }); }
  }
  let dirty = false;
  const after = (f) => void setTimeout(() => (typeof f === "function" ? f() : f), 0);
  stand.set("next/server", () => ({ __esModule: true, NextRequest, NextResponse, after, connection: async () => {}, userAgent: () => ({ isBot: false, ua: navigator.userAgent, browser: {}, device: {}, os: {} }), URLPattern: window.URLPattern }));
  const again = () => void (dirty = true);
  stand.set("next/cache", () => ({ __esModule: true, revalidatePath: again, revalidateTag: again, updateTag: again, refresh: again, unstable_cache: (f) => f, unstable_noStore() {}, cacheLife() {}, cacheTag() {}, unstable_cacheLife() {}, unstable_cacheTag() {} }));
  stand.set("next/og", () => ({ __esModule: true, ImageResponse: class extends Response { constructor() { super("A picture is made here once the site runs.", { headers: { "content-type": "text/plain" } }); } } }));
  for (const n of ["next", "next/types", "next/constants", "next/error"]) stand.set(n, () => esm({ default: ({ statusCode = 404, title }) => h("p", null, `${statusCode} ${title ?? "This page could not be found"}`) }));

  // ---------- server functions ----------

  const acts = new WeakSet();
  /** Runs it as the server would: where it sends the visitor, and what it says has changed, happens afterwards. */
  const wrapAct = (f) => {
    const g = async (...a) => {
      dirty = false;
      try { return await f(...a); } catch (e) { if (e?.digest !== "NEXT_REDIRECT") throw e; dirty = false; leave(e.to); } finally { if (dirty) { dirty = false; await refresh(); } }
    };
    acts.add(g);
    return g;
  };
  R.setAct((f) => (acts.has(f) ? f : wrapAct(f)));
  const wrapped = new WeakMap();
  const actOf = (f) => { if (acts.has(f)) return f; if (!wrapped.has(f)) wrapped.set(f, wrapAct(f)); return wrapped.get(f); };

  // ---------- server components: called here, and only what they give back is drawn ----------

  const isServerAct = (f) => acts.has(f) || /^(async\s+)?(function\b[^{]*|\([^)]*\)\s*=>\s*|[\w$]+\s*=>\s*)\{\s*["']use server["']/.test(Function.prototype.toString.call(f));
  const Later = ({ p }) => React.use(p);
  const settle = (p) => { p.status = "pending"; p.then((v) => { p.status = "fulfilled"; p.value = v; }, (e) => { p.status = "rejected"; p.reason = e; }); return p; };
  const told = new Set();
  async function values(props, inHost, type) {
    const out = {};
    let same = true;
    for (const [k, v] of Object.entries(props)) {
      let to = v;
      if (typeof v === "function") {
        if (isServerAct(v) || (inHost && /^(action|formAction)$/.test(k))) to = actOf(v);
        else if (inHost && /^on[A-Z]/.test(k)) throw new Error(`Event handlers can’t be used in a Server Component (${k}). Add "use client" at the top of the file it is in.`);
        else if (type && clients.has(type) && !clients.has(v)) throw new Error(`A function can’t be handed from a Server Component to a Client Component (${k} of ${type.displayName ?? type.name ?? "a component"}). Make it a server action, or move it into the Client Component.`);
      } else if (isValidElement(v) || (Array.isArray(v) && v.some((x) => isObject(x))) || (isObject(v) && typeof v.then === "function" && k === "children")) to = await flight(v);
      if (to !== v) same = false;
      out[k] = to;
    }
    return same ? null : out;
  }
  async function flight(node) {
    if (!isObject(node)) return node;
    if (typeof node.then === "function") return flight(await node);
    if (!isValidElement(node)) {
      if (typeof node[Symbol.iterator] !== "function") return node;
      const list = await Promise.all([...node].map(flight));
      return list.map((x, i) => (isValidElement(x) && x.key === null ? React.cloneElement(x, { key: `.${i}` }) : x));
    }
    const { type, props, key } = node;
    const make = (p) => (p ? h(type, key === null ? p : { ...p, key }) : node);
    if (type === Suspense) { const p = settle(flight(props.children)); return h(Suspense, { ...props, key: key ?? undefined, fallback: await flight(props.fallback), children: h(Later, { p }) }); }
    if (typeof type === "string") return make(await values(props, true));
    if (typeof type !== "function" || clients.has(type) || type.prototype?.isReactComponent) return make(await values(props, false, type));
    let out;
    try { out = await type(props); } catch (e) {
      if (/reading 'use[A-Z]|Invalid hook call|createContext/.test(e?.message ?? "")) { const hook = /reading '(use\w+)'/.exec(e.message)?.[1] ?? "A hook"; throw new Error(`${hook} only works in a Client Component. Add "use client" at the top of the file with ${type.name || "this component"}.`); }
      throw e;
    }
    const done = await flight(out);
    return key === null ? done : h(Fragment, { key }, done);
  }

  /** Catches what is thrown while drawing: a redirect, a page that isn't there, and errors, for error.tsx. */
  class Catch extends React.Component {
    state = { error: null };
    static getDerivedStateFromError(error) { return { error }; }
    componentDidCatch(error) { if (error?.digest === "NEXT_REDIRECT") leave(error.to, true); else if (!isSignal(error) && this.props.Show) console.error(error); }
    render() {
      const { error } = this.state;
      if (!error) return this.props.children;
      if (error.digest === "NEXT_REDIRECT") return null;
      if (error.digest === "NEXT_NOT_FOUND" && this.props.missing) return this.props.missing;
      const reset = () => this.setState({ error: null });
      if (this.props.Show && !isSignal(error)) return h(this.props.Show, { error, reset, unstable_retry: () => { void refresh().then(reset); } });
      throw error;
    }
  }

  // ---------- the App Router ----------

  const app = R.tree();
  const api = R.tree();
  const NAMES = ["page", "layout", "template", "loading", "error", "not-found", "default", "route", "global-error"];
  for (const f of Object.keys(files)) {
    if (!f.startsWith(`${root}app/`) || !EXT.test(f)) continue;
    const segs = f.slice(root.length + 4).split("/");
    const name = segs.pop().replace(EXT, "");
    if (!NAMES.includes(name) || segs.some((s) => s.startsWith("_") || /^\(\.+\)/.test(s))) continue;
    R.plant(app, segs, name, f);
  }
  const partOf = (path) => { const m = need(path); const C = m.default; if (typeof C !== "function" && !isObject(C)) throw new Error(`${path}: the default export is not a React component.`); if (typeof C === "function" && R.says(path) === "client") clients.add(C); return C; };
  const NotThere = () => h("div", { style: { font: "500 18px ui-sans-serif, system-ui", height: "100vh", display: "grid", placeItems: "center" } }, "404: this page could not be found.");
  /** One page with all that lies around it, from the inside out. */
  function nest(chain, params, search, parts) {
    const query = {};
    for (const k of new Set(search.keys())) { const all = search.getAll(k); query[k] = all.length > 1 ? all : all[0]; }
    const given = both(params);
    const last = chain.at(-1);
    const missing = [...chain].reverse().find((n) => n.files["not-found"]);
    let node = h(partOf(last.files.page), { params: given, searchParams: both(query), key: `p:${at.url.pathname}` });
    const missed = missing ? h(partOf(missing.files["not-found"])) : h(NotThere);
    for (let i = chain.length - 1; i >= 0; i--) {
      const f = chain[i].files;
      if (chain[i] === missing || (!missing && i === 0)) node = h(Hold, { missed, key: `m:${at.url.pathname}`, children: node });
      if (f.loading) node = h(Suspense, { fallback: h(partOf(f.loading)), key: `l:${at.url.pathname}`, children: node });
      if (f.error) node = h(Guarded, { show: { is: partOf(f.error) }, key: `e:${at.url.pathname}`, children: node });
      if (f.template) node = h(partOf(f.template), { key: at.url.pathname, children: node });
      if (f.layout) {
        const slots = {};
        for (const [name, tree] of chain[i].slots) { const used = chain.slice(1, i + 1).filter((n) => !/^\(/.test(n.seg)).length; const found = R.walk(tree, parts.slice(used), ["page"]); slots[name] = found ? nest(found.chain, { ...params, ...found.params }, search, parts) : tree.files.default ? h(partOf(tree.files.default)) : null; }
        const depth = chain.slice(1, i + 1).filter((n) => !/^\(/.test(n.seg)).length;
        node = h(partOf(f.layout), { params: given, ...slots, children: h(Depth.Provider, { value: depth }, node) });
      }
    }
    return node;
  }
  // These two begin on the server: what is inside them may fail there, and is caught where it is drawn.
  const Guarded = ({ show, children }) => h(Catch, { Show: show.is, children: h(Later, { p: settle(flight(children)) }) });
  const Hold = async ({ missed, children }) => {
    const shown = await flight(missed);
    try { return h(Catch, { missing: shown, children: await flight(children) }); } catch (e) { if (e?.digest === "NEXT_NOT_FOUND") return shown; throw e; }
  };
  clients.add(Catch);
  clients.add(Later);

  async function head(chain, params, search) {
    let title = "";
    let shape = "%s";
    let about = "";
    for (const n of chain) for (const p of [n.files.layout, n === chain.at(-1) && n.files.page]) {
      if (!p) continue;
      const m = need(p);
      let d;
      try { d = m.generateMetadata ? await m.generateMetadata({ params: both(params), searchParams: both(Object.fromEntries(search)) }, Promise.resolve({ title, openGraph: {} })) : m.metadata; } catch (e) { if (!isSignal(e)) throw e; }
      if (!d) continue;
      if (typeof d.description === "string") about = d.description;
      if (typeof d.title === "string") title = shape.replace("%s", d.title);
      else if (isObject(d.title)) { title = d.title.absolute ?? (d.title.default ? shape.replace("%s", d.title.default) : title); if (d.title.template) shape = d.title.template; }
    }
    return { title, about };
  }

  let show;
  function Root({ start }) {
    const [now, set] = React.useState(start);
    React.useLayoutEffect(() => { show = set; }, []);
    React.useEffect(() => { document.title = now.title || "Preview"; if (!now.still) { if (hold) hold = false; else if (at.url.hash) document.getElementById(at.url.hash.slice(1))?.scrollIntoView(); else scrollTo(0, 0); } }, [now]);
    return h(Where.Provider, { value: now.where }, now.tree);
  }
  let drawn = false;
  let turn = 0;
  const onError = (e, more) => { if (isSignal(e)) return; if (more?.componentStack && e instanceof Error && !e.message.includes("\n")) { const who = /at (\w+)/.exec(more.componentStack)?.[1]; if (who) e.message += ` (in ${who})`; } R.fail(e); };
  async function draw(still) {
    const mine = ++turn;
    try {
      const url = await gate(at.url);
      if (!url) return;
      const parts = R.split(url.pathname);
      const found = R.walk(app, parts, ["page"]);
      asked = new Request(url.href).headers;
      let tree;
      let title = "";
      if (found) {
        const [t, m] = await Promise.all([flight(nest(found.chain, found.params, url.searchParams, parts)), head(found.chain, found.params, url.searchParams)]);
        tree = t;
        title = m.title;
      } else if (pages) return pages(url, mine);
      else {
        if (!app.files.layout && !app.files.page) throw new Error("There is no page yet: app/page.tsx is missing.");
        const missed = app.files["not-found"] ? h(partOf(app.files["not-found"])) : h(NotThere);
        tree = await flight(app.files.layout ? h(partOf(app.files.layout), { params: both({}), children: missed }) : missed);
        title = "404";
      }
      if (mine !== turn) return;
      put(tree, { path: at.url.pathname, search: url.search, params: found?.params ?? {}, segs: parts }, title, still);
    } catch (e) {
      if (mine !== turn) return;
      if (e?.digest === "NEXT_REDIRECT") return leave(e.to, true);
      R.fail(e);
    }
  }
  const put = (tree, where, title, still) => {
    R.clearSheet();
    const now = { tree, where, title, still };
    if (drawn) return startTransition(() => show(now));
    drawn = true;
    const whole = app.files.layout ? h(Root, { start: now }) : h("html", { lang: "en" }, h("body", null, h(Root, { start: now })));
    createRoot(document, { onUncaughtError: onError, onRecoverableError: () => {}, onCaughtError: () => {} }).render(whole);
  };
  refresh = () => draw(true);

  // ---------- what stands before every page, and the route handlers ----------

  const guard = ["middleware", "proxy"].flatMap((n) => [`${root}${n}`, n]).flatMap((n) => [".ts", ".js", ".mjs"].map((e) => n + e)).find(has);
  const wants = (m, p) => { const s = typeof m === "string" ? m : m.source; const re = s.includes("(") ? s : s.replace(/\/:\w+\*/g, "(?:/.*)?").replace(/\/:\w+\+/g, "/.+").replace(/\/:\w+\?/g, "(?:/[^/]+)?").replace(/:\w+/g, "[^/]+"); try { return new RegExp(`^${re}$`).test(p); } catch { return true; } };
  async function gate(url, req) {
    if (!guard) return url;
    const m = need(guard);
    const match = m.config?.matcher;
    if (match && ![match].flat().some((x) => wants(x, url.pathname))) return url;
    const res = await (m.proxy ?? m.middleware ?? m.default)(new NextRequest(req ?? url.href), { waitUntil() {} });
    if (!res || res.headers.get("x-next")) return url;
    const other = res.headers.get("x-rewrite");
    if (other) return new URL(other, url);
    const to = res.headers.get("location");
    if (req) return res;
    if (to) { leave(to, true); return null; }
    R.fail(new Error((await res.text()) || `The proxy answered with ${res.status}.`));
    return null;
  }
  R.answer = async (req) => {
    let url = new URL(req.url);
    const passed = await gate(url, req);
    if (passed instanceof window.Response) return passed;
    url = passed;
    const found = R.walk(app, R.split(url.pathname), ["route"]);
    if (!found) return pagesApi ? pagesApi(req, url) : null;
    const file = found.chain.at(-1).files.route;
    const m = need(file);
    const f = m[req.method] ?? (req.method === "HEAD" ? m.GET : undefined);
    if (!f) return new Response(null, { status: 405 });
    asked = req.headers;
    let res;
    try { res = await f(new NextRequest(req), { params: both(found.params) }); } catch (e) {
      if (e?.digest === "NEXT_REDIRECT") return Response.redirect(new URL(e.to, url), 307);
      if (e?.digest === "NEXT_NOT_FOUND") return new Response(null, { status: 404 });
      throw e;
    }
    if (!(res instanceof window.Response) && !(res && typeof res.status === "number" && res.headers)) throw new Error(`${file}: ${req.method} has to return a Response.`);
    return res;
  };

  // ---------- the Pages Router ----------

  let pages = null;
  let pagesApi = null;
  const own = Object.keys(files).filter((f) => f.startsWith(`${root}pages/`) && EXT.test(f));
  if (own.length) {
    const plain = R.tree();
    for (const f of own) { const segs = f.slice(root.length + 6).replace(EXT, "").split("/"); if (segs.at(-1) === "index") segs.pop(); if (/^_/.test(segs[0] ?? "")) continue; R.plant(segs[0] === "api" ? api : plain, segs, "page", f); }
    const one = (n) => own.find((f) => f.slice(root.length + 6).replace(EXT, "") === n);
    const events = new (class { m = {}; on(n, f) { (this.m[n] ??= new Set()).add(f); } off(n, f) { this.m[n]?.delete(f); } emit(n, ...a) { this.m[n]?.forEach((f) => f(...a)); } })();
    const Page = React.createContext(null);
    const go = (how) => async (u) => { events.emit("routeChangeStart", hrefOf(u)); leave(hrefOf(u), how); return true; };
    const old = () => React.useContext(Page) ?? { pathname: at.url.pathname, query: {}, asPath: at.url.pathname, isReady: true, events, push: go(false), replace: go(true), back: () => history.back(), reload: () => location.reload(), prefetch: async () => {} };
    stand.set("next/router", () => ({ __esModule: true, useRouter: old, withRouter: (C) => (p) => h(C, { ...p, router: old() }), default: { push: go(false), replace: go(true), events } }));
    stand.set("next/document", () => ({ __esModule: true, default: class {}, Html: "html", Head: "head", Main: () => null, NextScript: () => null }));
    pages = async (url, mine) => {
      const found = R.walk(plain, R.split(url.pathname), ["page"]);
      const file = found ? found.chain.at(-1).files.page : one("404");
      const m = file ? need(file) : { default: NotThere };
      const query = { ...Object.fromEntries(url.searchParams), ...found?.params };
      let props = {};
      const get = m.getServerSideProps ?? m.getStaticProps;
      if (get) { const r = await get({ params: found?.params ?? {}, query, req: { url: url.pathname, headers: {}, cookies: Object.fromEntries(cookieJar.getAll().map((c) => [c.name, c.value])) }, res: { setHeader() {} }, resolvedUrl: url.pathname + url.search }); if (r.redirect) return leave(r.redirect.destination, true); if (r.notFound) return put(h(NotThere), {}, "404"); props = r.props instanceof Promise ? await r.props : (r.props ?? {}); }
      else if (m.default.getInitialProps) props = await m.default.getInitialProps({ query, pathname: url.pathname });
      if (mine !== turn) return;
      const shape = found ? `/${found.chain.slice(1).map((n) => n.seg).join("/")}` : "/404";
      const router_ = { pathname: shape, route: shape, query, asPath: url.pathname + url.search, isReady: true, isFallback: false, basePath: "", events, push: go(false), replace: go(true), back: () => history.back(), forward: () => history.forward(), reload: () => location.reload(), prefetch: async () => {} };
      const App = one("_app") ? need(one("_app")).default : ({ Component, pageProps }) => h(Component, pageProps);
      const inside = h(App, { Component: m.default, pageProps: props, router: router_ });
      put(h(Page.Provider, { value: router_ }, m.default.getLayout && !one("_app") ? m.default.getLayout(inside) : inside), { path: url.pathname, search: url.search, params: found?.params ?? {}, segs: [] }, "");
      setTimeout(() => events.emit("routeChangeComplete", url.pathname));
    };
    pagesApi = async (req, url) => {
      const found = R.walk(api, R.split(url.pathname), ["page"]);
      if (!found) return null;
      const m = need(found.chain.at(-1).files.page);
      return R.nodeAnswer((a, b) => m.default(Object.assign(a, { query: { ...Object.fromEntries(url.searchParams), ...found.params } }), b), req);
    };
  }

  R.setVisit(() => void draw(false));
  R.start = () => draw(false);
})();
//# sourceURL=site-next
