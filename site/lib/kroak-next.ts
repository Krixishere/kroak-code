import { sofar } from "./markdown";

/**
 * The questions Kroak suggests after an answer, written by the model on a last line of its own:
 *   <<next: How much does a site cost? | Show me the Discord bots>>
 * They fit the conversation and its language, which a fixed list can't. The line never shows in the reply.
 */
const LINE = /<<next:([^<>]{1,400})>>/gi;

/** The reply without its suggestions line, and the suggestions (at most three, short ones only). */
export function splitNext(text: string): { text: string; next: string[] } {
  let next: string[] = [];
  const rest = text.replace(LINE, (_, list: string) => {
    next = list
      .split("|")
      .map((q) => q.replace(/[*_`[\]]/g, "").trim())
      .filter((q) => q.length > 2 && q.length <= 70);
    return "";
  });
  return { text: rest.trimEnd(), next: [...new Set(next)].slice(0, 3) };
}

/**
 * The part of a reply that can be shown while it is still being written: no half-written suggestions line or change
 * proposal, and no Markdown marks waiting for their other half (they would blink as asterisks).
 */
export function showable(text: string, fence: string): { text: string; drafting: boolean } {
  let s = text.replace(LINE, "");
  const next = s.lastIndexOf("<<");
  if (next >= 0 && next > s.length - 420) s = s.slice(0, next);
  else if (s.endsWith("<")) s = s.slice(0, -1);
  // Finished proposals become cards once the reply is done; one being written is only announced.
  s = s.replace(new RegExp("```" + fence + "[^\\n]*\\n[\\s\\S]*?```", "g"), "");
  let drafting = false;
  const open = s.indexOf("```" + fence);
  if (open >= 0) {
    s = s.slice(0, open);
    drafting = true;
  } else {
    // The opening of a fence that may still turn out to be a proposal
    const at = s.lastIndexOf("\n") + 1;
    const line = s.slice(at);
    if (line.startsWith("`") && ("```" + fence).startsWith(line)) s = s.slice(0, at);
  }
  return { text: sofar(s), drafting };
}
