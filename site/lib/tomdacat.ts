// tomdacat: an OpenAI-compatible chat API (https://ai.tomdacat.com/docs). Server-only: it needs the API key.

import type { Effort } from "./ai-models";
import { ONEPROVIDER_URL } from "./oneprovider";

export const TOMDACAT_URL = "https://ai.tomdacat.com/v1/chat/completions";

export type ChatTurn = { role: "user" | "assistant"; content: string };
/** What the API takes besides plain turns: the model's own tool calls, and what each of them returned. */
export type ToolTurn =
  | { role: "user"; content: ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[] }
  | { role: "assistant"; content: string | null; reasoning_content?: string; tool_calls: { id: string; type: "function"; function: { name: string; arguments: string } }[] }
  | { role: "tool"; tool_call_id: string; content: string };
export type FunctionTool = { type: "function"; function: { name: string; description: string; parameters: object } };
export type Credentials = { key: string; url?: string; password?: string; oneprovider?: false };
export type ChatCredentials = Credentials | { key: string; oneprovider: true; password?: never; url?: never };

export class TomdacatError extends Error {
  readonly status: number;
  readonly type: string;
  /** When a used-up plan goes on, as far as it said so. */
  resets?: number;
  constructor(status: number, message: string, type = "") {
    super(message || `tomdacat answered ${status}`);
    this.status = status;
    this.type = type;
  }
}

/** What a failure means for the visitor and for the admin log. */
export function explainError(e: TomdacatError): { code: "limit" | "not_configured" | "unavailable" | "failed" | "empty"; visitor: string; admin: string } {
  if (e.type === "empty") return { code: "empty", visitor: "The model sent back an empty answer. Try again, or pick another model.", admin: "Sent back an empty answer." };
  const why = e.message ? ` (${e.message})` : "";
  switch (e.status) {
    case 401:
    case 403:
      return { code: "not_configured", visitor: "The assistant’s API key isn’t valid.", admin: `The API key was rejected${why}.` };
    case 402:
      return { code: "unavailable", visitor: "The assistant is resting for now. Try again later.", admin: `The tomdacat account is out of credits${why}.` };
    case 404:
      return { code: "unavailable", visitor: "That model isn’t available right now. Pick another one.", admin: `Unknown model${why}.` };
    case 429:
      return { code: "limit", visitor: "Too many people are chatting right now. Try again in a minute.", admin: `tomdacat rate limit${why}.` };
    case 400:
      return { code: "failed", visitor: "Something went wrong. Please try again.", admin: `tomdacat rejected the request${why}.` };
    default:
      return { code: "failed", visitor: "Something went wrong. Please try again.", admin: `tomdacat error ${e.status}${why}.` };
  }
}

function headers({ key, password }: ChatCredentials): HeadersInit {
  return {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...(password ? { "X-Api-Key-Password": password } : {}),
  };
}

async function failure(res: Response): Promise<TomdacatError> {
  let message = "";
  let type = "";
  try {
    const body = (await res.json()) as { error?: { message?: string; type?: string } | string; message?: string };
    if (typeof body.error === "string") message = body.error;
    else {
      message = body.error?.message ?? body.message ?? "";
      type = body.error?.type ?? "";
    }
  } catch {
    /* not JSON */
  }
  return new TomdacatError(res.status, message.slice(0, 200), type);
}

type Said = { content?: unknown; refusal?: unknown; reasoning_content?: unknown; reasoning?: unknown; tool_calls?: unknown };
/** What one event of the stream, or a whole answer in one piece, can hold. */
type Choice = { delta?: Said; message?: Said; text?: unknown; finish_reason?: string | null };

const words = (v: unknown): string =>
  typeof v === "string" ? v : Array.isArray(v) ? v.map((p) => (typeof p === "string" ? p : typeof p?.text === "string" ? p.text : "")).join("") : "";
/** Text from a choice: streamed deltas, a whole message, or content parts. A model that says no may put that in `refusal`. */
const textOf = (c: Choice | undefined) => words(c?.delta?.content) || words(c?.message?.content) || words(c?.text) || words(c?.delta?.refusal) || words(c?.message?.refusal);
/** Thoughts come apart from the answer, under one of two names. */
const thoughtOf = (c: Choice | undefined) => {
  for (const s of [c?.delta, c?.message]) for (const v of [s?.reasoning_content, s?.reasoning]) if (typeof v === "string" && v) return v;
  return "";
};

