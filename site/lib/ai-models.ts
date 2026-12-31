// Models served by tomdacat (https://ai.tomdacat.com/docs). Safe to import on the client: no secrets here.

import type { Cost } from "./tally";

/** How hard a model may think. Not every model takes every level. */
export type Effort = "low" | "medium" | "high" | "xhigh" | "max";
export const EFFORTS: Effort[] = ["low", "medium", "high", "xhigh", "max"];
const USUAL: Effort[] = ["low", "medium", "high"];

export type ModelInfo = {
  id: string;
  label: string;
  maker: string;
  /** Logo key in brand-logos (openai, claude, gemini, nvidia, zhipu…). */
  brand: string;
  /** Costs no tomdacat credits. */
  free?: boolean;
  /** Can think before answering (tomdacat's "reasoning" badge; switched with reasoning_effort). */
  thinking?: boolean;
  /** The levels it takes. Left out: the usual three. */
  efforts?: Effort[];
  /** Can read images (tomdacat's "vision" badge). */
  vision?: boolean;
  /** tomdacat credits per million tokens, in and out. */
  cost?: Cost;
  /** Dollars per million tokens, for a provider that bills in them. */
  usd?: { in: number; out: number };
  /** Tokens it reads at once, and the most it writes in one answer, where its service says so (else lib/model-limits). */
  context?: number;
  output?: number;
  /** One line on what it is good at. */
  blurb?: string;
  /** tomdacat only serves it on paid plans. */
  paidOnly?: boolean;
};

export const TOMDACAT_MODELS: ModelInfo[] = [
  // Prices and abilities as listed on https://ai.tomdacat.com/docs (credits per 1M tokens, in / out).
  { id: "gpt-5-mini", label: "GPT-5 mini", maker: "OpenAI", brand: "openai", vision: true, cost: { in: 15, out: 65 }, blurb: "A strong all-round choice for assistants." },
  { id: "gpt-5-nano", label: "GPT-5 nano", maker: "OpenAI", brand: "openai", vision: true, cost: { in: 10, out: 50 }, blurb: "Small and quick, for snappy replies." },
  { id: "gpt-6-luna", label: "GPT-6 Luna", maker: "OpenAI", brand: "openai", thinking: true, vision: true, cost: { in: 10, out: 50 }, blurb: "Efficient reasoning for focused questions." },
  { id: "gpt-oss-20b", label: "gpt-oss 20B", maker: "OpenAI, open weights", brand: "openai", cost: { in: 5, out: 5 }, blurb: "OpenAI's open 20B model: light and quick." },
  { id: "gemini-2-5-flash-lite", label: "Gemini 2.5 Flash-Lite", maker: "Google", brand: "gemini", vision: true, cost: { in: 10, out: 25 }, blurb: "Very fast, for short answers." },
  // Despite the "-free" in its id, tomdacat bills this one in credits.
  { id: "claude-haiku-4-5-free", label: "Claude Haiku 4.5", maker: "Anthropic", brand: "claude", vision: true, cost: { in: 500, out: 500 }, blurb: "Anthropic's fast model; careful writing." },
  { id: "glm-5-3-flash-free", label: "GLM 5.3 Flash", maker: "Zhipu", brand: "zhipu", free: true, thinking: true, vision: true, cost: { in: 0, out: 0 }, blurb: "Fast reasoning model." },
  { id: "nemotron-3-5-bolt-e4b", label: "Nemotron 3.5 Bolt", maker: "NVIDIA", brand: "nvidia", free: true, thinking: true, cost: { in: 0, out: 0 }, blurb: "Compact reasoning model." },
];

export const DEFAULT_MODEL = "gpt-5-mini";
export const DEFAULT_MODELS = ["gpt-5-mini", "gemini-2-5-flash-lite", "claude-haiku-4-5-free"];
export const MAX_MODELS = 8;

