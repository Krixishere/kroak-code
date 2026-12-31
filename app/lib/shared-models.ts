import { locale, tr } from "@/lib/code/i18n";
import { brandOf, type ModelInfo } from "@/lib/ai-models";

// The services in models/: files that anybody can add with a pull request. All of them speak the same API, so one way of
// asking does for all. What is wrong with a file is found by scripts/models.mjs before it gets this far.

type Listed = { id: string; name: string; maker: string; about?: string; sees?: boolean; thinks?: boolean; usd?: { in: number; out: number } };
export type SharedService = { id: string; name: string; about: string; keys: string; api: string; check?: string; models: Listed[] };

const files = import.meta.glob<Omit<SharedService, "id">>("/models/*.json", { eager: true, import: "default" });
export const SHARED_SERVICES: SharedService[] = Object.entries(files)
  .map(([path, s]) => ({ ...s, id: path.slice("/models/".length, -".json".length) }))
  .sort((a, b) => a.name.localeCompare(b.name));

const SHARED = "shared:";
export const isShared = (model: string) => model.startsWith(SHARED);
/** The word that stands for its key. The end keeps one name from standing in another. */
export const sharedStand = (id: string) => `vault:shared-${id};`;
export const hostOf = (s: SharedService) => new URL(s.api).host;

/** Which service a model is from, and what it is called there. */
export function sharedParts(model: string) {
  const at = model.indexOf("/");
  const service = SHARED_SERVICES.find((s) => s.id === model.slice(SHARED.length, at));
  return service && { service, name: model.slice(at + 1) };
}

export const sharedModels = (s: SharedService, ids: string[]): ModelInfo[] =>
  s.models
    .filter((m) => ids.includes(m.id))
    .map((m) => ({ id: `${SHARED}${s.id}/${m.id}`, label: `${m.name} · ${s.name}`, maker: m.maker, brand: brandOf(m.id), vision: m.sees === true, thinking: m.thinks === true, ...(m.about && { blurb: m.about }), ...(m.usd && { usd: m.usd }) }));

/** Tries a key, and says which models of the file it can use. */
export async function askShared(s: SharedService): Promise<string[]> {
  const get = async (path: string) => {
    const res = await fetch(s.api + path, { headers: { Authorization: `Bearer ${sharedStand(s.id)}`, Accept: "application/json" }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (!res) throw new Error(tr("Couldn’t reach {0}. Try again.", s.name));
    if (res.status === 401 || res.status === 403) throw new Error(tr("{0} doesn’t accept this key.", s.name));
    return res;
  };
  if (s.check && !(await get(s.check)).ok) throw new Error(tr("{0} couldn’t check the key. Try again later.", s.name));
  const res = await get("/models");
  // Without a list there is only the file to go by, and the key wasn't looked at yet.
  if (!res.ok && !(s.check && res.status === 404)) throw new Error(tr("{0} couldn’t check the key. Try again later.", s.name));
  const body = res.ok ? ((await res.json().catch(() => null)) as { data?: { id?: unknown }[] } | null) : null;
  const there = Array.isArray(body?.data) ? new Set(body.data.map((m) => m?.id)) : null;
  const ids = s.models.map((m) => m.id).filter((id) => !there || there.has(id));
  if (!ids.length) throw new Error(tr("{0} has none of the models this app knows.", s.name));
  return ids;
}

export function sharedPrice(m: ModelInfo): { note: string; title: string } {
  const by = tr("Billed by {0}", sharedParts(m.id)?.service.name ?? "");
  if (!m.usd) return { note: by, title: by };
  const dollars = (n: number) => n.toLocaleString(locale(), { style: "currency", currency: "USD", minimumFractionDigits: 0 });
  const [read, wrote] = [dollars(m.usd.in), dollars(m.usd.out)];
  return { note: tr("{0} in, {1} out", read, wrote), title: `${by}. ${tr("{0} for a million tokens it reads, {1} for a million it writes.", read, wrote)}` };
}
