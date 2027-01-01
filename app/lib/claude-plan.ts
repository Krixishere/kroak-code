import { brandOf, EFFORTS, labelFromId, type ModelInfo } from "@/lib/ai-models";
import { accounts, setAccounts } from "./accounts";
import { native, type ClaudeFound, type ClaudeModel } from "./native";

// A Claude account answers through Anthropic's own Claude Code on this computer (src-tauri/src/claude.rs). The app uses
// it only after somebody said so here, even when Claude Code was signed in long before.

export const CLAUDE_PLAN = "claude-account:";
export const isClaudePlan = (id: string) => id.startsWith(CLAUDE_PLAN);
/** The words a used-up plan is told with, see LIMIT_REACHED. */
export const CLAUDE_LIMIT = "The usage of your Claude plan is used up for now.";

const PLANS: Record<string, string> = { free: "Claude Free", pro: "Claude Pro", max: "Claude Max", ultra: "Claude Ultra", team: "Claude Team", enterprise: "Claude Enterprise" };
export const planName = (plan: string) => PLANS[plan] ?? "Claude";
/** A Console account has no plan: it pays for what it asks, whatever the model. */
export const billedByTokens = (a: { how: string }) => /api|key|console/i.test(a.how);

const FABLE = `${CLAUDE_PLAN}fable`;
/** What the account can ask, and which of it the plan doesn't cover. */
async function models(found: ClaudeFound): Promise<{ models: ModelInfo[]; paid: string[] }> {
  const list = await native.claudeModels();
  const all = named(list);
  if (billedByTokens(found)) return { models: all, paid: [] };
  const small = found.plan === "pro" || found.plan === "free";
  // It may not list what the plan lacks. Here it stands all the same, to say so.
  if (small && !all.some((m) => m.id.startsWith(FABLE))) all.push({ id: FABLE, label: "Fable", maker: "Anthropic", brand: "claude", vision: true });
  const paid = new Set(list.filter((m) => /usage credits/i.test(m.about)).map((m) => CLAUDE_PLAN + m.id));
  return { models: all, paid: all.map((m) => m.id).filter((id) => paid.has(id) || (small && id.startsWith(FABLE))) };
}
/** How much a model of the account reads at once. Claude Code says it only with an answer. */
export function learnRoom(id: string, room: number) {
  const plan = accounts.get().now.claudePlan;
  if (!plan?.models.some((m) => m.id === id && m.context !== room)) return;
  setAccounts({ claudePlan: { ...plan, models: plan.models.map((m) => (m.id === id ? { ...m, context: room } : m)) } });
}
function named(list: ClaudeModel[]): ModelInfo[] {
  // “Default” is one of the others by another name: that one stands first instead.
  const first = list.find((m) => m.id === "default")?.model;
  const own = list.filter((m) => m.id !== "default");
  return (own.length ? own : list)
    .sort((a, b) => Number(b.model === first) - Number(a.model === first))
    .map((m) => {
      const efforts = EFFORTS.filter((e) => m.efforts.includes(e));
      // “Opus 5.6 · For complex work · $4/$20 per Mtok”: the price is that of the API, not of a plan.
      const about = m.about.split(" · ").slice(1).filter((x) => !x.includes("$") && !/usage credits/i.test(x))[0];
      return { id: CLAUDE_PLAN + m.id, label: m.model ? labelFromId(m.model.replace(/\[.*$/, "")) : m.name, maker: "Anthropic", brand: brandOf(m.model || m.id) || "claude", vision: true, thinking: efforts.length > 0, ...(efforts.length && { efforts }), ...(about && { blurb: about.slice(0, 140) }) };
    });
}
async function take(found: ClaudeFound) {
  const { email, plan, how, version } = found;
  const now = await models(found);
  const had = accounts.get().now.claudePlan?.models ?? [];
  setAccounts({ claudePlan: { email, plan, how, version, paid: now.paid, models: now.models.map((m) => ({ ...m, context: had.find((x) => x.id === m.id)?.context })), at: Date.now() } });
}

/** What is on this computer: null without Claude Code. */
export const findClaude = () => native.claude();
/** Uses the account Claude Code is signed in with, or lets somebody sign in there first. */
export async function useClaude(found: ClaudeFound | null, console = false) {
  await take(found?.signed ? found : await native.claudeIn(console));
}
/** Looks once more at what is signed in there, as after a change of plan. */
export async function lookAgain() {
  const found = await findClaude();
  if (found?.signed) await take(found);
}
/** Only the app stops. Claude Code stays signed in: it may be at work elsewhere on this computer. */
export const leaveClaude = () => setAccounts({ claudePlan: undefined });

/** At the start: is somebody still signed in, and is the list of models from today? */
export async function wakeClaude() {
  const had = accounts.get().now.claudePlan;
  if (!had || (had.paid && Date.now() - had.at < 6 * 3600e3)) return;
  const found = await native.claude().catch(() => undefined);
  if (found === undefined) return;
  if (!found?.signed) return leaveClaude();
  await take(found).catch(() => {});
}
