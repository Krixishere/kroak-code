// Plays every server the app talks to, so that all of it can be tried without an account: KROAK_FAKE=http://127.0.0.1:4999
// makes a build for development ask here, with the name of the real host in front of the path.
import { createHash, createPrivateKey, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import http from "node:http";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
const jwt = (claims) => {
  const text = `${b64({ alg: "RS256", kid: "k1" })}.${b64(claims)}`;
  return `${text}.${sign("sha256", Buffer.from(text), createPrivateKey(privateKey.export({ type: "pkcs8", format: "pem" }))).toString("base64url")}`;
};
const codes = new Map();
/** What was asked, for the tests: method, address, headers, body. */
export const seen = [];
export const play = { denies: false, limit: false, short: false, /** What the model wants to use, one list for each round. */ calls: [], access: "", refresh: "", /** Google Drive: what lies in the app's folder. */ drive: new Map(), google: "", googleRefresh: "", /** Every token that still works, of all computers. */ googleOk: new Set(), noFolder: false };
const worksFor = (kind) => {
  const token = `${kind}${randomUUID()}`;
  play.googleOk.add(token);
  return token;
};
const md5 = (t) => createHash("md5").update(t).digest("hex");
const page = "Here is a small page.\n\n```html index.html\n<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><title>Hello</title><style>body{background:#000;color:#fff;font:700 64px system-ui;display:grid;place-content:center;min-height:100vh;margin:0}</style></head><body><h1>Hello from the plan</h1><script>document.body.dataset.bridge = String(Boolean(window.__TAURI_INTERNALS__))</script></body></html>\n```\n\nIt is done.";

const hosts = {
  "auth.openai.com": (q, url, body, res) => {
    if (url.pathname === "/.well-known/openid-configuration") return { issuer: "https://auth.openai.com", jwks_uri: "https://auth.openai.com/jwks", revocation_endpoint: "https://auth.openai.com/revoke" };
    if (url.pathname === "/jwks") return { keys: [{ ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" }] };
    if (url.pathname === "/api/accounts/authorize") {
      const p = Object.fromEntries(url.searchParams);
      const back = new URL(p.redirect_uri);
      back.searchParams.set("state", p.state);
      if (play.denies) back.searchParams.set("error", "access_denied");
      else {
        const [code, client] = [randomUUID(), p.client_id === "dynamic_agent_client" ? "oaiapp_1" : p.client_id];
        codes.set(code, { ...p, client });
        back.searchParams.set("code", code);
        if (client !== p.client_id) back.searchParams.set("client_id", client);
      }
      res.writeHead(302, { location: back.href }).end();
      return null;
    }
    if (url.pathname === "/api/accounts/oauth/token") {
      const f = Object.fromEntries(new URLSearchParams(body));
      const fresh = () => ({ access_token: (play.access = `at-${randomUUID()}`), refresh_token: (play.refresh = `rt-${randomUUID()}`), token_type: "Bearer", expires_in: play.short ? 1 : 3600 });
      if (f.grant_type === "refresh_token") return f.refresh_token === play.refresh ? fresh() : [400, { error: "invalid_grant" }];
      const p = codes.get(f.code);
      codes.delete(f.code);
      if (!p || p.client !== f.client_id || p.redirect_uri !== f.redirect_uri || createHash("sha256").update(f.code_verifier).digest("base64url") !== p.code_challenge) return [400, { error: "invalid_grant" }];
      return { ...fresh(), scope: p.scope, id_token: jwt({ iss: "https://auth.openai.com", aud: f.client_id, sub: "user-1", nonce: p.nonce, exp: Date.now() / 1000 + 3600, iat: Date.now() / 1000, email: "someone@example.com", name: "Someone" }) };
    }
    if (url.pathname === "/revoke") return {};
  },
  "api.openai.com": (q, url, body, res) => {
    if (q.headers.authorization !== `Bearer ${play.access}`) return [401, { detail: "no" }];
    if (url.pathname === "/v1/models")
      return { models: [{ slug: "gpt-6.1", display_name: "GPT-6.1", visibility: "list", context_window: 272000, supported_reasoning_levels: [{ effort: "low" }, { effort: "medium" }, { effort: "high" }] }, { slug: "gpt-6.1-mini", display_name: "GPT-6.1 mini", visibility: "list" }, { slug: "hidden", display_name: "Hidden", visibility: "hide" }] };
    if (url.pathname !== "/v1/responses") return;
    if (play.limit) return [429, { error: { code: "subscription_sharing_usage_limit_exceeded", message: "limit" } }];
    const ask = JSON.parse(body);
    for (const no of ["temperature", "max_output_tokens", "previous_response_id", "user", "truncation"]) if (no in ask) return [400, { error: { code: "subscription_sharing_unsupported_capability", param: no } }];
    if (ask.store !== false || !ask.stream) return [400, { error: { code: "subscription_sharing_unsupported_capability", param: "store" } }];
    if (ask.reasoning?.effort === "none") return [400, { error: { message: "Unsupported reasoning effort" } }];
    res.writeHead(200, { "content-type": "text/event-stream", "x-request-id": "req_1" });
    const send = (e) => res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    void (async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      send({ type: "response.created", response: { id: "resp_1" } });
      const calls = play.calls.shift();
      if (calls) {
        calls.forEach(([name, args], i) => send({ type: "response.output_item.done", item: { type: "function_call", id: `fc_${i}`, status: "completed", call_id: `call_${Date.now()}_${i}`, name, arguments: JSON.stringify(args) } }));
        send({ type: "response.completed", response: { id: "resp_1", usage: { input_tokens: 1200, output_tokens: 30, total_tokens: 1230 } } });
        return res.end();
      }
      send({ type: "response.reasoning_summary_part.added" });
      for (const w of "The person wants a small page. One file is enough for it.".match(/.{1,9}/g)) send({ type: "response.reasoning_summary_text.delta", delta: w }), await wait(20);
      for (const w of page.match(/[^]{1,24}/g)) send({ type: "response.output_text.delta", delta: w }), await wait(10);
      send({ type: "response.output_item.done", item: { type: "message", id: "m", role: "assistant", content: [{ type: "output_text", text: page }] } });
      send({ type: "response.completed", response: { id: "resp_1", usage: { input_tokens: 1200, output_tokens: 300, total_tokens: 1500, output_tokens_details: { reasoning_tokens: 40 } } } });
      res.end();
    })();
    return null;
  },
  "api.oneprovider.dev": (q, url) => {
    const key = (q.headers.authorization ?? "").replace("Bearer ", "") || q.headers["x-api-key"];
    if (key !== "sk-real-oneprovider-key") return [401, { error: { message: "Invalid API key", type: "authentication_error" } }];
    if (url.pathname === "/v1/models") return { object: "list", data: [{ id: "gpt-6-luna", object: "model", owned_by: "openai" }] };
    return [402, { error: { message: "no credits", type: "insufficient_quota" } }];
  },
  "accounts.google.com": (q, url, body, res) => {
    const p = Object.fromEntries(url.searchParams);
    const code = randomUUID();
    codes.set(code, { ...p, client: p.client_id });
    const back = new URL(p.redirect_uri);
    back.searchParams.set("state", p.state);
    back.searchParams.set("code", code);
    res.writeHead(302, { location: back.href }).end();
    return null;
  },
  "oauth2.googleapis.com": (q, url, body) => {
    const f = Object.fromEntries(new URLSearchParams(body));
    if (url.pathname === "/revoke") return play.googleOk.has(f.token) ? (play.googleOk.clear(), {}) : [400, { error: "invalid_token" }];
    if (f.client_secret !== "played-word") return [401, { error: "invalid_client" }];
    if (f.grant_type === "refresh_token") return play.googleOk.has(f.refresh_token) ? { access_token: worksFor("ya-"), expires_in: 3600, scope: "" } : [400, { error: "invalid_grant" }];
    const p = codes.get(f.code);
    codes.delete(f.code);
    if (!p || p.client !== f.client_id || p.redirect_uri !== f.redirect_uri || createHash("sha256").update(f.code_verifier).digest("base64url") !== p.code_challenge) return [400, { error: "invalid_grant" }];
    return { access_token: (play.google = worksFor("ya-")), refresh_token: (play.googleRefresh = worksFor("1//")), expires_in: 3600, scope: play.noFolder ? "openid" : p.scope, id_token: jwt({ iss: "https://accounts.google.com", aud: f.client_id, sub: "g-1", nonce: p.nonce, exp: Date.now() / 1000 + 3600, iat: Date.now() / 1000, email: "someone@gmail.com", name: "Someone Else" }) };
  },
  "www.googleapis.com": (q, url, body, res) => {
    if (url.pathname === "/oauth2/v3/certs") return { keys: [{ ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" }] };
    if (!play.googleOk.has((q.headers.authorization ?? "").replace("Bearer ", ""))) return [401, { error: { code: 401, errors: [{ reason: "authError" }] } }];
    const id = url.pathname.split("/files/")[1];
    const as = (f) => ({ id: f.id, md5Checksum: md5(f.text), appProperties: f.about });
    if (q.method === "GET" && !id) return url.searchParams.get("spaces") === "appDataFolder" ? { files: [...play.drive.values()].toReversed().map(as) } : [403, { error: { errors: [{ reason: "insufficientFilePermissions" }] } }];
    if (id && !play.drive.has(id)) return [404, { error: { errors: [{ reason: "notFound" }] } }];
    if (q.method === "GET") return JSON.parse(play.drive.get(id).text);
    if (q.method === "DELETE") return play.drive.delete(id), res.writeHead(204).end(), null;
    if (url.searchParams.get("uploadType") !== "multipart") return;
    const edge = /boundary=(.+)$/.exec(q.headers["content-type"])[1];
    const [about, text] = body.split(`--${edge}`).slice(1, 3).map((p) => p.slice(p.indexOf("\r\n\r\n") + 4, -2));
    const { appProperties, parents } = JSON.parse(about);
    if (!id && parents?.[0] !== "appDataFolder") return [403, { error: { errors: [{ reason: "insufficientFilePermissions" }] } }];
    const f = { id: id ?? randomUUID(), text, about: Object.fromEntries(Object.entries({ ...play.drive.get(id)?.about, ...appProperties }).filter(([, v]) => v !== null)) };
    play.drive.delete(f.id);
    play.drive.set(f.id, f);
    return as(f);
  },
  // One of the services in models/.
  "api.mistral.ai": (q, url, body, res) => {
    if (q.headers.authorization !== "Bearer real-mistral-key") return [401, { detail: "Unauthorized" }];
    if (url.pathname === "/v1/models") return { object: "list", data: [{ id: "codestral-latest" }, { id: "mistral-small-latest" }, { id: "of-tomorrow" }] };
    if (url.pathname !== "/v1/chat/completions") return;
    if (play.limit) return [429, { message: "Rate limit exceeded" }];
    res.writeHead(200, { "content-type": "text/event-stream" });
    const send = (e) => res.write(`data: ${JSON.stringify(e)}\n\n`);
    for (const content of page.match(/[^]{1,60}/g)) send({ id: "m1", choices: [{ index: 0, delta: { content } }] });
    send({ id: "m1", choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 900, completion_tokens: 200, total_tokens: 1100 } });
    res.end("data: [DONE]\n\n");
    return null;
  },
};
export const serve = (port = 4999) =>
  new Promise((ready) => {
    const server = http.createServer(async (q, res) => {
      let body = "";
      for await (const c of q) body += c;
      const [, host, path] = /^\/([^/]+)(\/.*)$/.exec(q.url) ?? [];
      const url = new URL(path ?? "/", "http://x");
      seen.push({ method: q.method, host, path: url.pathname, query: Object.fromEntries(url.searchParams), headers: q.headers, body });
      const out = hosts[host]?.(q, url, body, res);
      if (out === null) return;
      const [status, json] = Array.isArray(out) ? out : out ? [200, out] : [404, { error: { message: "nothing here" } }];
      res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(json));
    });
    server.listen(port, "127.0.0.1", () => ready(server));
  });
if (process.argv[1] === import.meta.filename) await serve();
