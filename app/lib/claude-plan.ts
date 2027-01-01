import { brandOf, EFFORTS, labelFromId, type ModelInfo } from "@/lib/ai-models";
import { accounts, setAccounts } from "./accounts";
import { native, type ClaudeFound } from "./native";

// A Claude account answers through Anthropic's own Claude Code on this computer (src-tauri/src/claude.rs). The app uses
// it only after somebody said so here, even when Claude Code was signed in long before.

export const CLAUDE_PLAN = "claude-account:";
export const isClaudePlan = (id: string) => id.startsWith(CLAUDE_PLAN);
/** The words a used-up plan is told with, see LIMIT_REACHED. */
export const CLAUDE_LIMIT = "The usage of your Claude plan is used up for now.";

async function models(): Promise<ModelInfo[]> {
  const list = await native.claudeModels();
  // “Default” is one of the others by another name: that one stands first instead.
  const first = list.find((m) => m.id === "default")?.model;
  const own = list.filter((m) => m.id !== "default");
  return (own.length ? own : list)
    .sort((a, b) => Number(b.model === first) - Number(a.model === first))
    .map((m) => {
      const efforts = EFFORTS.filter((e) => m.efforts.includes(e));
      // “Opus 5.6 · For complex work · $4/$20 per Mtok”: the price is that of the API, not of a plan.
      const about = m.about.split(" · ").slice(1).filter((x) => !x.includes("$"))[0];
      return { id: CLAUDE_PLAN + m.id, label: m.model ? labelFromId(m.model.replace(/\[.*$/, "")) : m.name, maker: "Anthropic", brand: brandOf(m.model || m.id) || "claude", vision: true, thinking: efforts.length > 0, ...(efforts.length && { efforts }), ...(about && { blurb: about.slice(0, 140) }) };
    });
}
async function take(found: ClaudeFound) {
  const { email, plan, how, version } = found;
  setAccounts({ claudePlan: { email, plan, how, version, models: await models(), at: Date.now() } });
}

/** What is on this computer: null without Claude Code. */
export const findClaude = () => native.claude();
/** Uses the account Claude Code is signed in with, or lets somebody sign in there first. */
export async function useClaude(found: ClaudeFound | null, console = false) {
  await take(found?.signed ? found : await native.claudeIn(console));
}
/** Only the app stops. Claude Code stays signed in: it may be at work elsewhere on this computer. */
export const leaveClaude = () => setAccounts({ claudePlan: undefined });

/** At the start: is somebody still signed in, and is the list of models from today? */
export async function wakeClaude() {
  const had = accounts.get().now.claudePlan;
  if (!had || Date.now() - had.at < 6 * 3600e3) return;
  const found = await native.claude().catch(() => undefined);
  if (found === undefined) return;
  if (!found?.signed) return leaveClaude();
  await take(found).catch(() => {});
}