/** How long an answer may get, for models that said they can't write as much as they were asked for. */
const roomOf = new Map<string, number | null>();
/** Their own limit, read from the refusal ("max_tokens must be at most 8192"), or none: then they decide. */
function roomFrom(message: string, asked: number): number | null {
  const less = (message.replace(/(\d),(?=\d{3})/g, "$1").match(/\d{4,}/g) ?? []).map(Number).filter((n) => n >= 1024 && n < asked);
  return less.length ? Math.max(...less) : null;
}

/** How OneProvider spells a level: GPT can leave thinking out, others only do less of it. */
const spell = (effort: ReasoningEffort, model: string) => (effort !== "minimal" ? effort : /(^|\/)gpt-/i.test(model) ? "none" : "low");
/** What to try when a model refuses a level, down to not naming one at all. */
const GENTLER: Record<string, string | undefined> = { max: "xhigh", xhigh: "high", none: "low" };
/** Levels a model refused, and what it took instead. */
const effortOf = new Map<string, string | undefined>();

/** Models whose server won't take the wish for a token count. */
const countless = new Set<string>();

const AFTER_END_MS = 1500;
/** Said to be over before a word came: then the word may still be on its way. */
const EMPTY_END_MS = 8000;
const SILENCE_MS = 20_000;

export type TokenUsage = {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  /** Parts of the prompt with prices of their own. */
  prompt_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number };
  completion_tokens_details?: { reasoning_tokens?: number };
  /** What tomdacat says it took, where it does. */
  credits?: number;
};
/** A tool the model wants run. `args` is the raw JSON text it wrote. */
export type RawCall = { id: string; name: string; args: string };
/** One request that has ended, well or badly: what it is called, and what it took. */
export type Sent = { id?: string; request?: string; at: number; ms: number; usage?: TokenUsage; end: string; /** In characters: what it wrote and thought, and what it was asked on top of the conversation. */ wrote: number; extra: number };
export type Chunk = { /** What tomdacat calls this answer: its support can look it up. */ id?: string; /** The request itself, by the name its server gave it. */ request?: string; sent?: Sent; text?: string; reasoning?: string; finish?: string; usage?: TokenUsage; calls?: RawCall[]; /** The tool whose call is being written right now. */ writing?: string; /** At work, with nothing to show yet. */ busy?: boolean; /** It only thought, and is asked once more for the answer. */ again?: boolean };
/** "minimal" asks for as little thinking as the model allows. */
export type ReasoningEffort = "minimal" | Effort;

type CallPart = { index?: number; id?: string; function?: { name?: string; arguments?: string | object } };

/** Puts tool calls together: a stream sends each in pieces, told apart by index (or by id, where there is none). */
function callCollector() {
  const parts: RawCall[] = [];
  return {
    add(list: unknown) {
      if (!Array.isArray(list)) return;
      for (const [i, c] of (list as CallPart[]).entries()) {
        const at = typeof c.index === "number" ? c.index : c.id && parts.some((p) => p?.id && p.id !== c.id) && !parts.some((p) => p?.id === c.id) ? parts.length : i;
        if (at < 0 || at > 15) continue;
        const call = (parts[at] ??= { id: "", name: "", args: "" });
        if (c.id) call.id = c.id;
        if (c.function?.name) call.name = c.function.name;
        const a = c.function?.arguments;
        if (typeof a === "string") call.args += a;
        else if (a && typeof a === "object") call.args = JSON.stringify(a);
      }
    },
    all: () => parts.filter((c) => c?.name).map((c, i) => ({ ...c, id: c.id || `call_${i}` })),
  };
}

/**
 * Streams a reply. Yields text as it arrives, the tools the model wants run, and the finish reason at the end.
 * Handles servers that ignore `stream: true` and answer with one JSON body.
 */
