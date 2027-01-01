import { isChatGpt } from "@/lib/accounts";
import { isClaudePlan } from "@/lib/claude-plan";
import { isClaude, isOneProvider } from "@/lib/ai-models";
import { isShared, sharedParts } from "@/lib/shared-models";
import { tr } from "./i18n";

/** Who a question to this model goes to, and who is paid for it. */
export type Provider = { id: string; name: string; brand?: string };
export function providerOf(model: string): Provider {
  if (isChatGpt(model)) return { id: "chatgpt", name: tr("ChatGPT plan"), brand: "openai" };
  if (isClaudePlan(model)) return { id: "claude-account", name: tr("Claude account"), brand: "claude" };
  if (isClaude(model)) return { id: "claude", name: "Claude API", brand: "claude" };
  if (isOneProvider(model)) return { id: "oneprovider", name: "OneProvider" };
  const shared = isShared(model) ? sharedParts(model)?.service : undefined;
  return shared ? { id: `shared:${shared.id}`, name: shared.name } : { id: "tomdacat", name: "TomDaCat AI" };
}
