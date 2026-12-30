// tomdacat's own model list, read from its public endpoint (https://ai.tomdacat.com/api/models): every model it
// serves, with what it can do (vision, reasoning) and its price in credits. Kept in KV for 6 hours; the admin can
// refresh it. If tomdacat can't be reached, the last copy (or the few models in ai-models.ts) is used.
import { brandOf, labelFromId, makerOf, TOMDACAT_MODELS, type ModelInfo } from "./ai-models";
import { keepCopy, kv, kvGetHot } from "./kv";

const URL = "https://ai.tomdacat.com/api/models";
/** Another name whenever a copy holds something new, so an old one isn't taken for whole. */
const KEY = "ai-catalog-2";
const TTL = 6 * 3600e3;

type ApiModel = {
  id: string;
  capabilities?: string[];
  pricing?: { credits_per_million_input?: number; credits_per_million_output?: number; credits_per_million_cached_input?: number; credits_per_million_cache_write?: number; paid_only?: boolean };
};

export type Catalog = { models: ModelInfo[]; at: number; source: "tomdacat" | "built-in" };

function toInfo(m: ApiModel): ModelInfo {
  // Hand-written names and one-liners win where we have them.
  const known = TOMDACAT_MODELS.find((k) => k.id === m.id);
  const brand = known?.brand ?? brandOf(m.id);
  const caps = m.capabilities ?? [];
  const cin = m.pricing?.credits_per_million_input;
  const cout = m.pricing?.credits_per_million_output;
  const cached = m.pricing?.credits_per_million_cached_input;
  const write = m.pricing?.credits_per_million_cache_write;
  const cost = typeof cin === "number" && typeof cout === "number" ? { in: cin, out: cout, ...(typeof cached === "number" && { cached }), ...(typeof write === "number" && { write }) } : known?.cost;
  return {
    id: m.id,
    label: known?.label ?? labelFromId(m.id),
    maker: known?.maker ?? makerOf(brand),
    brand,
    blurb: known?.blurb,
    thinking: caps.includes("reasoning"),
    vision: caps.includes("vision"),
    cost,
    free: cost ? cost.in === 0 && cost.out === 0 : known?.free,
    paidOnly: Boolean(m.pricing?.paid_only),
  };
}

async function fetchCatalog(): Promise<ModelInfo[] | null> {
  try {
    const res = await fetch(URL, { signal: AbortSignal.timeout(4000), headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: ApiModel[] } | ApiModel[];
    const list = Array.isArray(body) ? body : body.data;
    if (!Array.isArray(list)) return null;
    const models = list.filter((m) => m && typeof m.id === "string" && /^[a-z0-9][a-z0-9._:/-]{0,79}$/i.test(m.id)).map(toInfo);
    return models.length ? models : null;
  } catch {
    return null;
  }
}

/** The model list, fresh from tomdacat at most every 6 hours (or now, with force). */
export async function getModelCatalog(force = false): Promise<Catalog> {
  const store = await kv();
  const cached = await kvGetHot<Catalog>(KEY, { freshMs: 10 * 6e4, copyForOwner: true }).catch(() => null);
  if (cached && !force && Date.now() - cached.at < TTL) return cached;
  const models = await fetchCatalog();
  if (models) {
    const fresh: Catalog = { models, at: Date.now(), source: "tomdacat" };
    const text = JSON.stringify(fresh);
    await Promise.all([store?.put(KEY, text).catch(() => {}), keepCopy(KEY, text)]);
    return fresh;
  }
  return cached ?? { models: TOMDACAT_MODELS, at: Date.now(), source: "built-in" };
}
