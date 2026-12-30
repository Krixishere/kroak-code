// A small client for MCP servers over Streamable HTTP: open, list the tools, call one. It runs on the server only: the
// key of a server never reaches a page, and what a server sends back is limited in size and time.

export type Door = { url: string; key?: string; /** The header the key goes in; Authorization by default. */ header?: string };
export type FoundTool = { name: string; about: string; schema: Record<string, unknown>; reads: boolean };

const VERSION = "2025-06-18";
const MAX_BYTES = 1_000_000;
const MAX_ANSWER = 24_000;
const MAX_SCHEMA = 8_000;

/** Its message can be shown to a person as it is. */
export class McpError extends Error {}

const FORBIDDEN = /^(host|cookie|set-cookie|content-.*|transfer-encoding|connection|upgrade|origin|referer|accept|mcp-.*|cf-.*|x-forwarded-.*|sec-.*|proxy-.*)$/i;
export const isHeader = (h: string) => /^[a-z][a-z0-9-]{1,39}$/i.test(h) && !FORBIDDEN.test(h);

/** The address of a server on the open internet, or why it can't be one. */
export function readAddress(raw: string): { url: string } | { error: string } {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return { error: "That isn’t an address. It looks like https://example.com/mcp" };
  }
  if (u.protocol !== "https:") return { error: "The address has to start with https://" };
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  // Names only: no numbers (URL has already turned odd spellings of an IP into dots) and nothing inside a network.
  if (u.username || u.password || (u.port && u.port !== "443") || !host.includes(".") || host.startsWith("[") || /^[\d.]+$/.test(host) || /\.(local|localhost|internal|intranet|lan|home|corp|arpa|test|invalid|onion)$/.test(host))
    return { error: "Only servers on the open internet work, by name and over the usual https port." };
  if (u.href.length > 400) return { error: "This address is too long." };
  u.hash = "";
  return { url: u.href };
}

type Message = { id?: unknown; result?: unknown; error?: { message?: unknown } };
const isAnswer = (m: unknown, id: number): m is Message => !!m && typeof m === "object" && (m as Message).id === id && ("result" in m || "error" in m);

/** Reads until the answer with this id is there, whichever of the two ways the server chose to send it. */
async function readAnswer(res: Response, id: number): Promise<Message> {
  const stream = (res.headers.get("content-type") ?? "").includes("text/event-stream");
  const reader = res.body?.getReader();
  if (!reader) throw new McpError("The server sent nothing back.");
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  const pick = (json: string) => {
    let data: unknown;
    try {
      data = JSON.parse(json);
    } catch {
      return null;
    }
    return (Array.isArray(data) ? data : [data]).find((m) => isAnswer(m, id)) as Message | undefined;
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (value) {
        bytes += value.length;
        if (bytes > MAX_BYTES) throw new McpError("The server’s answer is too long.");
        text += decoder.decode(value, { stream: true });
      }
      if (stream) {
        const events = text.replace(/\r\n?/g, "\n").split("\n\n");
        // What follows the last blank line is still on its way.
        text = done ? "" : (events.pop() ?? "");
        for (const e of events) {
          const data = e
            .split("\n")
            .filter((l) => l.startsWith("data:"))
            .map((l) => l.slice(5).replace(/^ /, ""))
            .join("\n");
          const found = data && pick(data);
          if (found) return found;
        }
      }
      if (done) break;
    }
    const found = stream ? null : pick(text);
    if (found) return found;
  } finally {
    void reader.cancel().catch(() => {});
  }
  throw new McpError("The server’s answer isn’t MCP.");
}

export class McpSession {
  private n = 0;
  private session: string | null = null;
  private version = VERSION;
  private constructor(
    private door: Door,
    private signal: AbortSignal,
  ) {}

  private async post(body: object, ms: number): Promise<Response> {
    const { url, key, header } = this.door;
    const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": this.version };
    if (this.session) headers["Mcp-Session-Id"] = this.session;
    if (key) headers[header || "Authorization"] = header || /\s/.test(key) ? key : `Bearer ${key}`;
    let res: Response;
    try {
      // An address that was checked must not lead on to one that wasn't.
      res = await fetch(url, { method: "POST", redirect: "manual", headers, body: JSON.stringify(body), signal: AbortSignal.any([this.signal, AbortSignal.timeout(ms)]) });
    } catch (e) {
      if (this.signal.aborted) throw e;
      throw new McpError(e instanceof Error && e.name === "TimeoutError" ? "The server took too long." : "Couldn’t reach the server.");
    }
    if (res.ok) return res;
    void res.body?.cancel().catch(() => {});
    if (res.status === 401 || res.status === 403) throw new McpError(key ? "The server didn’t take this key." : "This server wants a key.");
    if (res.status === 404 || res.status === 405) throw new McpError("There is no MCP server at this address. Older ones that only speak SSE don’t work here.");
    if (res.status >= 300 && res.status < 400) throw new McpError("The server sends on to another address. Enter that one.");
    if (res.status === 429) throw new McpError("The server is busy. Try again in a minute.");
    throw new McpError(`The server answered with an error (${res.status}).`);
  }

