import Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL } from "./ai";
import { runTool, type Tool, type ToolResult } from "./kroak-tools";
import { mockReply, mockThoughts } from "./kroak-mock";
import { thinksByBudget, type Effort } from "./ai-models";
import { streamChat, TomdacatError, type ChatTurn, type Chunk, type ChatCredentials, type FunctionTool, type RawCall, type ReasoningEffort, type TokenUsage, type ToolTurn } from "./tomdacat";

/*
 * One answer can take several rounds: the model asks for tools, they run here, it reads what came back and goes on.
 * A "brain" hides how each provider keeps that conversation; the loop in api/chat drives it.
 */

export type Call = { id: string; name: string; args: Record<string, unknown> | null };
export type Brain = {
  /** One round. The last one may not ask for tools any more. */
  round: (opts: { signal: AbortSignal; last: boolean }) => AsyncGenerator<Chunk>;
  /** What the calls of the round just finished returned, in the same order. */
  answer: (calls: RawCall[], results: ToolResult[]) => void;
};

/** Arguments are run only when they are a whole JSON object: a cut-off one is sent back, never guessed. */
export function readCall(raw: RawCall): Call {
  try {
    const args: unknown = JSON.parse(raw.args || "{}");
    return { id: raw.id, name: raw.name, args: args && typeof args === "object" && !Array.isArray(args) ? (args as Record<string, unknown>) : null };
  } catch {
    return { id: raw.id, name: raw.name, args: null };
  }
}

export const runCall = (tools: Tool[], call: Call) =>
  runTool(
    tools.find((t) => t.name === call.name),
    call.args,
  );

/** How much of its thoughts goes along when a model has to be asked again for the answer itself, in characters. */
const NOTES = 60_000;
/** Thinking counts towards the length of an answer. When it took all of the room, the thoughts are handed back as
 *  notes and only the answer is left to write: what was paid for isn't lost, and it doesn't think it all again. */
const wrapUp = (notes: string, late: boolean): ToolTurn | ChatTurn => ({
  role: "user",
  content: `${late ? "You have been thinking for long enough" : "Your thinking took up all the room, and no answer came"}.${notes ? ` These are your notes so far:\n<notes>\n${notes.length > NOTES ? `…${notes.slice(-NOTES)}` : notes}\n</notes>\nThey were written by you, for you.` : ""} Don't think it through again. Write the final answer to my last message now, whole, and don't mention this note.`,
});
const plus = (a: TokenUsage, b: TokenUsage): TokenUsage => {
  const both = (x?: number, y?: number) => (x === undefined && y === undefined ? undefined : (x ?? 0) + (y ?? 0));
  const of = (u: TokenUsage) => u.total_tokens ?? both(u.prompt_tokens, u.completion_tokens);
  return {
    prompt_tokens: both(a.prompt_tokens, b.prompt_tokens),
    completion_tokens: both(a.completion_tokens, b.completion_tokens),
    total_tokens: both(of(a), of(b)),
    prompt_tokens_details: {
      cached_tokens: both(a.prompt_tokens_details?.cached_tokens, b.prompt_tokens_details?.cached_tokens),
      cache_write_tokens: both(a.prompt_tokens_details?.cache_write_tokens, b.prompt_tokens_details?.cache_write_tokens),
    },
    completion_tokens_details: { reasoning_tokens: both(a.completion_tokens_details?.reasoning_tokens, b.completion_tokens_details?.reasoning_tokens) },
    // One without a price would make the sum too low.
    credits: a.credits === undefined || b.credits === undefined ? undefined : a.credits + b.credits,
  };
};