export async function* streamChat(opts: {
  credentials: ChatCredentials;
  model: string;
  system: string;
  messages: (ChatTurn | ToolTurn)[];
  tools?: FunctionTool[];
  /** The last round: the tools stay listed (earlier turns mention them), but the model has to answer. */
  noMoreCalls?: boolean;
  signal?: AbortSignal;
  /** tomdacat's reasoning_effort, for models that can think. "minimal" keeps thinking as low as the model allows. */
  reasoningEffort?: ReasoningEffort;
  /** The most it may write, thinking included. Left out, tomdacat's own limit counts, and thinking can fill all of it. */
  room?: number;
}): AsyncGenerator<Chunk> {
  const viaOneProvider = opts.credentials.oneprovider;
  const cacheKey = opts.credentials.url ? `${opts.credentials.url} ${opts.model}` : viaOneProvider ? `oneprovider:${opts.model}` : opts.model;
  const known = roomOf.get(cacheKey);
  const room = opts.room && (known === undefined ? opts.room : known ? Math.min(known, opts.room) : undefined);
  const wanted = opts.reasoningEffort && (viaOneProvider ? spell(opts.reasoningEffort, opts.model) : opts.reasoningEffort);
  const effortKey = `${cacheKey} ${wanted}`;
  let effort: string | undefined = effortOf.has(effortKey) ? effortOf.get(effortKey) : wanted;
  const post = (max: number | undefined, count: boolean) =>
    fetch(viaOneProvider ? `${ONEPROVIDER_URL}/chat/completions` : (opts.credentials.url ?? TOMDACAT_URL), {
      method: "POST",
      redirect: "error",
      headers: headers(opts.credentials),
      body: JSON.stringify({
        model: opts.model,
        stream: true,
        // Without this a stream may end without saying what it took.
        ...(count ? { stream_options: { include_usage: true } } : {}),
        ...(max ? { max_tokens: max } : {}),
        ...(effort ? { reasoning_effort: effort } : {}),
        ...(opts.tools?.length ? { tools: opts.tools, tool_choice: opts.noMoreCalls ? "none" : "auto" } : {}),
        messages: [{ role: "system", content: opts.system }, ...opts.messages],
      }),
      signal: opts.signal,
    }).catch((e) => {
      // A network/DNS/TLS failure throws a bare TypeError/AbortError here, with no HTTP status at all.
      // Let a deliberate abort (our own signals) pass through unchanged; wrap anything else so callers
      // get a real status/message instead of it surfacing as an unexplained status 0.
      if (opts.signal?.aborted) throw e;
      throw new TomdacatError(0, e instanceof Error ? e.message.slice(0, 200) : "network error");
    });
  let max = room;
  // OneProvider documents OpenAI SSE, but not the optional usage extension.
  let count = !viaOneProvider && !countless.has(cacheKey);
  let less: number | null | undefined;
  let refused = false;
  let res = await post(max, count);
  while (!res.ok) {
    const no = await failure(res);
    const wrong = no.status === 400 || no.status === 422;
    const poor = no.status === 402 && /max_tokens|afford/i.test(no.message);
    if ((viaOneProvider || opts.credentials.url) && effort && wrong && /effort|reasoning|thinking/i.test(no.message)) {
      // Not a level of this model.
      effort = GENTLER[effort];
      effortOf.set(effortKey, effort);
    } else if (room && less === undefined && (poor || (wrong && /token/i.test(no.message) && !/stream_options|include_usage/.test(no.message)))) {
      // It can't write that much, or the credits left don't stretch to it: ask for as much as goes.
      const most = roomFrom(no.message, room);
      max = most ?? undefined;
      if (poor) less = null;
      else roomOf.set(cacheKey, (less = most));
    } else if (count && (wrong || no.status === 500 || no.status === 502)) {
      // Perhaps it was the wish for a count: an answer matters more than its price.
      count = false;
      refused = wrong;
    } else throw no;
    res = await post(max, count);
  }
  if (refused) countless.add(cacheKey);

  const calls = callCollector();
  let finished = false;
  let spoke = "";
  let id = "";
  const request = res.headers.get("x-request-id");
  if (request) yield { request: request.slice(0, 200) };

  type Event = {
    id?: unknown;
    status?: unknown;
    error?: { message?: unknown; type?: unknown; code?: unknown; status?: unknown } | string;
    choices?: Choice[];
    usage?: TokenUsage | null;
    tomdacat?: { creditsCharged?: unknown } | null;
  };
  let used: TokenUsage | undefined;
  function* take(event: Event): Generator<Chunk> {
    if (event.error) {
      const detail = typeof event.error === "object" ? event.error : undefined;
      const status = typeof detail?.status === "number" ? detail.status : typeof event.status === "number" ? event.status : 500;
      const type = typeof detail?.type === "string" ? detail.type : typeof detail?.code === "string" ? detail.code : "";
      const message = typeof event.error === "string" ? event.error : typeof detail?.message === "string" ? detail.message : "";
      throw new TomdacatError(status, message.slice(0, 200), type);
    }
    if (typeof event.id === "string" && event.id && !id) yield { id: (id = event.id.slice(0, 200)) };
    const choice = event.choices?.[0];
    // GLM and DeepSeek stream their chain of thought separately from the answer.
    const reasoning = thoughtOf(choice);
    if (reasoning && (choice?.delta || !spoke)) yield { reasoning };
    // Some repeat the whole answer in the last event: said is said.
    const text = choice?.delta || !spoke ? textOf(choice) : "";
    if (text) {
      spoke = text;
      yield { text };
    }
    const part = choice?.delta?.tool_calls ?? (calls.all().length ? undefined : choice?.message?.tool_calls);
    if (part) {
      calls.add(part);
      yield { writing: calls.all().at(-1)?.name };
    }
    if (choice?.finish_reason) {
      finished = true;
      yield { finish: choice.finish_reason };
    }
    // Some count along the way: the last one stands.
    const paid = event.tomdacat?.creditsCharged;
    if (event.usage || typeof paid === "number") yield { usage: (used = { ...used, ...event.usage, ...(typeof paid === "number" && paid >= 0 ? { credits: paid } : {}) }) };
  }
  const parse = (json: string): Event | null => {
    try {
      const v: unknown = JSON.parse(json);
      return v && typeof v === "object" ? (v as Event) : null;
    } catch {
      return null;
    }
  };

  const reader = res.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";
  /** Everything so far, until it turns out to be a stream: servers that ignore `stream: true` answer in one piece of JSON. */
  let whole: string | null = "";
  try {
    read: while (true) {
      const next = reader.read();
      // Some servers leave the line open after the last word. Past the finish only the token count can still come;
      // a model that falls silent mid-answer is given longer.
      const heard = Boolean(spoke) || calls.all().length > 0;
      const got = finished || spoke ? await within(next, finished ? (heard ? AFTER_END_MS : EMPTY_END_MS) : SILENCE_MS) : await next;
      if (got === "silent") {
        next.catch(() => {});
        // Ends like a finished sentence: then it was one, and only the goodbye is missing.
        if (finished || /[.!?…:)\]}"”’`*_]\s*$/.test(spoke)) break;
        throw new TomdacatError(504, "the model fell silent mid-answer");
      }
      const { value, done } = got;
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      // The last line may lack its line break: once nothing follows, it is whole all the same.
      buffer = done ? "" : (lines.pop() ?? "");
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith("data:")) {
          if (whole !== null) whole += `${raw}\n`;
          continue;
        }
        whole = null;
        const data = line.slice(5).trim();
        if (data === "[DONE]") break read;
        const event = data ? parse(data) : null;
        if (event) yield* take(event);
      }
      if (done) break;
    }
    const one = whole ? parse(whole) : null;
    if (one) {
      yield* take(one);
      if (!finished) yield { finish: "stop" };
    }
  } catch (e) {
    // The answer was already whole: a line that breaks after it changes nothing.
    if (!finished || !(spoke || calls.all().length)) {
      if (viaOneProvider && !opts.signal?.aborted && !(e instanceof TomdacatError))
        throw new TomdacatError(0, e instanceof Error ? e.message.slice(0, 200) : "stream interrupted", "stream_interrupted");
      throw e;
    }
  } finally {
    // Not awaited: a server that doesn't hang up may not answer this either.
    void reader.cancel().catch(() => {});
  }
  if (calls.all().length) yield { calls: calls.all() };
}

/** What came next, or "silent" when nothing did in time. */
function within<T>(next: Promise<T>, ms: number): Promise<T | "silent"> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<"silent">((r) => (timer = setTimeout(() => r("silent"), ms)));
  return Promise.race([next, late]).finally(() => clearTimeout(timer));
}

/** One short request to check a key and a model from the admin panel. */
export async function testKey(credentials: Credentials, model: string): Promise<{ ok: true; reply: string; ms: number } | { ok: false; error: string }> {
  const started = Date.now();
  try {
    const res = await fetch(TOMDACAT_URL, {
      method: "POST",
      headers: headers(credentials),
      body: JSON.stringify({ model, messages: [{ role: "user", content: "Reply with one word: ribbit" }] }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return { ok: false, error: explainError(await failure(res)).admin };
    const body = (await res.json()) as { choices?: Choice[] };
    return { ok: true, reply: textOf(body.choices?.[0]).trim().slice(0, 80), ms: Date.now() - started };
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.name === "TimeoutError" ? "tomdacat didn’t answer within 30 s." : "Couldn’t reach tomdacat." };
  }
}
