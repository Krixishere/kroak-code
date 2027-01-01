import { CLAUDE, EFFORTS, TOMDACAT_MODELS, brandOf, effortsOf, type Effort, type ModelInfo } from "@/lib/ai-models";
import { makeState } from "@/lib/code/store";
import { native, type ChatGptUser } from "./native";
import { oneProviderAccount, type OneProviderModel } from "@/lib/oneprovider";
import { askShared, SHARED_SERVICES, sharedStand } from "./shared-models";

// Who answers: the accounts of the person at this computer. What is written down here is no secret (how a key ends,
// which models it can use). The keys themselves are with the Rust side, and the words below stand for them.

export const STAND = { chatgpt: "vault:chatgpt", claude: "vault:claude", oneprovider: "sk-vault-oneprovider", tomdacat: "vault:tomdacat", cloudflare: "vault:cloudflare" };
export const CHATGPT = "chatgpt:";
/** The words a used-up plan is told with. The chat knows them, and offers the page where it can be changed. */
export const LIMIT_REACHED = "The usage of your ChatGPT plan is used up for now.";
export const isChatGpt = (id: string) => id.startsWith(CHATGPT);

type Kept = { hint: string; at: number };
export type Accounts = {
  chatgpt?: ChatGptUser & { models: ModelInfo[]; at: number };
  claude?: Kept & { models: ModelInfo[] };
  /** The account Claude Code is signed in with, once somebody said that the app may use it (claude-plan.ts). */
  claudePlan?: { email: string; plan: string; how: string; version: string; models: ModelInfo[]; /** Those the plan doesn’t cover. */ paid?: string[]; at: number };
  oneprovider?: Kept & { models: OneProviderModel[] };
  tomdacat?: Kept;
  cloudflare?: Kept & { id: string };
  /** The services in models/, by the name of their file, with the models the key can use. */
  shared?: Record<string, Kept & { models: string[] }>;
  /** The word about the plan was read. */
  told?: boolean;
};
const KEY = "kroak:accounts";
const read = (): Accounts => {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Accounts) ?? {};
  } catch {
    return {};
  }
};
export const accounts = makeState<{ now: Accounts }>({ now: read() });
export function setAccounts(change: Accounts) {
  const now = { ...accounts.get().now, ...change };
  localStorage.setItem(KEY, JSON.stringify(now));
  accounts.set({ now });
}

// ---------- ChatGPT ----------

type Listed = { context_window?: unknown; slug?: unknown; display_name?: unknown; visibility?: unknown; description?: unknown; input_modalities?: unknown; supported_reasoning_levels?: unknown };
const words = (v: unknown, key?: string) => (Array.isArray(v) ? v.map((x) => (key && x && typeof x === "object" ? (x as Record<string, unknown>)[key] : x)).filter((x): x is string => typeof x === "string") : []);

/** What the plan can use, as ChatGPT lists it. */
export async function chatGptModels(): Promise<ModelInfo[]> {
  const res = await fetch("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${STAND.chatgpt}` }, signal: AbortSignal.timeout(25_000) });
  if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? "ChatGPT didn’t allow the use of this plan." : "ChatGPT didn’t send its list of models. Try again.");
  const body = (await res.json().catch(() => null)) as { models?: Listed[] } | null;
  return (body?.models ?? []).flatMap((m) => {
    if (m?.visibility !== "list" || typeof m.slug !== "string" || !/^[\w.:/-]{1,80}$/.test(m.slug)) return [];
    const inputs = words(m.input_modalities);
    const levels = words(m.supported_reasoning_levels, "effort");
    const efforts: Effort[] = levels.length ? EFFORTS.filter((e) => levels.includes(e)) : (effortsOf(m.slug) ?? []);
    const name = typeof m.display_name === "string" && m.display_name ? m.display_name.slice(0, 80) : m.slug;
    return [{ id: CHATGPT + m.slug, label: name, maker: "OpenAI", brand: brandOf(m.slug) || "openai", vision: !inputs.length || inputs.includes("image"), thinking: efforts.length > 0, ...(efforts.length && { efforts }), ...(typeof m.context_window === "number" && m.context_window > 0 && { context: m.context_window }), ...(typeof m.description === "string" && m.description && { blurb: m.description.slice(0, 140) }) }];
  });
}
async function take(user: ChatGptUser) {
  // Signed in without the plan: the name stays, and nothing is asked in its name.
  setAccounts({ chatgpt: { ...user, models: user.plan ? await chatGptModels() : [], at: Date.now() } });
}
export async function signIn(another = false, consent = false) {
  await take(await native.signIn(another, consent));
}
export async function signOut(): Promise<boolean> {
  const sure = await native.signOut();
  setAccounts({ chatgpt: undefined });
  return sure;
}
/** At the start: is somebody still signed in, and is the list of models from today? */
export async function wakeChatGpt() {
  const user = await native.chatgpt().catch(() => undefined);
  if (user === undefined) return;
  const had = accounts.get().now.chatgpt;
  if (!user) return had && setAccounts({ chatgpt: undefined });
  if (!had || had.email !== user.email || had.plan !== user.plan || Date.now() - had.at > 6 * 3600e3) await take(user).catch(() => had || setAccounts({ chatgpt: { ...user, models: [], at: 0 } }));
}