/** Models with this in front answer through the owner's own Claude API key, in Kroak Code only (lib/claude.ts). */
export const CLAUDE = "anthropic:";
export const isClaude = (id: string) => id.startsWith(CLAUDE);
export const ONEPROVIDER = "oneprovider:";
export const isOneProvider = (id: string) => id.startsWith(ONEPROVIDER);
/** Answered by somebody who passes models of others on: such a service may keep to itself what a model thinks. */
export const isPassedOn = (id: string) => /^(?:oneprovider|shared):/.test(id);
const modelName = (id: string) => id.toLowerCase().split("/").at(-1) ?? id.toLowerCase();
export const isOneProviderClaude = (id: string) => isOneProvider(id) && /^claude-/i.test(modelName(id.slice(ONEPROVIDER.length)));
export const isOneProviderClaudeThinking = (id: string) => isOneProviderClaude(id) && /^claude-(?:haiku|sonnet|opus|fable)-5(?:-|$)/i.test(modelName(id.slice(ONEPROVIDER.length)));

/** Haiku 4.5 knows no levels: it is given a number of tokens to think in. */
export const thinksByBudget = (id: string) => /^claude-haiku-4/i.test(modelName(id.replace(/^\w+:/, "")));
/** The levels of a Claude model, by its name. */
export function claudeEfforts(id: string): Effort[] {
  const m = modelName(id.replace(/^\w+:/, ""));
  if (/^claude-(?:opus|sonnet)-4-6/.test(m)) return ["low", "medium", "high", "max"];
  return /^claude-(?:haiku|sonnet|opus|fable)-5(?:-|$)|^claude-opus-4-[78]/.test(m) ? EFFORTS : USUAL;
}
/**
 * The levels of a model by its family, for a list that doesn't say. Undefined: nothing known, so no choice is offered.
 * OneProvider marks only a few of its models as thinking ones, though most of them do.
 */
export function effortsOf(id: string): Effort[] | undefined {
  const m = modelName(id.replace(/^\w+:/, ""));
  if (/^claude-(?:haiku-(?:4-5|5)|(?:sonnet|opus)-(?:4-6|5)|opus-4-[78]|fable-5)/.test(m)) return claudeEfforts(id);
  if (/^gpt-(?:5\.[2-9]|[6-9])/.test(m)) return EFFORTS;
  if (/^grok-4\.[6-9]/.test(m)) return ["low", "medium", "high", "xhigh"];
  if (/^(?:gpt-5|gemini-(?:[3-9]|helium)|deepseek-v[4-9]|glm-(?:4\.[5-9]|[5-9])|kimi-k[3-9]|mimo-v[2-9]|minimax-m[2-9]|qwen3)/.test(m)) return USUAL;
}
/** The level asked for, or the nearest one below it that the model has. */
export function fitEffort(want: Effort, m?: Pick<ModelInfo, "efforts">): Effort {
  const has = m?.efforts?.length ? m.efforts : USUAL;
  return EFFORTS.slice(0, EFFORTS.indexOf(want) + 1).findLast((e) => has.includes(e)) ?? has[0];
}

/** A model id as tomdacat writes them: letters, digits, dots, dashes, slashes. */
export const isModelId = (id: string) => /^[a-z0-9][a-z0-9._:/-]{0,79}$/i.test(id);

/** A logo for any model id, also ones typed in by hand. */
export function brandOf(id: string): string {
  const m = modelName(id);
  if (m.startsWith("gpt") || m.startsWith("o1") || m.startsWith("o3") || m.startsWith("o4")) return "openai";
  if (m.startsWith("claude")) return "claude";
  if (m.startsWith("gemini") || m.startsWith("gemma")) return "gemini";
  if (m.startsWith("nemotron")) return "nvidia";
  if (m.startsWith("glm")) return "zhipu";
  if (m.startsWith("deepseek")) return "deepseek";
  if (m.startsWith("qwen")) return "qwen";
  if (m.startsWith("grok")) return "grok";
  return "";
}

/** What the admin may change about a model: anything but its id. */
export type ModelDetails = Partial<Omit<ModelInfo, "id">>;

