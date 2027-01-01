import { makeState } from "@/lib/code/store";
import { atTime } from "@/lib/code/later";
import { tr } from "@/lib/code/i18n";
import { accounts } from "./accounts";
import { billedByTokens, CLAUDE_PLAN, isClaudePlan, planName } from "./claude-plan";
import { native, type ClaudeShare } from "./native";

// What is left of a Claude plan, and what the plan doesn't have at all. Claude Code would take Fable from paid credits
// there without asking, so the app asks nothing of it that the plan doesn't cover.

export const limits = makeState<{ all: ClaudeShare[]; at: number }>({ all: [], at: 0 });
let busy = false;
/** Asks Claude Code, at most once a minute unless something happened. */
export async function lookAtLimits(now = false) {
  const account = accounts.get().now.claudePlan;
  if (!account || billedByTokens(account)) return limits.set({ all: [] });
  if (busy || (!now && Date.now() - limits.get().at < 60e3)) return;
  busy = true;
  // Without an answer the last numbers stay. An older Claude Code doesn't know the question.
  const all = await native.claudeUsage().catch(() => null);
  busy = false;
  limits.set(all ? { all, at: Date.now() } : { at: Date.now() });
}

/** A limit as it is now: one whose time is over starts at nothing. */
export type Share = { of: string; used: number; resets?: number };
export const sharesNow = (all: ClaudeShare[], now = Date.now()): Share[] =>
  all.map(({ of, used, resets }) => {
    const at = Date.parse(resets);
    return at <= now ? { of, used: 0 } : { of, used, resets: at || undefined };
  });

export type Stop = { /** The plan doesn't have this model, or what it has of it is used up. */ why: "plan" | "used"; plan: string; model: string; /** A bigger plan has it. */ more: boolean; resets?: number };
/** Why a model of the account can't be asked, if it can't. */
export function stopped(id: string): Stop | null {
  const account = accounts.get().now.claudePlan;
  const m = isClaudePlan(id) && account?.models.find((x) => x.id === id);
  if (!account || !m) return null;
  const about = { plan: planName(account.plan), model: m.label, more: !/^(?:max|ultra|enterprise)$/.test(account.plan) };
  if (account.paid?.includes(id)) return { why: "plan", ...about };
  const name = id.slice(CLAUDE_PLAN.length).replace(/\[.*$/, "");
  const own = sharesNow(limits.get().all).find((s) => s.of.toLowerCase() === name && s.used >= 100);
  return own ? { why: "used", ...about, resets: own.resets } : null;
}
/** The same for a part of the page that stays. */
export function useStopped(id: string) {
  accounts.use();
  limits.use();
  return stopped(id);
}
export const stopLine = (s: Stop) => (s.why === "plan" ? tr("Your {0} plan doesn’t cover {1}.", s.plan, s.model) : tr("What your {0} plan has for {1} this week is used up.", s.plan, s.model));
export const stopHelp = (s: Stop) =>
  [s.resets && tr("It goes on at {0}.", atTime(s.resets)), s.more && s.why === "plan" ? tr("Use it with a Claude API key or from another provider, or get Max or Ultra.") : tr("Use it with a Claude API key or from another provider.")].filter(Boolean).join(" ");
