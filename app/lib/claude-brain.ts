import type { Brain } from "@/lib/kroak-agent";
import type { Tool } from "@/lib/kroak-tools";
import { TomdacatError, type ChatTurn, type RawCall, type ReasoningEffort, type TokenUsage, type ToolTurn } from "@/lib/tomdacat";
import { locale, tr } from "@/lib/code/i18n";
import { lookAtLimits, stopHelp, stopLine, stopped } from "./claude-limits";
import { CLAUDE_LIMIT, CLAUDE_PLAN, learnRoom } from "./claude-plan";
import { native, type ClaudeNews } from "./native";

// One answer of Claude Code is one program that runs from the first word to the last. What the site calls a round is
// the stretch until it wants tools: then it waits for what they give, and goes on in the next round.

type End = Extract<ClaudeNews, { is: "end" }>;
type Limit = Extract<ClaudeNews, { is: "limit" }>;
type Usage = { input_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number; output_tokens?: number; output_tokens_details?: { thinking_tokens?: number } };

const told = (status: number, words: string) => new TomdacatError(status, words, "told");
/** When a used-up plan goes on, in words that don't need a date for today. */
function untilWhen(resets: number): string {
  const at = new Date(resets * 1000);
  const soon = at.getTime() - Date.now() < 20 * 3600e3;
  return at.toLocaleString(locale(), soon ? { timeStyle: "short" } : { dateStyle: "medium", timeStyle: "short" });
}
export function claudeTrouble(e: Pick<End, "kind" | "status" | "said">, limit?: Limit): TomdacatError {
  const status = e.status ?? 0;
  if (e.kind === "rate_limit" || status === 429 || limit?.status === "rejected") {
    const used = told(429, limit?.resets ? `${tr(CLAUDE_LIMIT)} ${tr("It goes on at {0}.", untilWhen(limit.resets))}` : tr(CLAUDE_LIMIT));
    used.resets = limit?.resets ? limit.resets * 1000 : undefined;
    return used;
  }
  if (/^authentication|^oauth/.test(e.kind) || status === 401) return told(401, tr("Claude Code isn’t signed in any more. Sign in again in Settings."));
  if (e.kind === "billing_error" || status === 402) return told(402, tr("This Claude account has nothing left to pay with."));
  if (e.kind === "model_not_found" || status === 404) return told(404, tr("That model isn’t available right now. Pick another one."));
  if (e.kind === "overloaded" || status >= 500) return told(status || 529, tr("Claude has trouble right now."));
  return told(status, `${tr("Claude couldn’t answer")}${e.said ? `: ${e.said.slice(0, 200)}` : "."}`);
}

const usageOf = (u: Usage): TokenUsage => {
  const read = (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
  return { prompt_tokens: read, completion_tokens: u.output_tokens, total_tokens: read + (u.output_tokens ?? 0), prompt_tokens_details: { cached_tokens: u.cache_read_input_tokens }, completion_tokens_details: { reasoning_tokens: u.output_tokens_details?.thinking_tokens } };
};

/** It takes one question at a time, so what was said before goes along inside it. */
export function asOne(messages: (ChatTurn | ToolTurn)[]): string {
  const text = (m: ChatTurn | ToolTurn) => (typeof m.content === "string" ? m.content : "");
  const before = messages.slice(0, -1).filter(text);
  const now = text(messages.at(-1)!);
  if (!before.length) return now;
  return `The conversation so far, oldest first. What stands under “assistant” you have said yourself.\n\n<conversation>\n${before.map((m) => `<message from="${m.role}">\n${text(m)}\n</message>`).join("\n")}\n</conversation>\n\nThe newest message, which you answer now:\n\n${now}`;
}
const pictureOf = (url: string) => {
  const [, media, data] = /^data:([\w/+.-]+);base64,(.*)$/s.exec(url) ?? [];
  return media ? [{ media, data }] : [];
};

const ENOUGH = "No more tools for this answer. Write it now, with what you have.";

export function claudePlanBrain(opts: { model: string; system: string; messages: (ChatTurn | ToolTurn)[]; tools: Tool[]; effort?: ReasoningEffort; pictures?: string[] }): Brain {
  /** What has come and wasn't read yet. */
  const news: ClaudeNews[] = [];
  let wake = () => {};
  let broke: Error | undefined;
  let id = 0;
  let limit: Limit | undefined;

  const begin = (signal: AbortSignal) => {
    const talk = native.claudeAsk(
      {
        model: opts.model.slice(CLAUDE_PLAN.length),
        effort: opts.effort === "minimal" ? "low" : opts.effort,
        system: opts.system,
        text: asOne(opts.messages),
        pictures: (opts.pictures ?? []).flatMap(pictureOf),
        tools: opts.tools.map(({ name, description, input_schema }) => ({ name, description, input_schema })),
      },
      (n) => {
        news.push(n);
        wake();
      },
    );
    id = talk.id;
    talk.done.catch((e) => {
      broke = e instanceof Error ? e : new Error(String(e));
      wake();
    });
    signal.addEventListener("abort", () => {
      native.claudeStop(id);
      wake();
    });
  };
  async function next(signal: AbortSignal): Promise<ClaudeNews> {
    for (;;) {
      if (signal.aborted) throw signal.reason;
      const n = news.shift();
      if (n) return n;
      if (broke) throw told(0, tr(broke.message));
      await new Promise<void>((go) => (wake = go));
    }
  }

  return {
    async *round({ signal, last }) {
      if (!id) {
        const no = stopped(opts.model);
        if (no) {
          const e = told(402, `${stopLine(no)} ${stopHelp(no)}`);
          e.resets = no.resets;
          throw e;
        }
        begin(signal);
      }
      let calls: RawCall[] = [];
      let at = Date.now();
      let wrote = 0;
      let request = "";
      const sent = (how: string, usage?: TokenUsage) => ({ sent: { id: request || undefined, at, ms: Date.now() - at, usage, end: how, wrote, extra: 0 } });
      let over = true;
      try {
        for (;;) {
          const n = await next(signal);
          if (n.is === "message") {
            at = Date.now();
            over = false;
            yield { id: (request = n.id) };
          } else if (n.is === "text") {
            wrote += n.text.length;
            yield { text: n.text };
          } else if (n.is === "thought") {
            wrote += n.text.length;
            yield n.text ? { reasoning: n.text } : { busy: true };
          } else if (n.is === "busy") yield n.tool ? { writing: n.tool } : { busy: true };
          else if (n.is === "call") {
            wrote += n.args.length;
            calls.push({ id: n.id, name: n.name, args: n.args });
          } else if (n.is === "limit") limit = n;
          else if (n.is === "turn") {
            const usage = usageOf(n.usage);
            const why = n.stop === "tool_use" ? "tool_calls" : n.stop === "max_tokens" ? "length" : n.stop === "refusal" ? "content_filter" : "stop";
            over = true;
            yield sent(why, usage);
            yield { usage, finish: why };
            wrote = 0;
            if (calls.length && !last) return yield { calls };
            for (const c of calls) native.claudeResult(id, c.id, ENOUGH, true);
            calls = [];
          } else if (n.is === "end") {
            if (n.room) learnRoom(opts.model, n.room);
            void lookAtLimits(limit?.status === "rejected");
            if (n.failed) throw claudeTrouble(n, limit);
            return;
          }
        }
      } catch (e) {
        if (!over) yield sent(signal.aborted ? "stopped" : "broke off");
        throw e;
      }
    },
    answer(calls, results) {
      calls.forEach((c, i) => native.claudeResult(id, c.id, results[i].output, Boolean(results[i].failed)));
    },
  };
}