// ---------- keys ----------

export type Service = "claude" | "oneprovider" | "tomdacat" | "cloudflare";
const HOST: Record<Service, string> = { claude: "https://api.anthropic.com", oneprovider: "https://api.oneprovider.dev", tomdacat: "https://ai.tomdacat.com", cloudflare: "https://api.cloudflare.com" };
const hint = (key: string) => (key.length > 12 ? `${key.slice(0, 4)}…${key.slice(-4)}` : "••••");

/** Looks what a key can do, by asking its server. It has to be kept already: the requests go out with its stand-in. */
async function ask(service: Service, id: string): Promise<Accounts> {
  const at = Date.now();
  if (service === "claude") {
    const { claudeModels, explainClaude } = await import("@/lib/claude");
    const models = await claudeModels(STAND.claude).catch((e) => {
      throw new Error(explainClaude(e));
    });
    if (!models.length) throw new Error("This key can’t use any model that fits.");
    return { claude: { hint: "", at, models: models.map((m) => ({ ...m, id: m.id.startsWith(CLAUDE) ? m.id : CLAUDE + m.id })) } };
  }
  if (service === "oneprovider") {
    const found = await oneProviderAccount(STAND.oneprovider);
    if (typeof found === "string") throw new Error(found);
    return { oneprovider: { hint: "", at, models: found.models } };
  }
  if (service === "tomdacat") {
    const { testKey } = await import("@/lib/tomdacat");
    // A free one, so that the look costs nothing.
    const r = await testKey({ key: STAND.tomdacat }, TOMDACAT_MODELS.find((m) => m.free)!.id);
    if (!r.ok) throw new Error(r.error);
    return { tomdacat: { hint: "", at } };
  }
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${id}/ai/models/search?per_page=1`, { headers: { Authorization: `Bearer ${STAND.cloudflare}` }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!res) throw new Error("Couldn’t reach Cloudflare. Try again.");
  if (!res.ok) throw new Error("Cloudflare doesn’t accept this account ID with this token. The token needs the Workers AI permission.");
  return { cloudflare: { hint: "", at, id } };
}
/** Before anything is kept or sent: can this be a key at all? */
async function wrong(service: Service, key: string, id: string): Promise<string | null> {
  if (/[^\x21-\x7e]/.test(key) || key.length < 12) return "That doesn’t look like a key. Copy all of it.";
  if (service === "claude") return (await import("@/lib/claude")).badKey(key);
  if (service === "oneprovider" && !/^sk-(?!ant-|proj-|or-)[!-~]{12,397}$/.test(key)) return "Enter a OneProvider API key starting with sk-.";
  if (service === "cloudflare" && !/^[0-9a-f]{32}$/i.test(id)) return "The account ID has 32 letters and digits. It stands on the Workers AI page.";
  return null;
}
export async function connect(service: Service, input: string, account = "") {
  const key = input.trim().replace(/^Bearer\s+/i, "");
  const id = account.trim();
  const no = await wrong(service, key, id);
  if (no) throw new Error(no);
  await native.keep(service, STAND[service], HOST[service], key);
  try {
    const found = await ask(service, id);
    setAccounts({ [service]: { ...found[service], hint: hint(key) } });
  } catch (e) {
    await native.drop(service).catch(() => {});
    throw e;
  }
}
export async function check(service: Service) {
  const had = accounts.get().now[service];
  if (!had) return;
  const found = await ask(service, "id" in had ? had.id : "");
  setAccounts({ [service]: { ...found[service], hint: had.hint } });
}
export async function disconnect(service: Service) {
  await native.drop(service);
  setAccounts({ [service]: undefined });
}

// ---------- the services in models/ ----------

const keepShared = (id: string, now?: Kept & { models: string[] }) => {
  const { [id]: _old, ...rest } = accounts.get().now.shared ?? {};
  setAccounts({ shared: now ? { ...rest, [id]: now } : rest });
};
const theService = (id: string) => SHARED_SERVICES.find((s) => s.id === id)!;
export async function connectShared(id: string, input: string) {
  const key = input.trim().replace(/^Bearer\s+/i, "");
  if (/[^\x21-\x7e]/.test(key) || key.length < 12) throw new Error("That doesn’t look like a key. Copy all of it.");
  const service = theService(id);
  await native.keep(`shared-${id}`, sharedStand(id), service.api, key);
  try {
    keepShared(id, { hint: hint(key), at: Date.now(), models: await askShared(service) });
  } catch (e) {
    await native.drop(`shared-${id}`).catch(() => {});
    throw e;
  }
}
export async function checkShared(id: string) {
  const had = accounts.get().now.shared?.[id];
  if (had) keepShared(id, { hint: had.hint, at: Date.now(), models: await askShared(theService(id)) });
}
export async function disconnectShared(id: string) {
  await native.drop(`shared-${id}`);
  keepShared(id);
}
