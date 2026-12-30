// What an answer takes: tokens read and written, and tomdacat credits. By the API's own count wherever it sends one;
// guessed from the number of characters while an answer is being written, or when no count came. Safe on both sides.
import type { TokenUsage } from "./tomdacat";

/** Credits for a million tokens. Zero for free models. What was read before is cheaper, and keeping it for later costs extra: where the list has no price for that, it is that of any other token read. */
export type Cost = { in: number; out: number; cached?: number; write?: number };
export type Tally = {
  read: number;
  wrote: number;
  /** Nothing here when the price isn't known. */
  credits?: number;
  /** Of what it read: known from the last question, and kept for the next one. */
  cached?: number;
  stored?: number;
  /** Of what it wrote: its thinking, also when nobody gets to see that. */
  thought?: number;
  /** No count came from the API, so this is an estimate. */
  guess?: boolean;
};

/** Plain English makes four characters or more to a token, code and other languages three or fewer. */
export const tokensIn = (characters: number) => Math.ceil(characters / 3.3);
export const costOf = (m: { free?: boolean; cost?: Cost }): Cost | undefined => (m.free ? { in: 0, out: 0 } : m.cost);
export const creditsFor = (cost: Cost | undefined, read: number, wrote: number, cached = 0, stored = 0) =>
  cost && (Math.max(0, read - cached - stored) * cost.in + cached * (cost.cached ?? cost.in) + stored * (cost.write ?? cost.in) + wrote * cost.out) / 1e6;

/** One request, by the API's count if there is one. */
export function tallyOf(cost: Cost | undefined, used: TokenUsage | undefined, guess: { read: number; wrote: number }): Tally {
  const read = used?.prompt_tokens ?? guess.read;
  const wrote = used?.completion_tokens ?? guess.wrote;
  const { cached_tokens: cached, cache_write_tokens: stored } = used?.prompt_tokens_details ?? {};
  return {
    read,
    wrote,
    credits: used?.credits ?? creditsFor(cost, read, wrote, cached ?? 0, stored ?? 0),
    ...(cached && { cached }),
    ...(stored && { stored }),
    ...(used?.completion_tokens_details?.reasoning_tokens && { thought: used.completion_tokens_details.reasoning_tokens }),
    ...((used?.prompt_tokens === undefined || used.completion_tokens === undefined) && used?.credits === undefined && { guess: true }),
  };
}

const both = (a?: number, b?: number) => (a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0));
export const addTally = (a: Tally, b: Tally): Tally => ({
  read: a.read + b.read,
  wrote: a.wrote + b.wrote,
  credits: both(a.credits, b.credits),
  cached: both(a.cached, b.cached),
  stored: both(a.stored, b.stored),
  thought: both(a.thought, b.thought),
  guess: a.guess || b.guess || undefined,
});

export const sayTokens = (n: number) => `${n < 10_000 ? n.toLocaleString("en") : `${(n / 1000).toFixed(n < 100_000 ? 1 : 0)}k`} token${n === 1 ? "" : "s"}`;
export const sayCredits = (n: number) => (n === 0 ? "free" : n < 0.01 ? "under 0.01 credits" : `${n < 100 ? n.toFixed(2) : Math.round(n).toLocaleString("en")} credits`);

/** "312 tokens", "0.14 credits", "about 0.14 credits": only what is known. */
export const sayTally = (t: { wrote?: number; credits?: number; guess?: boolean }) => [t.wrote ? sayTokens(t.wrote) : "", t.credits === undefined ? "" : `${t.guess && t.credits >= 0.01 ? "about " : ""}${sayCredits(t.credits)}`].filter(Boolean);
