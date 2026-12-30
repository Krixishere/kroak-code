import { sayCredits, sayTokens, type Tally } from "./tally";
import type { TokenUsage } from "./tomdacat";

/*
 * An answer that was paid for and never came. Nobody but tomdacat can give the credits back, so the admin is told whom
 * to ask, and gets what their support needs to find the call.
 */
export type Empty = { model: string; id: string; finish: string; tally: Tally; /** tomdacat's own count, when it sent one. */ used?: TokenUsage; /** It thought, and then said nothing. */ thought: boolean };

const cost = (list: Empty[]) => {
  const tokens = list.reduce((n, e) => n + e.tally.read + e.tally.wrote, 0);
  const credits = list.reduce((n, e) => n + (e.tally.credits ?? 0), 0);
  return `${sayTokens(tokens)}${credits ? ` (${list.every((e) => e.used) ? "" : "about "}${sayCredits(credits)})` : ""}`;
};

const details = (e: Empty) =>
  [
    `Model: ${e.model}`,
    `Time: ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
    `Tokens: ${e.tally.read} in, ${e.tally.wrote} out${e.used ? "" : " (estimated, the API sent no count)"}`,
    e.used?.completion_tokens_details?.reasoning_tokens ? `Of those, thinking: ${e.used.completion_tokens_details.reasoning_tokens}` : "",
    e.tally.credits === undefined ? "" : `Credits: about ${e.tally.credits.toFixed(4)}`,
    e.id ? `Answer id: ${e.id}` : "",
    `Ended with: ${e.finish || "nothing"}`,
  ]
    .filter(Boolean)
    .join("\n");

/** One or several, when other models were tried after the first. */
export function emptyAnswer(...list: Empty[]): { message: string; details: string } {
  const last = list[list.length - 1];
  const what =
    list.length > 1
      ? `${list.length} models in a row sent back an empty answer.`
      : last.finish === "length"
        ? "The model used up all its room for thinking, twice, and wrote no answer."
        : last.thought
          ? "The model thought about it, but sent no answer."
          : "The model sent back an empty answer.";
  // Nothing to give back for free models.
  const free = list.every((e) => e.tally.credits === 0);
  return {
    message: [
      what,
      free ? "" : list.some((e) => e.used) ? `${list.length > 1 ? "They" : "It"} still used ${cost(list)}.` : "It may still have used credits.",
      last.finish === "length" ? "Turn thinking down, ask for less at once, or pick another model." : "Answer again, or pick another model.",
      free ? "" : "If you want a refund, contact TomDaCat AI support on their Discord.",
    ]
      .filter(Boolean)
      .join(" "),
    details: ["Empty answer from the TomDaCat AI API, asking for a refund", ...list.map(details)].join("\n\n"),
  };
}
/** The same in a line, for the logs. */
export const emptyLine = (e: Empty) => `Empty answer, ${cost([e])}${e.id ? `, id ${e.id}` : ""}.`;
