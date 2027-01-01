import { addTally, creditsFor, tokensIn, type Cost, type Tally } from "../tally";
import { LIMIT, type Asked, type CodeEvent, type CodeRequest, type Step } from "./shared";

export type Answer = { text: string; thought: string; model: string; cut: boolean; tokens: number; tally?: Tally; /** What goes in and what it costs, known from the start. */ read: number; cost?: Cost; /** What it looked up on the way. */ steps?: Step[]; /** Its thinking ran long: it was told to write. */ again?: boolean; /** The request being answered right now. */ id?: string; /** Those that are over. */ asked: Asked[] };

/** What went wrong, with what had come until then: thoughts are paid for too. */
export class AskError extends Error {
  constructor(
    message: string,
    readonly so: Answer,
    readonly details?: string,
    readonly resets?: number,
  ) {
    super(message);
  }
}

/**
 * Asks once and hands the answer over as it comes. Throws an Error whose message a person can read; a call that is
 * stopped resolves with what had arrived.
 */
export async function ask(req: CodeRequest, signal: AbortSignal, onGrow?: (now: Answer) => void): Promise<Answer> {
  const out: Answer = { text: "", thought: "", model: req.model, cut: false, tokens: 0, read: 0, asked: [] };
  const began = Date.now();
  /** How much of it belongs to requests that are over. */
  let counted = 0;
  const long = () => out.text.length + out.thought.length;
  let ended = false;
  try {
    const body = JSON.stringify(req);
    if (body.length > LIMIT.body) throw new Error("That is too much for one question. Start a new conversation or take out some files.");
    const res = await fetch("/api/admin/code", { method: "POST", headers: { "Content-Type": "application/json" }, body, signal });
    if (!res.ok || !res.body) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "The site didn’t answer. Try again.");
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (!ended) {
      // The server speaks at least every eight seconds.
      const dead = setTimeout(() => void reader.cancel().catch(() => {}), 45_000);
      const { value, done } = await reader.read().finally(() => clearTimeout(dead));
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line) continue;
        const e = JSON.parse(line) as CodeEvent;
        if (e.t === "meta") Object.assign(out, { model: e.model, read: e.read, cost: e.cost });
        else if (e.t === "text") out.text += e.v;
        else if (e.t === "reasoning") out.thought += e.v;
        else if (e.t === "tool") {
          const at = (out.steps ?? []).findIndex((s) => s.id === e.step.id);
          // It keeps its place: several run at once, and the quick one doesn't pass the others.
          out.steps = at < 0 ? [...(out.steps ?? []), { ...e.step, from: out.text.length }] : out.steps!.map((s, i) => (i === at ? { ...e.step, from: s.from } : s));
        }
        else if (e.t === "again") out.again = true;
        else if (e.t === "id") out.id = e.id;
        else if (e.t === "asked") {
          out.asked = [...out.asked, e.v];
          out.id = undefined;
          counted = long();
        }
        else if (e.t === "error") {
          out.tally = e.tally;
          throw new AskError(e.message, out, e.details, e.resets);
        } else if (e.t === "done") {
          ended = true;
          out.cut = e.cut;
          out.tokens = e.tokens;
          out.tally = e.tally;
        }
      }
      onGrow?.(out);
    }
    if (ended) void reader.cancel().catch(() => {});
    else if (!signal.aborted) throw new Error("The connection dropped before the answer was whole.");
  } catch (e) {
    if (signal.aborted) {
      // Stopped halfway: the last request was still running, so nobody has counted it.
      const last = out.asked.at(-1);
      if (out.read && (out.id || long() > counted || !last)) {
        const [read, wrote] = [last ? last.read + last.wrote : out.read, tokensIn(long() - counted)];
        out.asked = [...out.asked, { id: out.id, model: out.model, at: last ? last.at + last.ms : began, ms: Date.now() - (last ? last.at + last.ms : began), read, wrote, credits: creditsFor(out.cost, read, wrote), guess: true, end: "stopped" }];
      }
      if (out.asked.length) {
        out.tally = out.asked.map(({ read, wrote, credits, cached, stored, thought, guess }): Tally => ({ read, wrote, credits, cached, stored, thought, guess })).reduce(addTally);
        out.tokens = out.tally.read + out.tally.wrote;
      }
      return out;
    }
    // fetch itself fails with a TypeError that says nothing to a person.
    throw e instanceof TypeError ? new Error("Couldn’t reach the site. Check your connection.") : e;
  }
  return out;
}