/** Logos the admin can pick for a model. */
export const MODEL_BRANDS: { id: string; label: string }[] = [
  { id: "openai", label: "OpenAI" },
  { id: "claude", label: "Claude" },
  { id: "gemini", label: "Gemini" },
  { id: "google", label: "Google" },
  { id: "nvidia", label: "NVIDIA" },
  { id: "zhipu", label: "Zhipu" },
  { id: "deepseek", label: "DeepSeek" },
  { id: "qwen", label: "Qwen" },
  { id: "grok", label: "Grok" },
  { id: "", label: "No logo" },
];

const MAKERS: Record<string, string> = {
  openai: "OpenAI",
  claude: "Anthropic",
  gemini: "Google",
  google: "Google",
  nvidia: "NVIDIA",
  zhipu: "Zhipu",
  deepseek: "DeepSeek",
  qwen: "Alibaba",
  grok: "xAI",
};
const WORDS: Record<string, string> = { gpt: "GPT", glm: "GLM", oss: "oss", deepseek: "DeepSeek", qwen: "Qwen", xai: "xAI", ai: "AI", vl: "VL" };

/** A readable name from a model id: "claude-opus-5-5" → "Claude Opus 5.5", "gemini-2-5-flash-lite" → "Gemini 2.5 Flash Lite". */
export function labelFromId(id: string): string {
  const parts = id.replace(/-free$/, "").split(/[-_/]/).filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    const prev = out[out.length - 1];
    // a number after a number (or after "K3", "V2") is a minor version: 3-1 → 3.1
    if (/^\d+$/.test(p) && prev && /^[A-Z]?\d+(\.\d+)*$/.test(prev)) out[out.length - 1] = `${prev}.${p}`;
    else if (/^\d+o$/i.test(p)) out.push(p.toLowerCase());
    else if (WORDS[p.toLowerCase()]) out.push(WORDS[p.toLowerCase()]);
    else if (/^\d+[a-z]$/i.test(p) || /^[a-z]\d+[a-z]?$/i.test(p)) out.push(p.toUpperCase());
    else if (/^\d/.test(p)) out.push(p);
    else out.push(p[0].toUpperCase() + p.slice(1));
  }
  // "GPT 5 mini" reads better as "GPT-5 mini"
  return out.join(" ").replace(/^GPT (\d)/, "GPT-$1").replace(/^GPT oss/, "gpt-oss");
}

/** The maker's name for a logo key. */
export const makerOf = (brand: string) => MAKERS[brand] ?? "tomdacat";

