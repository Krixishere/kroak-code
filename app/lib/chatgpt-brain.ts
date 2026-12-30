import type { Brain } from "@/lib/kroak-agent";
import type { Tool } from "@/lib/kroak-tools";
import { TomdacatError, type ChatTurn, type RawCall, type ReasoningEffort, type TokenUsage, type ToolTurn } from "@/lib/tomdacat";
import { CHATGPT, LIMIT_REACHED, STAND } from "./accounts";

// A ChatGPT plan answers through the Responses API, with rules of its own: nothing is stored there, everything is
// streamed, and tools come in a namespace.
// https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations

const SPACE = "kit";

type Item = Record<string, unknown> & { type?: string };
type Failure = { code?: unknown; message?: unknown; param?: unknown };
type Event = { type?: string; delta?: string; item?: Item; response?: { id?: string; output?: Item[]; usage?: Usage; error?: Failure | null; incomplete_details?: { reason?: string } | null }; code?: unknown; message?: unknown };
type Usage = { input_tokens?: number; output_tokens?: number; total_tokens?: number; input_tokens_details?: { cached_tokens?: number }; output_tokens_details?: { reasoning_tokens?: number } };

const str = (v: unknown) => (typeof v === "string" ? v : "");
/** What went wrong, in words for the person whose plan it is. */
export function chatGptTrouble(status: number, e: Failure | null | undefined): TomdacatError {
  const code = str(e?.code);
  const said = str(e?.message).slice(0, 200);
  const words = /usage_limit_exceeded|rate_limit_exceeded|insufficient_quota/.test(code)
    ? LIMIT_REACHED
    : /not_eligible|scope_not_authorized|invalid_authorization/.test(code)
      ? "This ChatGPT plan can’t be used in other apps. Its workspace or OpenAI’s rules don’t allow it."
      : /usage_unavailable|user_unavailable/.test(code)
        ? "ChatGPT couldn’t look up your plan just now. Try again in a minute."
        : /unsupported_capability/.test(code)
          ? `ChatGPT doesn’t offer this through a plan${str(e?.param) ? ` (${str(e?.param).slice(0, 60)})` : ""}.`
          : code === "context_length_exceeded"
            ? "The conversation is too long for this model. Start a new one."
            : status === 401
              ? "ChatGPT doesn’t accept this sign-in any more. Sign in again in Settings."
              : status === 403
                ? `ChatGPT refused this${said ? `: ${said}` : ""}.`
                : status === 429
                  ? "That was a lot at once for ChatGPT. Wait a minute."
                  : status >= 500
                    ? "ChatGPT has trouble right now."
                    : `ChatGPT couldn’t answer${said ? `: ${said}` : ""}.`;
  return new TomdacatError(status, words, "chatgpt");
}
async function failure(res: Response): Promise<TomdacatError> {
  // Refused at the door it says {"detail": …}, further in {"error": {…}}.
  const body = (await res.json().catch(() => null)) as { error?: Failure; detail?: unknown } | null;
  return chatGptTrouble(res.status, body?.error ?? { message: str(body?.detail) });
}

async function* events(body: ReadableStream<Uint8Array>): AsyncGenerator<Event> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      text += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = text.split(/\r?\n/);
      text = done ? "" : (lines.pop() ?? "");
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        try {
          yield JSON.parse(data) as Event;
        } catch {
          /* a line that isn't an event */
        }
      }
      if (done) return;
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

/** Levels a model refused, and what it took instead: a lower one, or none named at all. */
const GENTLER: Record<string, string | undefined> = { max: "xhigh", xhigh: "high", none: "low" };
const took = new Map<string, string | undefined>();

const usageOf = (u: Usage): TokenUsage => ({
  prompt_tokens: u.input_tokens,
  completion_tokens: u.output_tokens,
  total_tokens: u.total_tokens,
  prompt_tokens_details: { cached_tokens: u.input_tokens_details?.cached_tokens },
  completion_tokens_details: { reasoning_tokens: u.output_tokens_details?.reasoning_tokens },
});

