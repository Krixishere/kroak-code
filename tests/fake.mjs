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
export const play = { denies: false, limit: false, short: false, /** How long a Claude of OneProvider thinks without a word, in ms. */ silence: 300, /** What the model wants to use, one list for each round. */ calls: [], access: "", refresh: "", /** What the model answers. */ page: "Here is a small page.\n\n```html index.html\n<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><title>Hello</title><style>body{background:#000;color:#fff;font:700 64px system-ui;display:grid;place-content:center;min-height:100vh;margin:0}</style></head><body><h1>Hello from the plan</h1><script>document.body.dataset.bridge = String(Boolean(window.__TAURI_INTERNALS__))</script></body></html>\n```\n\nIt is done.", /** krixishere.org: what is kept there, packed, and every sign-in that still works. */ copies: new Map(), members: new Set() };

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
      for (const w of play.page.match(/[^]{1,24}/g)) send({ type: "response.output_text.delta", delta: w }), await wait(10);
      send({ type: "response.output_item.done", item: { type: "message", id: "m", role: "assistant", content: [{ type: "output_text", text: play.page }] } });
      send({ type: "response.completed", response: { id: "resp_1", usage: { input_tokens: 1200, output_tokens: 300, total_tokens: 1500, output_tokens_details: { reasoning_tokens: 40 } } } });
      res.end();
    })();
    return null;
  },
  "api.oneprovider.dev": (q, url, body, res) => {
    const key = (q.headers.authorization ?? "").replace("Bearer ", "") || q.headers["x-api-key"];
    if (key !== "sk-real-oneprovider-key") return [401, { error: { message: "Invalid API key", type: "authentication_error" } }];
    if (url.pathname === "/v1/models") return { object: "list", data: [{ id: "gpt-6-luna", object: "model", owned_by: "openai" }, { id: "claude-haiku-5-5", object: "model", owned_by: "anthropic" }] };
    if (url.pathname === "/v1/messages") {
      // Says nothing at all while it thinks, as a gateway may.
      setTimeout(() => {
        res.writeHead(200, { "content-type": "text/event-stream" });
        for (const e of [
          { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 12, output_tokens: 0 } } },
          { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
          { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Thought over for long." } },
          { type: "content_block_stop", index: 0 },
          { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } },
          { type: "message_stop" },
        ])
          res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
        res.end();
      }, play.silence);
      return null;
    }
    return [402, { error: { message: "no credits", type: "insufficient_quota" } }];
  },
  // The site with an account on it. Its real side is tested where it lives; this one keeps to the same words.
  "krixishere.org": (q, url, body, res, raw) => {
    if (url.pathname === "/code/app") {
      const code = randomUUID();
      codes.set(code, url.searchParams.get("challenge"));
      const back = new URL(`http://127.0.0.1:${url.searchParams.get("port")}/auth/callback`);
      back.searchParams.set("state", url.searchParams.get("state"));
      back.searchParams.set(...(play.denies ? ["error", "cancelled"] : ["code", code]));
      res.writeHead(302, { location: back.href }).end();
      return null;
    }
    const [, to, id] = /^\/api\/app\/([a-z]+)(?:\/([\w-]+))?$/.exec(url.pathname) ?? [];
    if (to === "token") {
      const ask = JSON.parse(body);
      const challenge = codes.get(ask.code);
      codes.delete(ask.code);
      if (!challenge || createHash("sha256").update(ask.verifier).digest("base64url") !== challenge) return [400, { error: "expired" }];
      const token = `kr-${randomUUID()}`;
      play.members.add(token);
      return { token, user: { id: "github:1", name: "Someone Else", via: "github" } };
    }
    const token = (q.headers.authorization ?? "").replace("Bearer ", "");
    if (!play.members.has(token)) return [401, { error: "ended" }];
    if (to === "out") return play.members.delete(token), { ok: true };
    if (to === "account") return (play.me = null), play.copies.clear(), play.members.clear(), { ok: true };
    if (to === "me") {
      if (q.method !== "PUT") return play.me ?? { name: "", picture: "", at: 0 };
      play.me = { ...JSON.parse(body), at: Date.now() };
      return { at: play.me.at };
    }
    if (to !== "chats") return;
    const c = play.copies.get(id);
    if (!id) return { chats: [...play.copies].map(([id, c]) => ({ id, sum: c.sum, gone: !c.bytes, size: c.bytes?.length ?? 0 })), used: 0, most: 40e6, me: play.me?.at ?? 0 };
    if (q.method === "GET") return c?.bytes ? (res.writeHead(200, { "content-type": "application/octet-stream" }).end(c.bytes), null) : [404, { error: "none" }];
    if ((c?.sum ?? "") !== q.headers["x-was"]) return [409, { error: "changed" }];
    const sum = q.method === "PUT" ? q.headers["x-sum"] : createHash("sha256").update(randomUUID()).digest("hex");
    play.copies.set(id, { sum, bytes: q.method === "PUT" ? raw : null });
    return { sum };
  },
  // One of the services in models/.
  "api.mistral.ai": (q, url, body, res) => {
    if (q.headers.authorization !== "Bearer real-mistral-key") return [401, { detail: "Unauthorized" }];
    if (url.pathname === "/v1/models") return { object: "list", data: [{ id: "codestral-latest" }, { id: "mistral-small-latest" }, { id: "of-tomorrow" }] };
    if (url.pathname !== "/v1/chat/completions") return;
    if (play.limit) return [429, { message: "Rate limit exceeded" }];
    res.writeHead(200, { "content-type": "text/event-stream" });
    const send = (e) => res.write(`data: ${JSON.stringify(e)}\n\n`);
    for (const content of play.page.match(/[^]{1,60}/g)) send({ id: "m1", choices: [{ index: 0, delta: { content } }] });
    send({ id: "m1", choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 900, completion_tokens: 200, total_tokens: 1100 } });
    res.end("data: [DONE]\n\n");
    return null;
  },
};
export const serve = (port = 4999) =>
  new Promise((ready) => {
    const server = http.createServer(async (q, res) => {
      const parts = [];
      for await (const c of q) parts.push(c);
      const raw = Buffer.concat(parts);
      const body = raw.toString();
      const [, host, path] = /^\/([^/]+)(\/.*)$/.exec(q.url) ?? [];
      const url = new URL(path ?? "/", "http://x");
      seen.push({ method: q.method, host, path: url.pathname, query: Object.fromEntries(url.searchParams), headers: q.headers, body });
      const out = hosts[host]?.(q, url, body, res, raw);
      if (out === null) return;
      const [status, json] = Array.isArray(out) ? out : out ? [200, out] : [404, { error: { message: "nothing here" } }];
      res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(json));
    });
    server.listen(port, "127.0.0.1", () => ready(server));
  });
if (process.argv[1] === import.meta.filename) await serve();
