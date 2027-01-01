import { DEFAULT_MODEL, claudeEfforts, type ModelDetails } from "@/lib/ai-models";
import { withAbilities } from "@/lib/oneprovider";
import { accounts, STAND } from "./accounts";
import { sharedModels, SHARED_SERVICES } from "./shared-models";
import type { Credentials } from "@/lib/tomdacat";

// The site asks here which AI answers and with which key. In the app that is whatever is connected on this computer.

export const AI_MODEL = "claude-opus-5-5";
export type Provider = { kind: "tomdacat"; credentials: Credentials } | { kind: "claude"; apiKey: string } | { kind: "mock" } | { kind: "none" };

const plan = () => [...(accounts.get().now.chatgpt?.models ?? []), ...(accounts.get().now.claudePlan?.models ?? [])];

const firstShared = () => SHARED_SERVICES.flatMap((s) => sharedModels(s, accounts.get().now.shared?.[s.id]?.models ?? []))[0]?.id;

/** ChatGPT, a Claude account, tomdacat and the services in models/ go the same way: which of them it is, the name of the model says. */
export async function resolveProvider(): Promise<Provider> {
  return plan().length || accounts.get().now.tomdacat || firstShared() ? { kind: "tomdacat", credentials: { key: STAND.tomdacat } } : { kind: "none" };
}
export async function getAiSettings() {
  return { name: "Kroak", defaultModel: plan()[0]?.id ?? (accounts.get().now.tomdacat ? undefined : firstShared()) ?? DEFAULT_MODEL, models: [] as string[], modelDetails: {} as Record<string, ModelDetails> };
}
export async function codeKeys(_coder?: unknown) {
  const { claude, oneprovider } = accounts.get().now;
  return {
    claude: claude && { key: STAND.claude, at: claude.at, models: claude.models.map((m) => ({ ...m, efforts: claudeEfforts(m.id) })) },
    oneprovider: oneprovider && { key: STAND.oneprovider, at: oneprovider.at, models: oneprovider.models.map(withAbilities) },
  };
}
export type AiSecret = Awaited<ReturnType<typeof codeKeys>>;
export const getAiSecret = () => codeKeys();
/** What an answer took, for the site's own count. */
export type Usage = { input: number; output: number };
export const keyHint = (key: string) => (key === STAND.claude ? accounts.get().now.claude?.hint : accounts.get().now.oneprovider?.hint) ?? "";