export function tomdacatBrain(opts: {
  credentials: ChatCredentials;
  model: string;
  system: string;
  messages: (ChatTurn | ToolTurn)[];
  tools: Tool[];
  effort?: ReasoningEffort;
  /** The most one round may write, thinking included. */
  room: number;
  /** Still only thinking after this long (ms): it is told to answer. */
  patience: number;
  /** Data addresses that go along with the last message. */
  pictures?: string[];
}): Brain {
  const { messages } = opts;
  const asks = messages.at(-1);
  if (opts.pictures?.length && asks?.role === "user" && typeof asks.content === "string")
    messages[messages.length - 1] = { role: "user", content: [{ type: "text", text: asks.content }, ...opts.pictures.map((url) => ({ type: "image_url" as const, image_url: { url } }))] };
  const tools: FunctionTool[] = opts.tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.input_schema } }));
  let said = "";
  let thought = "";
  return {
    async *round({ signal, last }) {
      said = "";
      thought = "";
      let late = false;
      let used: TokenUsage | undefined;
      let counted = true;
      for (let again = false; ; again = true) {
        const enough = new AbortController();
        let busy = false;
        const timer = again ? undefined : setTimeout(() => thought && !said.trim() && !busy && enough.abort(), opts.patience);
        let finish = "";
        let usage: TokenUsage | undefined;
        const notes = again ? wrapUp(thought, late) : undefined;
        const about: { id?: string; request?: string } = {};
        const at = Date.now();
        let wrote = 0;
        const sent = (end: string) => ({ sent: { ...about, at, ms: Date.now() - at, usage, end, wrote, extra: notes?.content?.length ?? 0 } });
        try {
          const asked = notes ? [...messages, notes] : messages;
          for await (const chunk of streamChat({ credentials: opts.credentials, model: opts.model, system: opts.system, messages: asked, tools, noMoreCalls: last, signal: AbortSignal.any([signal, enough.signal]), reasoningEffort: again && opts.effort ? "minimal" : opts.effort, room: opts.room })) {
            // Held back until it is clear that this was the answer.
            const { finish: f, usage: u, ...rest } = chunk;
            if (f) finish = f;
            if (u) usage = u;
            if (chunk.id) about.id = chunk.id;
            if (chunk.request) about.request = chunk.request;
            wrote += (chunk.text?.length ?? 0) + (chunk.reasoning?.length ?? 0) + (chunk.calls?.reduce((n, c) => n + c.args.length, 0) ?? 0);
            if (chunk.text) said += chunk.text;
            if (chunk.reasoning && !again) thought += chunk.reasoning;
            if (chunk.calls || chunk.writing) busy = true;
            if (Object.keys(rest).length) yield rest;
          }
        } catch (e) {
          // It had begun to answer, so it is paid for.
          if ((wrote || about.id || about.request) && !(enough.signal.aborted && !signal.aborted)) yield sent(signal.aborted ? "stopped" : "broke off");
          // The first try was paid for, whatever becomes of the second one.
          if (again && !signal.aborted && e instanceof TomdacatError) {
            if (used && counted) yield { usage: used };
            if (!said.trim()) yield { finish: "length" };
            return;
          }
          if (!enough.signal.aborted || signal.aborted) throw e;
        } finally {
          clearTimeout(timer);
        }
        late = enough.signal.aborted;
        yield sent(late ? "stopped" : finish);
        // A round that sent no count of its own makes the sum worthless: then all of it is estimated.
        counted &&= Boolean(usage);
        if (usage) used = used ? plus(used, usage) : usage;
        // A model that only thought, or ran out of room while it did, is asked once for the answer itself.
        const nothing = !said.trim() && !busy && finish !== "content_filter";
        if (!again && nothing && (thought || finish === "length") && !signal.aborted) {
          yield { again: true };
          continue;
        }
        if (used && counted) yield { usage: used };
        if (finish) yield { finish };
        return;
      }
    },
    answer(calls, results) {
      messages.push({
        role: "assistant",
        content: said || null,
        // Models that think between calls want their thoughts back, or they refuse the next round.
        ...(thought ? { reasoning_content: thought } : {}),
        tool_calls: calls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: c.args || "{}" } })),
      });
      calls.forEach((c, i) => messages.push({ role: "tool", tool_call_id: c.id, content: results[i].output }));
    },
  };
}