  private async ask(method: string, params: object, ms: number): Promise<Record<string, unknown>> {
    const id = ++this.n;
    const res = await this.post({ jsonrpc: "2.0", id, method, params }, ms);
    if (method === "initialize") this.session = res.headers.get("mcp-session-id");
    let m: Message;
    try {
      m = await readAnswer(res, id);
    } catch (e) {
      if (e instanceof McpError || this.signal.aborted) throw e;
      throw new McpError("The server took too long.");
    }
    if (m.error) throw new McpError(`The server said: ${String(m.error.message ?? "no").slice(0, 300)}`);
    return (m.result && typeof m.result === "object" ? m.result : {}) as Record<string, unknown>;
  }

  static async open(door: Door, signal: AbortSignal): Promise<McpSession> {
    const s = new McpSession(door, signal);
    const hello = await s.ask("initialize", { protocolVersion: VERSION, capabilities: {}, clientInfo: { name: "kroak-code", version: "1.0.0" } }, 12_000);
    if (typeof hello.protocolVersion === "string" && /^[\w.-]{1,20}$/.test(hello.protocolVersion)) s.version = hello.protocolVersion;
    const res = await s.post({ jsonrpc: "2.0", method: "notifications/initialized" }, 8000);
    void res.body?.cancel().catch(() => {});
    return s;
  }

  async tools(max: number): Promise<FoundTool[]> {
    const out: FoundTool[] = [];
    let cursor: unknown;
    for (let page = 0; page < 5 && out.length < max; page++) {
      const r = await this.ask("tools/list", cursor ? { cursor } : {}, 12_000);
      for (const t of Array.isArray(r.tools) ? (r.tools as Record<string, unknown>[]) : []) {
        const name = typeof t?.name === "string" ? t.name : "";
        const raw = t?.inputSchema && typeof t.inputSchema === "object" ? (t.inputSchema as Record<string, unknown>) : {};
        const schema = { ...raw, type: "object", properties: raw.properties && typeof raw.properties === "object" ? raw.properties : {} };
        if (!name || name.length > 128 || out.length >= max || JSON.stringify(schema).length > MAX_SCHEMA) continue;
        const hints = (t.annotations ?? {}) as { readOnlyHint?: unknown };
        out.push({ name, about: String(t.description ?? t.title ?? "").replace(/\s+/g, " ").trim().slice(0, 700), schema, reads: hints.readOnlyHint === true });
      }
      cursor = r.nextCursor;
      if (!cursor) break;
    }
    return out;
  }

  async call(name: string, args: object): Promise<{ text: string; failed: boolean }> {
    const r = await this.ask("tools/call", { name, arguments: args }, 60_000);
    const parts = (Array.isArray(r.content) ? (r.content as Record<string, unknown>[]) : []).map((c) => {
      if (c?.type === "text") return String(c.text ?? "");
      const res = c?.resource as { text?: unknown; uri?: unknown } | undefined;
      if (c?.type === "resource" && res) return typeof res.text === "string" ? res.text : `[file ${String(res.uri ?? "")}]`;
      if (c?.type === "resource_link") return `[${String(c.name ?? "file")}](${String(c.uri ?? "")})`;
      return `[${String(c?.type ?? "something")}, not shown here]`;
    });
    const text = parts.join("\n\n").trim() || (r.structuredContent ? JSON.stringify(r.structuredContent) : "");
    return { text: text.length > MAX_ANSWER ? `${text.slice(0, MAX_ANSWER)}\n\n[cut here: the rest was too long]` : text || "(nothing)", failed: r.isError === true };
  }

  /** Lets go of a session the server keeps. Whether it hears that doesn't matter. */
  async close(): Promise<void> {
    if (!this.session) return;
    const { url, key, header } = this.door;
    await fetch(url, {
      method: "DELETE",
      redirect: "manual",
      headers: { "Mcp-Session-Id": this.session, "MCP-Protocol-Version": this.version, ...(key ? { [header || "Authorization"]: header || /\s/.test(key) ? key : `Bearer ${key}` } : {}) },
      signal: AbortSignal.timeout(2000),
    }).catch(() => {});
  }
}