/** Who made a model, whoever serves it: Claude is Anthropic's at its own API, at tomdacat and at OneProvider alike. */
export type Family = { id: string; name: string; /** What its models are called, where that isn't the name of the maker. */ known?: string; brand: string };
/** In this order in every list; makers that aren't here come after them, by name. */
const FAMILIES: (Family & { by: RegExp })[] = [
  { id: "anthropic", name: "Anthropic", known: "Claude", brand: "claude", by: /claude|anthropic/ },
  { id: "openai", name: "OpenAI", known: "GPT", brand: "openai", by: /^(?:gpt|chatgpt|codex|o[134](?:-|$))|openai/ },
  { id: "google", name: "Google", known: "Gemini", brand: "gemini", by: /^(?:gemini|gemma)|google/ },
  { id: "xai", name: "xAI", known: "Grok", brand: "grok", by: /^grok|\bx-?ai\b/ },
  { id: "deepseek", name: "DeepSeek", brand: "deepseek", by: /deepseek/ },
  { id: "alibaba", name: "Alibaba", known: "Qwen", brand: "qwen", by: /^(?:qwen|qwq)|alibaba/ },
  { id: "zhipu", name: "Zhipu", known: "GLM", brand: "zhipu", by: /^(?:glm|chatglm)|zhipu|\bz-?\.?ai\b/ },
  { id: "moonshot", name: "Moonshot AI", known: "Kimi", brand: "", by: /^kimi|moonshot/ },
  { id: "minimax", name: "MiniMax", brand: "", by: /minimax/ },
  { id: "mistral", name: "Mistral", brand: "", by: /mistral|^(?:mixtral|codestral|devstral|magistral|ministral)/ },
  { id: "meta", name: "Meta", known: "Llama", brand: "", by: /^llama|\bmeta\b/ },
  { id: "nvidia", name: "NVIDIA", known: "Nemotron", brand: "nvidia", by: /^nemotron|nvidia/ },
  { id: "xiaomi", name: "Xiaomi", known: "MiMo", brand: "", by: /^mimo|xiaomi/ },
];
const REST: Family = { id: "", name: "Others", brand: "" };
export function familyOf(m: Pick<ModelInfo, "id" | "maker" | "brand">): Family {
  // Its own name says more than the service: "oneprovider:anthropic/claude-…" and "claude-…-free" are one family.
  const name = modelName(m.id.replace(/^[\w-]+:/, ""));
  const maker = m.maker.toLowerCase();
  const found = FAMILIES.find((f) => f.by.test(name)) ?? FAMILIES.find((f) => f.brand && f.brand === m.brand) ?? FAMILIES.find((f) => f.by.test(maker));
  if (found) return found;
  // A service that names itself as the maker says nothing about who made it.
  return !maker || /^(?:tomdacat|oneprovider)/.test(maker) ? REST : { id: maker, name: m.maker, brand: m.brand };
}
/** The models of each maker together, in the order they had among themselves. */
export function byFamily<M extends Pick<ModelInfo, "id" | "maker" | "brand">>(models: M[]): (Family & { models: M[] })[] {
  const all = new Map<string, Family & { models: M[] }>();
  for (const m of models) {
    const { id, name, known, brand } = familyOf(m);
    if (!all.has(id)) all.set(id, { id, name, known, brand, models: [] });
    all.get(id)!.models.push(m);
  }
  const place = (f: Family) => {
    const i = FAMILIES.findIndex((x) => x.id === f.id);
    return i >= 0 ? i : f.id ? FAMILIES.length : FAMILIES.length + 1;
  };
  return [...all.values()].sort((a, b) => place(a) - place(b) || a.name.localeCompare(b.name));
}

/**
 * The model as listed, with what the admin changed on top. `catalog` is tomdacat's own list (lib/ai-catalog.ts);
 * without it, the few models written into this file are used.
 */
export function modelInfo(id: string, details?: ModelDetails, catalog?: ModelInfo[]): ModelInfo {
  const base =
    catalog?.find((m) => m.id === id) ??
    TOMDACAT_MODELS.find((m) => m.id === id) ?? { id, label: labelFromId(id), maker: makerOf(brandOf(id)), brand: brandOf(id) };
  // The admin sets two prices; those for what was read before stay as listed.
  return details ? { ...base, ...details, ...(details.cost && { cost: { ...base.cost, ...details.cost } }), id } : base;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);
const credits = (v: unknown) => Math.max(0, Math.min(100000, Math.round(Number(v) || 0)));

/** Keeps only fields a model can have, in sane sizes. Empty text falls back to the listed value. */
export function sanitizeModelDetails(input: unknown): ModelDetails {
  const d = (input ?? {}) as Record<string, unknown>;
  const out: ModelDetails = {};
  const label = text(d.label, 40);
  const maker = text(d.maker, 40);
  const blurb = text(d.blurb, 140);
  if (label) out.label = label;
  if (maker) out.maker = maker;
  if (blurb !== undefined) out.blurb = blurb;
  if (typeof d.brand === "string" && MODEL_BRANDS.some((b) => b.id === d.brand)) out.brand = d.brand;
  for (const k of ["free", "thinking", "vision"] as const) if (typeof d[k] === "boolean") out[k] = d[k];
  if (d.cost && typeof d.cost === "object") {
    const c = d.cost as Record<string, unknown>;
    out.cost = { in: credits(c.in), out: credits(c.out) };
  }
  return out;
}