export function claudeBrain(opts: { apiKey: string; system: string; messages: ChatTurn[]; tools: Tool[]; maxTokens: number; effort?: Effort; model?: string; /** Show a summary of what it thinks. */ think?: boolean; /** Data addresses that go along with the last message. */ pictures?: string[] }): Brain {
  const model = opts.model ?? AI_MODEL;
  // Haiku has no model to fall back to.
  const falls = /^claude-(fable|opus|sonnet)-/.test(model);
  const client = new Anthropic({ apiKey: opts.apiKey });
  const messages: Anthropic.Beta.BetaMessageParam[] = [...opts.messages];
  if (opts.pictures?.length)
    messages[messages.length - 1] = {
      role: "user",
      content: [...opts.pictures.map((p) => ({ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data: p.slice(p.indexOf(",") + 1) } })), { type: "text", text: opts.messages.at(-1)!.content }],
    };
  const tools: Anthropic.Beta.BetaTool[] = opts.tools.map(({ name, description, input_schema }) => ({ name, description, input_schema }));
  let turn: Anthropic.Beta.BetaMessage | null = null;
  return {
    async *round({ signal, last }) {
      const at = Date.now();
      const reply = client.beta.messages.stream(
        {
          model,
          max_tokens: opts.maxTokens,
          ...(falls ? { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const } : {}),
          ...(opts.think ? { thinking: { type: "adaptive" as const, display: "summarized" as const } } : {}),
          output_config: { effort: opts.effort ?? "low" },
          // With tools the same conversation goes back every round: what was read once costs a tenth the next time.
          ...(tools.length ? { cache_control: { type: "ephemeral" as const } } : {}),
          system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
          ...(tools.length ? { tools, tool_choice: { type: last ? "none" : "auto" } as const } : {}),
          messages,
        },
        { signal },
      );
      for await (const event of reply) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield { text: event.delta.text };
        else if (event.type === "content_block_delta" && event.delta.type === "thinking_delta" && event.delta.thinking) yield { reasoning: event.delta.thinking };
        else if (event.type === "content_block_start" && event.content_block.type === "tool_use") yield { writing: event.content_block.name };
        // A summary comes only once the thought is over, which can take minutes.
        else if (event.type === "content_block_start" || event.type === "message_start") yield { busy: true };
      }
      turn = await reply.finalMessage();
      const u = turn.usage;
      const read = u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
      const usage = { prompt_tokens: read, completion_tokens: u.output_tokens, total_tokens: read + u.output_tokens, prompt_tokens_details: { cached_tokens: u.cache_read_input_tokens ?? 0, cache_write_tokens: u.cache_creation_input_tokens ?? 0 } };
      yield { usage, sent: { id: turn.id, request: reply.request_id ?? undefined, at, ms: Date.now() - at, usage, end: turn.stop_reason ?? "", wrote: 0, extra: 0 } };
      // Calls count only when the turn ended to make them: any other stop can leave one half-written.
      if (turn.stop_reason === "tool_use")
        yield { calls: turn.content.flatMap((b) => (b.type === "tool_use" ? [{ id: b.id, name: b.name, args: JSON.stringify(b.input ?? {}) }] : [])) };
      yield { finish: turn.stop_reason === "refusal" ? "content_filter" : turn.stop_reason === "max_tokens" ? "length" : (turn.stop_reason ?? "stop") };
    },
    answer(calls, results) {
      if (!turn) return;
      // The whole turn goes back unchanged, thinking blocks included, with every result in one message.
      messages.push(
        { role: "assistant", content: turn.content },
        { role: "user", content: calls.map((c, i) => ({ type: "tool_result" as const, tool_use_id: c.id, content: results[i].output, ...(results[i].failed ? { is_error: true } : {}) })) },
      );
    },
  };
}

/** How a Claude model is told how much to think. Haiku 4.5 takes a number of tokens and no level, the newer ones a level. */
export function thinking(model: string, think: boolean, effort: Effort, room: number): Pick<Anthropic.MessageStreamParams, "thinking" | "output_config"> {
  if (thinksByBudget(model)) return think ? { thinking: { type: "enabled", budget_tokens: Math.min(effort === "low" ? 2000 : effort === "medium" ? 6000 : 14_000, room >> 1) } } : {};
  return { ...(think && { thinking: { type: "adaptive", display: "summarized" } }), output_config: { effort: think ? effort : "low" } };
}

