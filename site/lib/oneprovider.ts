import { ONEPROVIDER, EFFORTS, brandOf, effortsOf, isModelId, labelFromId, type ModelInfo } from "./ai-models";

export const ONEPROVIDER_URL = "https://api.oneprovider.dev/v1";
export const ONEPROVIDER_ANTHROPIC_URL = "https://api.oneprovider.dev";
export type OneProviderModel = ModelInfo & { tools: boolean; maxOutput?: number };
/** What the list says a model can, and where it says nothing, what is known of its family. */
export function withAbilities(m: OneProviderModel): OneProviderModel {
  const efforts = m.efforts?.length ? m.efforts : effortsOf(m.id);
  return { ...m, efforts, thinking: m.thinking || Boolean(efforts) };
}
const tokens = (v: unknown) => (Number.isSafeInteger(v) && (v as number) > 0 ? (v as number) : undefined);
const dollars = (v: unknown) => (typeof v === "string" || typeof v === "number") && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : undefined;
export type OneProviderAccount = { key: string; models: OneProviderModel[]; at: number };

export function oneProviderError(status: number, type = "") {
  const kind = type.toLowerCase();
  if (kind === "insufficient_balance" || kind === "insufficient_quota") return "Check your OneProvider balance and rate limits.";
  if (kind === "authentication_error" || kind === "permission_error") return "OneProvider rejected the API key.";
  if (kind === "rate_limit_error") return "Check your OneProvider balance and rate limits.";
  if (kind === "stream_interrupted") return "OneProvider interrupted its response. Try again.";
  if (status === 401 || status === 403) return "OneProvider rejected the API key.";
  if (status === 402 || status === 429) return "Check your OneProvider balance and rate limits.";
  if (status === 400 || status === 404 || status === 422) return "OneProvider rejected the request. Try another model.";
  if (status === 0) return "Couldn’t reach OneProvider. Try again.";
  if (status >= 500) return "OneProvider returned a server error. Try again later.";
  return "OneProvider returned an unexpected response. Try again.";
}

async function request(path: "models" | "dashboard/balance", headers: Record<string, string>) {
  // Use only the provider origin and never forward credentials through a redirect.
  return fetch(`${ONEPROVIDER_URL}/${path}`, {
    headers: { Accept: "application/json", ...headers },
    redirect: "manual",
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
}

async function catalog(res: Response | null) {
  if (!res?.ok) return null;
  const body = await res.json().catch(() => null) as { data?: unknown } | null;
  return Array.isArray(body?.data) ? body.data : null;
}

export async function oneProviderAccount(input: string): Promise<OneProviderAccount | string> {
  const key = input.trim().replace(/^Bearer\s+/i, "").trim();
  if (/^sk-or-/i.test(key)) return "This is an OpenRouter key. Use a OneProvider key here.";
  if (!/^sk-(?!ant-|proj-|or-)[!-~]{12,397}$/.test(key)) return "Enter a OneProvider API key starting with sk-.";
  const res = await request("models", { Authorization: `Bearer ${key}` });
  if (res && [401, 402, 403, 429].includes(res.status)) return oneProviderError(res.status);
  let data = await catalog(res);
  if (!data) {
    // The catalog is public. Require a separate successful key check before using its public version.
    const check = await request("dashboard/balance", { "x-api-key": key });
    if (!check?.ok) return oneProviderError(check?.status ?? 0);
    const body = await check.json().catch(() => null);
    if (!body || typeof body !== "object" || !("balance_usd" in body) || "error" in body) return oneProviderError(0);
    data = await catalog(await request("models", {}));
    if (!data) return "OneProvider verified the key but its model list is unavailable.";
  }
  const models = new Map<string, OneProviderModel>();
  for (const m of data) {
    if (typeof m?.id !== "string" || !isModelId(m.id)) continue;
    const outputs = m.architecture?.output_modalities;
    if (Array.isArray(outputs) ? !outputs.includes("text") : m.context_length === 0 || m.media_pricing) continue;
    const name = typeof m.name === "string" && m.name.trim() ? m.name.trim().slice(0, 100) : labelFromId(m.id);
    const caps = m.capabilities;
    const can = (what: string) => (Array.isArray(caps) ? caps.includes(what) : caps?.[what]);
    const inputs = m.architecture?.input_modalities;
    const levels: unknown = m.reasoning_efforts ?? caps?.reasoning_efforts;
    const efforts = Array.isArray(levels) ? EFFORTS.filter((e) => levels.includes(e)) : [];
    const [cheap, dear] = [dollars(m.pricing_per_1m_tokens?.input), dollars(m.pricing_per_1m_tokens?.output)];
    models.set(m.id, withAbilities({
      id: ONEPROVIDER + m.id,
      label: `${name} · OneProvider`,
      maker: typeof m.vendor === "string" ? m.vendor.slice(0, 60) : "OneProvider",
      brand: brandOf(m.id),
      // Every Claude sees, also one the list says nothing about.
      vision: can("vision") === true || (Array.isArray(inputs) && inputs.includes("image")) || (can("vision") === undefined && brandOf(m.id) === "claude"),
      thinking: can("reasoning") === true || efforts.length > 0,
      ...(efforts.length && { efforts }),
      ...(cheap !== undefined && dear !== undefined && { usd: { in: cheap, out: dear } }),
      ...(tokens(m.context_length) && { context: tokens(m.context_length) }),
      ...(tokens(m.max_output_tokens) && { output: tokens(m.max_output_tokens) }),
      tools: can("tools") !== false,
      maxOutput: tokens(m.max_output_tokens),
    }));
  }
  if (!models.size) return "No chat models are available for this OneProvider key.";
  return { key, models: [...models.values()], at: Date.now() };
}
