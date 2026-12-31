// The owner's own Claude: an API key from the Claude Console, used in Kroak Code beside tomdacat's models.
// Anthropic lets a site use API keys only: signing in with a claude.ai plan, or using its limits here, is against its
// terms (https://code.claude.com/docs/en/legal-and-compliance). Max, Ultra and Team plans come with API credits that
// pay for such a key.
import Anthropic from "@anthropic-ai/sdk";
import { CLAUDE, type ModelInfo } from "./ai-models";

export type ClaudeAccount = { key: string; models: ModelInfo[]; at: number };

const LINES = ["fable", "opus", "sonnet", "haiku"] as const;
const client = (apiKey: string) => new Anthropic({ apiKey, timeout: 20_000, maxRetries: 1 });

/** Why this can't be a key for the site, before anything is sent. */
export function badKey(key: string): string | null {
  if (/^sk-ant-(oat|ort|sid)/.test(key)) return "This is the sign-in of a Claude plan. Anthropic doesn’t allow those on a website, so use an API key from the Claude Console.";
  if (/^sk-ant-admin/.test(key)) return "This is an Admin key: it can change your whole organization. Make an ordinary API key instead.";
  if (!/^sk-ant-[\w-]{20,300}$/.test(key)) return "A Claude API key starts with sk-ant-api. Copy all of it.";
  return null;
}

/** The newest model of each line the key may use. It costs nothing to ask. */
export async function claudeModels(key: string): Promise<ModelInfo[]> {
  const newest = new Map<string, Anthropic.ModelInfo>();
  for await (const m of client(key).models.list({ limit: 100 })) {
    // The code asks for a level of effort and adaptive thinking, which older models refuse.
    if (!m.line || m.lifecycle !== "active" || !m.capabilities?.effort.supported || !m.capabilities.thinking.types.adaptive.supported) continue;
    const had = newest.get(m.line);
    if (!had || m.created_at > had.created_at) newest.set(m.line, m);
  }
  return LINES.flatMap((line) => {
    const m = newest.get(line);
    return m ? [{ id: CLAUDE + m.id, label: m.display_name, maker: "Anthropic", brand: "claude", thinking: true, vision: m.capabilities!.image_input.supported, ...(m.max_input_tokens && { context: m.max_input_tokens }), ...(m.max_tokens && { output: m.max_tokens }) }] : [];
  });
}

/** One short question, to see that the key has credits too. */
export async function tryClaude(key: string, model: string): Promise<void> {
  await client(key).messages.create({ model: model.slice(CLAUDE.length), max_tokens: 200, output_config: { effort: "low" }, messages: [{ role: "user", content: "Say hi." }] });
}

/** What went wrong, for the owner. */
export function explainClaude(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "Claude doesn’t accept this API key. Make a new one in the Claude Console.";
  if (e instanceof Anthropic.APIError && /credit balance/i.test(e.message)) return "This Claude organization has no API credits. Buy some, or claim the ones in your plan, in the Claude Console under Billing.";
  if (e instanceof Anthropic.PermissionDeniedError) return "This key may not use that model. Check its workspace in the Claude Console.";
  if (e instanceof Anthropic.NotFoundError) return "Claude no longer has this model. Check the key in Settings to read the list again.";
  if (e instanceof Anthropic.RateLimitError) return "Your Claude limit for now is used up. Wait a minute, or check the spend limit in the Claude Console.";
  if (e instanceof Anthropic.APIConnectionError) return "Couldn’t reach Claude. Try again.";
  if (e instanceof Anthropic.APIError) return e.status === 529 ? "Claude is overloaded right now. Try again in a moment." : `Claude couldn’t answer (${e.status ?? "no connection"}). Try again.`;
  return "Couldn’t reach Claude. Try again.";
}