/** OneProvider's Claude models use the Anthropic Messages API, which returns their thinking blocks. */
export function oneProviderClaudeBrain(opts: { apiKey: string; baseURL: string; model: string; system: string; messages: ChatTurn[]; tools: Tool[]; maxTokens: number; effort?: Effort; think?: boolean; pictures?: string[] }): Brain {
  const client = new Anthropic({ apiKey: opts.apiKey, baseURL: opts.baseURL });
  const messages: Anthropic.MessageParam[] = [...opts.messages];
  if (opts.pictures?.length)
    messages[messages.length - 1] = {
      role: "user",
      content: [...opts.pictures.map((p) => ({ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data: p.slice(p.indexOf(",") + 1) } })), { type: "text", text: opts.messages.at(-1)!.content }],
    };
  const tools = opts.tools.map(({ name, description, input_schema }) => ({ name, description, input_schema }));
  let turn: Anthropic.Message | null = null;
  let how = thinking(opts.model, Boolean(opts.think), opts.effort ?? "low", opts.maxTokens);
  return {
    async *round({ signal, last }) {
      const at = Date.now();
      const ask = () => client.messages.stream(
        {
          model: opts.model,
          max_tokens: opts.maxTokens,
          ...how,
          system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
          ...(tools.length ? { tools, tool_choice: { type: last ? "none" : "auto" } as const } : {}),
          messages,
        },
        { signal },
      );
      let reply = ask();
      // Listened to from the start: what comes with the first answer of the server would be gone otherwise.
      let events = reply[Symbol.asyncIterator]();
      try {
        await reply.withResponse();
      } catch (e) {
        // The gateway knows a model that takes no level or no thinking: then it answers in its own way.
        if (!(e instanceof Anthropic.BadRequestError) || !Object.keys(how).length || !/effort|thinking|output_config/i.test(e.message)) throw e;
        how = {};
        reply = ask();
        events = reply[Symbol.asyncIterator]();
      }
      for await (const event of { [Symbol.asyncIterator]: () => events }) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield { text: event.delta.text };
        else if (event.type === "content_block_delta" && event.delta.type === "thinking_delta" && event.delta.thinking) yield { reasoning: event.delta.thinking };
        else if (event.type === "content_block_start" && event.content_block.type === "tool_use") yield { writing: event.content_block.name };
        else if (event.type === "content_block_start" || event.type === "message_start") yield { busy: true };
      }
      const finished = await reply.finalMessage();
      turn = finished;
      const u = finished.usage;
      const read = u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
      const usage = { prompt_tokens: read, completion_tokens: u.output_tokens, total_tokens: read + u.output_tokens, prompt_tokens_details: { cached_tokens: u.cache_read_input_tokens ?? 0, cache_write_tokens: u.cache_creation_input_tokens ?? 0 } };
      yield { usage, sent: { id: finished.id, request: reply.request_id ?? undefined, at, ms: Date.now() - at, usage, end: finished.stop_reason ?? "", wrote: 0, extra: 0 } };
      if (finished.stop_reason === "tool_use")
        yield { calls: finished.content.flatMap((b) => (b.type === "tool_use" ? [{ id: b.id, name: b.name, args: JSON.stringify(b.input ?? {}) }] : [])) };
      yield { finish: finished.stop_reason === "refusal" ? "content_filter" : finished.stop_reason === "max_tokens" ? "length" : (finished.stop_reason ?? "stop") };
    },
    answer(calls, results) {
      if (!turn) return;
      messages.push(
        { role: "assistant", content: turn.content },
        { role: "user", content: calls.map((c, i) => ({ type: "tool_result" as const, tool_use_id: c.id, content: results[i].output, ...(results[i].failed ? { is_error: true } : {}) })) },
      );
    },
  };
}

/** Demo replies for trying the panel without a key (AI_MOCK=1). The tools it calls are the real ones. */
export function mockBrain(opts: { messages: ChatTurn[]; tools: Tool[]; name: string; email: string; projects: string[]; thinks: boolean; post?: { title: string; text: string } }): Brain {
  const question = opts.messages[opts.messages.length - 1].content;
  const seen: { name: string; output: string }[] = [];
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  return {
    async *round({ signal }) {
      await wait(seen.length ? 500 : 900);
      for (const word of opts.thinks ? mockThoughts(question, seen.length > 0).split(/(?<= )/) : []) {
        if (signal.aborted) return;
        yield { reasoning: word };
        await wait(24);
      }
      const { text, calls } = mockReply(question, seen, new Set(opts.tools.map((t) => t.name)), opts);
      for (const word of (text ?? "").split(/(?<= )/)) {
        if (signal.aborted) return;
        if (word) yield { text: word };
        await wait(26);
      }
      for (const c of calls ?? []) {
        yield { writing: c.name };
        if (opts.tools.find((t) => t.name === c.name)?.writing) await wait(1200);
      }
      if (calls) yield { calls: calls.map((c, i) => ({ id: `demo_${seen.length}_${i}`, name: c.name, args: JSON.stringify(c.args) })) };
      yield { finish: calls ? "tool_calls" : "stop" };
    },
    answer(calls, results) {
      calls.forEach((c, i) => seen.push({ name: c.name, output: results[i].output }));
    },
  };
}