export function chatGptBrain(opts: { model: string; system: string; messages: (ChatTurn | ToolTurn)[]; tools: Tool[]; effort?: ReasoningEffort; pictures?: string[] }): Brain {
  const model = opts.model.slice(CHATGPT.length);
  const input: Item[] = opts.messages.map((m, i) => {
    const content = str(m.content);
    const pictures = i === opts.messages.length - 1 ? (opts.pictures ?? []) : [];
    return pictures.length ? { role: m.role, content: [{ type: "input_text", text: content }, ...pictures.map((image_url) => ({ type: "input_image", image_url }))] } : { role: m.role, content };
  });
  const tools = opts.tools.length
    ? [{ type: "namespace", name: SPACE, description: "What the person has connected to Kroak Code.", tools: opts.tools.map((t) => ({ type: "function", name: t.name, description: t.description, parameters: t.input_schema, strict: false })) }]
    : [];
  const wanted = opts.effort === "minimal" ? "none" : opts.effort;
  const key = `${model} ${wanted}`;
  let made: Item[] = [];

  const post = (effort: string | undefined, last: boolean, signal: AbortSignal) =>
    fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${STAND.chatgpt}`, "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify({
        model,
        instructions: opts.system,
        input,
        store: false,
        stream: true,
        ...(effort && { reasoning: { effort, ...(effort !== "none" && { summary: "auto" }) }, include: ["reasoning.encrypted_content"] }),
        ...(tools.length && { tools, tool_choice: last ? "none" : "auto" }),
      }),
      signal,
    }).catch((e) => {
      if (signal.aborted) throw e;
      // The Rust side says it in whole sentences when the sign-in has ended.
      const said = e instanceof Error ? e.message : "";
      throw new TomdacatError(0, /ChatGPT/.test(said) ? said : "Couldn’t reach ChatGPT.", "chatgpt");
    });

  return {
    async *round({ signal, last }) {
      made = [];
      const at = Date.now();
      let effort = took.has(key) ? took.get(key) : wanted;
      let res = await post(effort, last, signal);
      while (!res.ok) {
        const text = await res.clone().text().catch(() => "");
        if (res.status !== 400 || !effort || !/effort|reasoning/i.test(text)) throw await failure(res);
        took.set(key, (effort = GENTLER[effort]));
        res = await post(effort, last, signal);
      }
      const request = res.headers.get("x-request-id")?.slice(0, 200);
      if (request) yield { request };
      let id = "";
      let wrote = 0;
      let parts = 0;
      const calls: RawCall[] = [];
      let end: Event | undefined;
      const sent = (how: string, usage?: TokenUsage) => ({ sent: { id: id || undefined, request, at, ms: Date.now() - at, usage, end: how, wrote, extra: 0 } });
      try {
        for await (const e of events(res.body!)) {
          if (e.type === "response.created" && e.response?.id) yield { id: (id = e.response.id.slice(0, 200)) };
          else if ((e.type === "response.output_text.delta" || e.type === "response.refusal.delta") && e.delta) {
            wrote += e.delta.length;
            yield { text: e.delta };
          } else if (e.type === "response.reasoning_summary_part.added") {
            if (parts++) yield { reasoning: "\n\n" };
          } else if (e.type === "response.reasoning_summary_text.delta" && e.delta) {
            wrote += e.delta.length;
            yield { reasoning: e.delta };
          } else if (e.type === "response.output_item.added") yield e.item?.type === "function_call" ? { writing: str(e.item.name) } : { busy: true };
          else if (e.type === "response.output_item.done" && e.item) {
            made.push(e.item);
            if (e.item.type === "function_call") {
              calls.push({ id: str(e.item.call_id), name: str(e.item.name), args: str(e.item.arguments) });
              wrote += str(e.item.arguments).length;
            }
          } else if (e.type === "response.failed") throw chatGptTrouble(500, e.response?.error);
          else if (e.type === "error") throw chatGptTrouble(500, { code: e.code, message: e.message });
          else if (e.type === "response.completed" || e.type === "response.incomplete") {
            end = e;
            break;
          }
        }
        // Only its own word counts: a stream that just ends was cut off.
        if (!end) throw new TomdacatError(0, "The connection to ChatGPT broke off.", "chatgpt");
      } catch (e) {
        if (wrote || id) yield sent(signal.aborted ? "stopped" : "broke off");
        if (signal.aborted || e instanceof TomdacatError) throw e;
        throw new TomdacatError(0, "The connection to ChatGPT broke off.", "chatgpt");
      }
      const usage = end.response?.usage && usageOf(end.response.usage);
      const why = end.type === "response.incomplete" ? (end.response?.incomplete_details?.reason === "content_filter" ? "content_filter" : "length") : calls.length ? "tool_calls" : "stop";
      yield sent(why, usage);
      if (usage) yield { usage };
      // A call from an answer that was cut off may be half a call.
      if (calls.length && why === "tool_calls") yield { calls };
      yield { finish: why };
    },
    answer(calls, results) {
      // Nothing is stored there: its thoughts, sealed, and its calls go back with the results.
      input.push(...made.map(({ id: _id, status: _status, ...item }) => item), ...calls.map((c, i) => ({ type: "function_call_output", call_id: c.id, output: results[i].output })));
    },
  };
}
