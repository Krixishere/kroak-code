/* What a server does, inside the preview: requests that never leave the page, cookies, and the parts of Node that projects ask for. */
(() => {
  "use strict";
  const R = window.__room;
  const { ORIGIN, stand, esm, files, has, isObject } = R;

  // ---------- cookies ----------

  const jar = (R.jar = new Map());
  const keep = (line) => {
    const [pair, ...rest] = line.split(";");
    const i = pair.indexOf("=");
    const name = pair.slice(0, i).trim();
    const o = Object.fromEntries(rest.map((x) => { const [k, ...v] = x.trim().split("="); return [k.toLowerCase(), v.join("=") || true]; }));
    if (o["max-age"] !== undefined ? Number(o["max-age"]) <= 0 : o.expires && Date.parse(o.expires) < Date.now()) jar.delete(name);
    else jar.set(name, { value: pair.slice(i + 1).trim(), hidden: Boolean(o.httponly) });
  };
  const text = (all) => [...jar].filter(([, v]) => all || !v.hidden).map(([k, v]) => `${k}=${v.value}`).join("; ");
  try { Object.defineProperty(document, "cookie", { configurable: true, get: () => text(false), set: (v) => keep(String(v)) }); } catch { /* the browser won't have it: no cookies then */ }
  R.setCookie = (name, value, o = {}) => (value === null || o.maxAge === 0 ? jar.delete(name) : jar.set(name, { value: encodeURIComponent(value), hidden: Boolean(o.httpOnly) }));
  R.getCookie = (name) => { const v = jar.get(name)?.value; if (v === undefined) return undefined; try { return decodeURIComponent(v); } catch { return v; } };

  // ---------- requests and answers ----------

  // A page may not read or set some headers. In here it is the server too, so its headers are open.
  const NativeRequest = window.Request;
  const NativeResponse = window.Response;
  class Request extends NativeRequest {
    #h;
    constructor(input, init = {}) {
      const url = input instanceof NativeRequest ? input : new URL(String(input), R.at.url).href;
      super(url, init);
      this.#h = new Headers(init.headers ?? (input instanceof NativeRequest ? input.headers : undefined));
      super.headers.forEach((v, k) => this.#h.has(k) || this.#h.set(k, v));
      if (jar.size && !this.#h.has("cookie")) this.#h.set("cookie", text(true));
      if (!this.#h.has("host")) this.#h.set("host", "localhost:3000");
      if (!this.#h.has("user-agent")) this.#h.set("user-agent", navigator.userAgent);
    }
    get headers() { return this.#h; }
    clone() { return new Request(super.clone(), { headers: this.#h }); }
  }
  class Response extends NativeResponse {
    #h;
    #at;
    constructor(body, init = {}) {
      super(body, init);
      this.#h = new Headers(init?.headers);
      super.headers.forEach((v, k) => this.#h.has(k) || this.#h.set(k, v));
      this.#at = init?.__at;
    }
    get headers() { return this.#h; }
    get url() { return this.#at ?? super.url; }
    clone() { return new Response(super.clone().body, { status: this.status, statusText: this.statusText, headers: this.#h, __at: this.#at }); }
    static json(data, init = {}) { const h = new Headers(init.headers); if (!h.has("content-type")) h.set("content-type", "application/json"); return new this(JSON.stringify(data), { ...init, headers: h }); }
    static redirect(url, status = 302) { return new this(null, { status, headers: { location: String(url) } }); }
  }
  window.Request = Request;
  window.Response = Response;
  R.Request = Request;
  R.Response = Response;

  /** Whoever answers for the project's own addresses: takes a Request, gives a Response or nothing. */
  R.answer = async () => null;
  R.ask = async (req, hops = 0) => {
    const url = new URL(req.url);
    let res;
    try { res = await R.answer(req); } catch (e) {
      if (e instanceof NativeResponse) res = e;
      else { R.fail(e, false); res = Response.json({ error: "Internal Server Error" }, { status: 500 }); }
    }
    if (!res) { const p = req.method === "GET" && R.publicFile(url.href); res = p ? new Response(files[p].startsWith("data:") ? await (await fileOf(files[p])).arrayBuffer() : files[p], { headers: { "content-type": files[p].startsWith("data:") ? files[p].slice(5).split(/[;,]/)[0] : R.typeOf(p) } }) : new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } }); }
    for (const c of res.headers.getSetCookie?.() ?? []) keep(c);
    const to = res.headers.get("location");
    if (to && res.status >= 300 && res.status < 400 && req.redirect === "follow" && hops < 8 && new URL(to, url).origin === ORIGIN) return R.ask(new Request(new URL(to, url).href, res.status === 307 || res.status === 308 ? { method: req.method } : {}), hops + 1);
    return new Response([101, 204, 205, 304].includes(res.status) ? null : res.body, { status: res.status < 200 ? 200 : res.status, statusText: res.statusText, headers: res.headers, __at: url.href });
  };
  const fileOf = async (data) => { const [head, body] = [data.slice(0, data.indexOf(",")), data.slice(data.indexOf(",") + 1)]; const b = head.endsWith("base64") ? Uint8Array.from(atob(body), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(body)); return new Blob([b], { type: head.slice(5).split(";")[0] }); };
  const away = new Set();
  window.fetch = async (input, init) => {
    const req = input instanceof Request && !init ? input : new Request(input, init);
    const url = new URL(req.url);
    if (url.protocol === "data:") return new Response(await fileOf(req.url));
    if (url.origin !== ORIGIN) {
      if (!away.has(url.host)) { away.add(url.host); console.warn(`The preview has no network, so ${url.host} wasn’t asked.`); }
      throw new TypeError("Failed to fetch");
    }
    // As over a network: never at once.
    await new Promise((r) => setTimeout(r, 30));
    if (req.signal?.aborted) throw req.signal.reason;
    return R.ask(req);
  };
  /** Pictures of other sites can't be loaded in here: a quiet surface stands where they will be. */
  const GREY = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" preserveAspectRatio="none" viewBox="0 0 600 400"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#8b8b8b"/><stop offset="1" stop-color="#5c5c5c"/></linearGradient></defs><path fill="url(#g)" d="M0 0h600v400H0z"/><path fill="#fff" fill-opacity=".16" d="m0 330 170-150 110 95 90-70 230 170v25H0z"/><circle cx="430" cy="110" r="36" fill="#fff" fill-opacity=".2"/></svg>')}`;
  let saidPictures = false;
  addEventListener("error", (e) => {
    const el = e.target;
    if (!(el instanceof HTMLImageElement) || el.src === GREY || !/^https?:/.test(el.src)) return;
    e.stopImmediatePropagation();
    if (!saidPictures) { saidPictures = true; console.log("Pictures from other sites show as a grey surface here: the preview has no network."); }
    el.removeAttribute("srcset");
    el.src = GREY;
  }, true);

  // ---------- the way Node answers: (req, res) ----------

  R.nodeAnswer = (handle, request) =>
    new Promise((ok, no) => {
      void (async () => {
        const url = new URL(request.url);
        const type = request.headers.get("content-type") ?? "";
        const raw = ["GET", "HEAD"].includes(request.method) ? "" : await request.clone().text();
        let body = {};
        if (type.includes("json")) try { body = raw ? JSON.parse(raw) : {}; } catch { return ok(new Response("Bad JSON", { status: 400 })); }
        else if (type.includes("urlencoded")) body = Object.fromEntries(new URLSearchParams(raw));
        else if (type.includes("form-data")) body = Object.fromEntries(await request.formData());
        else if (raw) body = raw;
        const headers = Object.fromEntries(request.headers);
        const cookies = Object.fromEntries([...R.jar.keys()].map((k) => [k, R.getCookie(k)]));
        const heard = { data: [], end: [] };
        const req = { method: request.method, url: url.pathname + url.search, originalUrl: url.pathname + url.search, path: url.pathname, baseUrl: "", headers, body, cookies, signedCookies: cookies, query: Object.fromEntries(url.searchParams), params: {}, ip: "127.0.0.1", protocol: "http", secure: false, hostname: "localhost", socket: { remoteAddress: "127.0.0.1" }, get: (n) => headers[n.toLowerCase()], header: (n) => headers[n.toLowerCase()], is: (t) => type.includes(t), accepts: (t) => [t].flat()[0], on(n, f) { heard[n]?.push(f); if (n === "end") setTimeout(() => { if (raw) for (const g of heard.data) g(R.Buffer.from(raw)); f(); }); return req; }, async *[Symbol.asyncIterator]() { if (raw) yield R.Buffer.from(raw); } };
        const out = new Headers();
        let words = "";
        const res = {
          statusCode: 200, headersSent: false, locals: {}, finished: false,
          status(n) { res.statusCode = n; return res; },
          setHeader(k, v) { out.delete(k); for (const x of [v].flat()) out.append(k, x); return res; },
          getHeader: (k) => out.get(k), removeHeader: (k) => out.delete(k),
          set(k, v) { if (isObject(k)) for (const [a, b] of Object.entries(k)) out.set(a, b); else out.set(k, v); return res; },
          type(t) { out.set("content-type", { html: "text/html", json: "application/json", text: "text/plain", txt: "text/plain", css: "text/css" }[t] ?? t); return res; },
          writeHead(n, a, b) { res.statusCode = n; for (const [k, v] of Object.entries((isObject(a) ? a : b) ?? {})) out.set(k, v); return res; },
          write(x) { words += typeof x === "string" ? x : new TextDecoder().decode(x); return true; },
          end(x) { if (res.headersSent) return res; if (x !== undefined && typeof x !== "function") res.write(x); res.headersSent = res.finished = true; ok(new Response([204, 304].includes(res.statusCode) ? null : words, { status: res.statusCode, headers: out })); for (const f of done) f(); return res; },
          json(v) { if (res.headersSent) throw new Error("Cannot set headers after they are sent to the client"); if (!out.has("content-type")) out.set("content-type", "application/json; charset=utf-8"); return res.end(JSON.stringify(v)); },
          send(v) { if (isObject(v) && !(v instanceof Uint8Array)) return res.json(v); if (!out.has("content-type")) out.set("content-type", "text/html; charset=utf-8"); return res.end(v === undefined ? "" : String(v)); },
          sendStatus(n) { return res.status(n).type("text").end(({ 200: "OK", 201: "Created", 204: "", 400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 500: "Internal Server Error" })[n] ?? String(n)); },
          redirect(a, b) { res.statusCode = b ? a : 302; out.set("location", b ?? a); return res.end(); },
          cookie(n, v, o) { R.setCookie(n, isObject(v) ? `j:${JSON.stringify(v)}` : String(v), o && { ...o, maxAge: o.maxAge && o.maxAge / 1000 }); return res; },
          clearCookie(n) { R.setCookie(n, null); return res; },
          sendFile(p, o) { const f = (o?.root && !p.startsWith("/") ? `${o.root}/${p}` : p).split("/").filter((s) => s && s !== ".").join("/"); if (!has(f)) return res.status(404).send(`There is no ${f}`); return res.type(R.typeOf(f)).end(files[f]); },
          render(view, data) { return res.status(500).type("text").end(`The preview can’t fill in the template “${view}”.`); },
          on(n, f) { if (n === "finish" || n === "close") done.push(f); return res; }, once(n, f) { return res.on(n, f); }, flushHeaders() {},
        };
        const done = [];
        try { await handle(req, res); } catch (e) { no(e); }
      })();
    });

  // ---------- the parts of Node that projects ask for ----------

  const node = (name, make) => stand.set(name, () => esm(make()));
  const parts = (p) => { const abs = p.startsWith("/"); const out = []; for (const s of p.split("/")) if (s === "..") out.pop(); else if (s && s !== ".") out.push(s); return (abs ? "/" : "") + out.join("/") || (abs ? "/" : "."); };
  const path = { sep: "/", delimiter: ":", join: (...a) => parts(a.filter(Boolean).join("/")), normalize: parts, resolve: (...a) => parts("/" + a.reduce((x, y) => (y.startsWith("/") ? y : `${x}/${y}`), "")), dirname: (p) => p.replace(/\/[^/]*$/, "") || (p.startsWith("/") ? "/" : "."), basename: (p, e = "") => { const b = p.replace(/\/$/, "").split("/").pop(); return e && b.endsWith(e) ? b.slice(0, -e.length) : b; }, extname: (p) => /[^/.](\.[^./]*)$/.exec(p)?.[1] ?? "", isAbsolute: (p) => p.startsWith("/"), relative: (a, b) => { const x = parts(a).split("/"), y = parts(b).split("/"); let i = 0; while (i < x.length && x[i] === y[i]) i++; return [...x.slice(i).map(() => ".."), ...y.slice(i)].join("/"); }, parse: (p) => { const base = path.basename(p), ext = path.extname(p); return { root: p.startsWith("/") ? "/" : "", dir: path.dirname(p), base, ext, name: ext ? base.slice(0, -ext.length) : base }; } };
  path.posix = path;
  node("path", () => path);
  const own = (p) => parts(String(p instanceof URL ? p.pathname : p)).replace(/^\/|^\.$/g, "");
  const gone = (p) => Object.assign(new Error(`ENOENT: no such file or directory, open '${p}'`), { code: "ENOENT" });
  const isDir = (p) => p === "" || Object.keys(files).some((f) => f.startsWith(`${p}/`));
  const stat = (p) => { const f = own(p); if (!has(f) && !isDir(f)) throw gone(p); return { isFile: () => has(f), isDirectory: () => !has(f), size: files[f]?.length ?? 0, mtime: new Date(), birthtime: new Date(), mtimeMs: Date.now() }; };
  const fs = {
    existsSync: (p) => has(own(p)) || isDir(own(p)),
    readFileSync: (p, how) => { const f = own(p); if (!has(f)) throw gone(p); return how ? files[f] : R.Buffer.from(files[f]); },
    writeFileSync: (p, v) => void (files[own(p)] = typeof v === "string" ? v : new TextDecoder().decode(v)),
    appendFileSync: (p, v) => void (files[own(p)] = (files[own(p)] ?? "") + v),
    unlinkSync: (p) => void delete files[own(p)], rmSync: (p) => { for (const f of Object.keys(files)) if (f === own(p) || f.startsWith(`${own(p)}/`)) delete files[f]; }, mkdirSync: () => undefined, statSync: stat, lstatSync: stat, accessSync: (p) => void stat(p),
    readdirSync: (p, o) => { const f = own(p); if (!isDir(f)) throw gone(p); const names = [...new Set(Object.keys(files).filter((x) => !f || x.startsWith(`${f}/`)).map((x) => x.slice(f ? f.length + 1 : 0).split("/")[0]))]; return o?.withFileTypes ? names.map((name) => ({ name, isFile: () => has(f ? `${f}/${name}` : name), isDirectory: () => !has(f ? `${f}/${name}` : name) })) : names; },
  };
  fs.promises = Object.fromEntries(Object.entries(fs).filter(([k]) => k.endsWith("Sync")).map(([k, f]) => [k.slice(0, -4), async (...a) => f(...a)]));
  for (const [k, f] of Object.entries(fs.promises)) fs[k] = (...a) => { const done = a.pop(); f(...a).then((v) => done(null, v), done); };
  node("fs", () => fs);
  node("fs/promises", () => fs.promises);
  node("url", () => ({ URL, URLSearchParams, fileURLToPath: (u) => new URL(u).pathname, pathToFileURL: (p) => new URL(p, ORIGIN), parse: (u) => new URL(u, ORIGIN) }));
  node("crypto", () => ({ webcrypto: crypto, subtle: crypto.subtle, randomUUID, randomBytes: (n) => R.Buffer.from(crypto.getRandomValues(new Uint8Array(n))), randomInt: (a, b) => (b === undefined ? Math.floor(Math.random() * a) : a + Math.floor(Math.random() * (b - a))), timingSafeEqual: (a, b) => a.length === b.length && a.every((x, i) => x === b[i]),
    // Not the real sums, which a browser only gives later: good for telling things apart, and said so once.
    createHash: () => digest(), createHmac: (_a, key) => digest(String(key)) }));
  // Browsers keep randomUUID for pages with an https address.
  const randomUUID = () => ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
  try { crypto.randomUUID ??= randomUUID; } catch { /* there already */ }
  let toldDigest = false;
  const digest = (seed = "") => { let all = seed; const me = { update: (v) => ((all += typeof v === "string" ? v : new TextDecoder().decode(v)), me), digest: (to) => { if (!toldDigest) { toldDigest = true; console.log("Hashes in the preview are stand-ins, not the real sums."); } let out = ""; for (let i = 0; out.length < 64; i++) { let h = 2166136261 ^ i; for (const c of all) h = Math.imul(h ^ c.charCodeAt(0), 16777619); out += (h >>> 0).toString(16).padStart(8, "0"); } return to ? (to === "base64" ? btoa(out.slice(0, 32)) : out) : R.Buffer.from(out, "hex"); } }; return me; };
  class EventEmitter { #on = {}; on(n, f) { (this.#on[n] ??= []).push(f); return this; } addListener(n, f) { return this.on(n, f); } once(n, f) { const g = (...a) => { this.off(n, g); f(...a); }; return this.on(n, g); } off(n, f) { this.#on[n] = (this.#on[n] ?? []).filter((x) => x !== f); return this; } removeListener(n, f) { return this.off(n, f); } removeAllListeners(n) { if (n) delete this.#on[n]; else this.#on = {}; return this; } emit(n, ...a) { const l = this.#on[n] ?? []; for (const f of [...l]) f.apply(this, a); return l.length > 0; } listenerCount(n) { return (this.#on[n] ?? []).length; } setMaxListeners() { return this; } }
  stand.set("events", () => Object.assign(EventEmitter, { EventEmitter, default: EventEmitter, __esModule: true }));
  node("util", () => ({ promisify: (f) => (...a) => new Promise((ok, no) => f(...a, (e, v) => (e ? no(e) : ok(v)))), inspect: (v) => JSON.stringify(v, null, 2), format: (...a) => a.join(" "), TextEncoder, TextDecoder }));
  node("os", () => ({ platform: () => "linux", cpus: () => [], EOL: "\n", hostname: () => "preview", tmpdir: () => "/tmp", type: () => "Linux" }));
  node("timers/promises", () => ({ setTimeout: (ms, v) => new Promise((r) => setTimeout(() => r(v), ms)) }));
  node("async_hooks", () => ({ AsyncLocalStorage: class { #v; run(v, f, ...a) { const was = this.#v; this.#v = v; try { return f(...a); } finally { this.#v = was; } } getStore() { return this.#v; } enterWith(v) { this.#v = v; } } }));
  node("process", () => R.process);
  node("buffer", () => ({ Buffer: R.Buffer }));
  node("dotenv", () => ({ config: () => ({ parsed: R.env }) }));
  stand.set("dotenv/config", () => ({}));
  node("bcryptjs", () => { const hash = (p) => `$2a$10$${btoa(unescape(encodeURIComponent(p)))}`; return { hash: async (p) => hash(p), hashSync: hash, compare: async (p, h) => hash(p) === h, compareSync: (p, h) => hash(p) === h, genSalt: async () => "", genSaltSync: () => "" }; });
  stand.set("bcrypt", () => R.pack("bcryptjs"));

  const axiosOf = (base = {}) => {
    const go = async (c) => {
      c = { ...base, ...c, headers: { ...base.headers, ...c.headers } };
      const url = new URL((c.baseURL && !/^https?:/.test(c.url) ? c.baseURL.replace(/\/$/, "") + "/" : "") + String(c.url ?? "").slice(c.baseURL && /^\//.test(c.url) ? 1 : 0), R.at.url);
      for (const [k, v] of Object.entries(c.params ?? {})) if (v != null) url.searchParams.set(k, v);
      const json = R.isObject(c.data) && !(c.data instanceof FormData) && !(c.data instanceof Blob);
      const res = await window.fetch(url.href, { method: (c.method ?? "get").toUpperCase(), headers: { ...(json && { "content-type": "application/json" }), ...c.headers }, body: json ? JSON.stringify(c.data) : c.data, signal: c.signal });
      const raw = await res.text();
      let data = raw;
      try { data = JSON.parse(raw); } catch { /* words, then */ }
      const response = { data, status: res.status, statusText: res.statusText, headers: Object.fromEntries(res.headers), config: c };
      if (!res.ok) throw Object.assign(new Error(`Request failed with status code ${res.status}`), { isAxiosError: true, response, config: c });
      return response;
    };
    const a = (u, c) => go(typeof u === "string" ? { ...c, url: u } : u);
    for (const m of ["get", "delete", "head", "options"]) a[m] = (url, c) => go({ ...c, method: m, url });
    for (const m of ["post", "put", "patch"]) a[m] = (url, data, c) => go({ ...c, method: m, url, data });
    return Object.assign(a, { request: go, defaults: { headers: { common: {} } }, create: (c) => axiosOf({ ...base, ...c }), isAxiosError: (e) => e?.isAxiosError === true, interceptors: { request: { use() {} }, response: { use() {} } } });
  };
  stand.set("axios", () => { const a = axiosOf(); return Object.assign(a, { default: a, __esModule: true }); });

  // What a page can do without. They come from a network, or count what visitors do.
  for (const [name, ...what] of [["@vercel/analytics/*", "Analytics", "track"], ["@vercel/analytics", "Analytics", "track"], ["@vercel/speed-insights/*", "SpeedInsights"], ["tailwindcss-animate"], ["@tailwindcss/typography"], ["@tailwindcss/forms"], ["tw-animate-css"], ["tailwindcss/*"], ["tailwindcss"], ["tailwindcss/defaultTheme"], ["vite"], ["@vitejs/*"], ["@tailwindcss/vite"]]) stand.set(name, () => esm({ ...Object.fromEntries(what.map((w) => [w, () => null])), default: Object.assign(() => null, { fontFamily: { sans: ["ui-sans-serif", "system-ui"], serif: ["ui-serif"], mono: ["ui-monospace"] } }) }));

  // ---------- addresses with holes in them, as folders write them ----------

  /** Folders to a tree: "blog/[slug]" is blog, then anything, called slug. */
  R.tree = () => ({ seg: "", files: {}, kids: new Map(), slots: new Map() });
  R.plant = (root, segs, name, path) => { let at = root; for (const s of segs) { const m = s.startsWith("@") ? at.slots : at.kids; const k = s.startsWith("@") ? s.slice(1) : s; if (!m.has(k)) m.set(k, { seg: s, files: {}, kids: new Map(), slots: new Map() }); at = m.get(k); } at.files[name] = path; };
  /** The way through the tree to a place that has one of `ends`, plain names before holes. */
  R.walk = (at, parts, ends, params = {}) => {
    const here = (n, rest, p) => { const r = R.walk(n, rest, ends, p); return r && { chain: [at, ...r.chain], params: r.params }; };
    if (!parts.length && ends.some((e) => at.files[e])) return { chain: [at], params };
    const kids = [...at.kids.values()];
    const name = parts[0] === undefined ? undefined : (() => { try { return decodeURIComponent(parts[0]); } catch { return parts[0]; } })();
    if (name !== undefined) for (const k of kids) if (k.seg === name) { const r = here(k, parts.slice(1), params); if (r) return r; }
    for (const k of kids) if (/^\((?!\.)[^)]*\)$/.test(k.seg)) { const r = here(k, parts, params); if (r) return r; }
    if (name !== undefined) for (const k of kids) { const m = /^\[(\w[\w-]*)(?:=\w+)?\]$/.exec(k.seg); if (m) { const r = here(k, parts.slice(1), { ...params, [m[1]]: name }); if (r) return r; } }
    for (const k of kids) { const m = /^\[(\[?)\.\.\.([\w-]+)(?:=\w+)?\]\]?$/.exec(k.seg); if (m && (parts.length || m[1])) { const r = here(k, [], parts.length ? { ...params, [m[2]]: R.kind === "kit" ? parts.join("/") : parts.map(decodeURIComponent) } : params); if (r) return r; } }
    return null;
  };
  R.split = (p) => p.split("/").filter(Boolean);
})();
//# sourceURL=site-serve
