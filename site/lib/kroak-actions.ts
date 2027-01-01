// Changes the admin Kroak may propose. It hands them over with the propose_change tool (lib/kroak-tools), or, when
// the model can't use tools, writes each in a fenced block:
//
//   ```kroak-action
//   {"op":"profile","set":{"headline":"…"},"why":"…"}
//   ```
//
// Either way the panel shows a card with Apply. Nothing happens until the owner clicks it, and the server checks the
// change again (same rules as here) before saving. Pure: safe in the browser and on the server.

import { isModelId } from "./ai-models";
import { isSide } from "./block-kinds";
import { SITE_SECTIONS, type SiteSection } from "./content-types";
import { PAGE_LIMIT, pathOf, POST_LIMIT, type SubPage } from "./page-types";

export type ProfileField = "headline" | "about" | "role" | "status" | "location";
export type KroakAction =
  | { op: "profile"; set: Partial<Record<ProfileField, string>> & { available?: boolean }; why: string }
  | { op: "project"; match: string | null; set: Partial<Record<"title" | "category" | "year" | "description" | "url", string>> & { tags?: string[] }; why: string }
  | { op: "service"; match: string | null; set: Partial<Record<"title" | "description", string>>; why: string }
  | { op: "now"; match: string | null; set: Partial<Record<"label" | "value" | "url", string>>; why: string }
  | { op: "skills"; add: string[]; remove: string[]; why: string }
  | { op: "sections"; show: SiteSection[]; hide: SiteSection[]; why: string }
  | {
      op: "assistant";
      set: { enabled?: boolean; greeting?: string; instructions?: string; suggestions?: string[]; hourlyLimit?: number; siteHourlyLimit?: number; modelPicker?: boolean; defaultModel?: string };
      why: string;
    }
  | { op: "licenses"; ids: string[]; do: LicenseChange; days?: number; reason?: string; why: string }
  | { op: "license_new"; product: string; count: number; days: number | null; note?: string; target?: string; why: string }
  | { op: "product"; id: string; set: { name?: string; description?: string; active?: boolean; defaultDays?: number | null; buyerTransfers?: boolean; cooldownDays?: number }; why: string }
  | { op: "address"; who: string; block: boolean; note?: string; why: string }
  | { op: "rules"; set: { sessionDays?: number; idleHours?: number; stepUpMinutes?: number; pinCountry?: boolean; countries?: string[] }; why: string }
  | PageAction
  /** Only for Undo: takes a page away again that Kroak made, as long as nobody has touched it since. */
  | { op: "page_undo"; id: string; at: number; post?: true; why: string };

/** A subpage or a blog post (`post`), new (`match` null) or changed. `base`: the version it was made from. */
export type PageAction = {
  op: "page";
  post?: true;
  match: string | null;
  id?: string;
  base?: number;
  set: { title?: string; slug?: string; description?: string; published?: boolean; inMenu?: boolean; titlePosition?: SubPage["titlePosition"]; textPosition?: SubPage["textPosition"]; /** Posts only. */ tags?: string[]; cover?: string; /** The whole page in order. lib/page-draft makes real blocks of them. */ blocks?: Record<string, unknown>[] };
  why: string;
};

/** What can be done to several licenses at once. Deleting isn't here on purpose: that stays a click in the panel. */
export const LICENSE_CHANGES = ["block", "unblock", "extend", "never", "unbind"] as const;
export type LicenseChange = (typeof LICENSE_CHANGES)[number];

/** A proposal ready to show: what it is, and each field with its new value and the one it replaces. */
export type ChangeCard = { action: KroakAction; title: string; rows: ChangeRow[]; caution?: string; /** A subpage to look at before it is applied. */ page?: Pick<SubPage, "title" | "description" | "blocks" | "titlePosition" | "textPosition"> & { /** It is a blog post. */ post?: true; tags?: string[]; cover?: string } };
export type ChangeRow = { label: string; to: string; from?: string };

export const ACTION_FENCE = "kroak-action";

const LIMITS: Record<string, number> = {
  headline: 200,
  about: 1200,
  role: 80,
  status: 100,
  location: 80,
  title: 80,
  category: 60,
  year: 10,
  description: 600,
  url: 300,
  label: 40,
  value: 120,
  greeting: 300,
  instructions: 4000,
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, key: string): string | undefined => (typeof v === "string" ? v.trim().slice(0, LIMITS[key] ?? 200) : undefined);
const list = (v: unknown, max: number, len = 40): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, len)).filter(Boolean))].slice(0, max) : [];
const pick = <K extends string>(src: Record<string, unknown>, keys: readonly K[]) => {
  const out: Partial<Record<K, string>> = {};
  for (const k of keys) {
    const v = str(src[k], k);
    if (v !== undefined) out[k] = v;
  }
  return out;
};
/** A whole number kept between two ends; undefined when it isn't a number at all. */
const whole = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : undefined);
const slug = (v: unknown) => (typeof v === "string" && /^[a-z0-9-]{1,48}$/.test(v) ? v : null);
/** The same steps as in Security → Rules (lib/security-policy, which the browser can't import). */
const RULE_CHOICES: Record<"sessionDays" | "idleHours" | "stepUpMinutes", number[]> = { sessionDays: [1, 3, 7, 14], idleHours: [1, 12, 24, 72], stepUpMinutes: [5, 10, 30] };
const nonEmpty = (o: object) => Object.keys(o).length > 0;
const isSection = (s: string): s is SiteSection => (SITE_SECTIONS as readonly string[]).includes(s);

/** Checks a proposal and keeps only what the panel lets Kroak change. Null when nothing usable is left. */
export function normalizeAction(input: unknown): KroakAction | null {
  const a = obj(input);
  const set = obj(a.set);
  const why = str(a.why, "status")?.slice(0, 160) ?? "";
  const match = a.new === true ? null : typeof a.match === "string" && a.match.trim() ? a.match.trim().slice(0, 80) : null;
  switch (a.op) {
    case "profile": {
      const s: Extract<KroakAction, { op: "profile" }>["set"] = pick(set, ["headline", "about", "role", "status", "location"] as const);
      if (typeof set.available === "boolean") s.available = set.available;
      return nonEmpty(s) ? { op: "profile", set: s, why } : null;
    }
    case "project": {
      const s: Extract<KroakAction, { op: "project" }>["set"] = pick(set, ["title", "category", "year", "description", "url"] as const);
      if (s.url && !/^https:\/\//.test(s.url)) delete s.url;
      if (Array.isArray(set.tags)) s.tags = list(set.tags, 8, 24);
      if (!nonEmpty(s) || (match === null && !s.title)) return null;
      return { op: "project", match, set: s, why };
    }
    case "service": {
      const s = pick(set, ["title", "description"] as const);
      if (!nonEmpty(s) || (match === null && !s.title)) return null;
      return { op: "service", match, set: s, why };
    }
    case "now": {
      const s = pick(set, ["label", "value", "url"] as const);
      if (s.url && !/^https:\/\//.test(s.url)) delete s.url;
      if (!nonEmpty(s) || (match === null && !(s.label && s.value))) return null;
      return { op: "now", match, set: s, why };
    }
    case "skills": {
      const add = list(a.add, 20);
      const remove = list(a.remove, 20);
      return add.length || remove.length ? { op: "skills", add, remove, why } : null;
    }
    case "sections": {
      const show = list(a.show, 7).filter(isSection);
      const hide = list(a.hide, 7).filter(isSection).filter((s) => !show.includes(s));
      return show.length || hide.length ? { op: "sections", show, hide, why } : null;
    }
    case "assistant": {
      const s: Extract<KroakAction, { op: "assistant" }>["set"] = pick(set, ["greeting", "instructions"] as const);
      if (typeof set.enabled === "boolean") s.enabled = set.enabled;
      if (Array.isArray(set.suggestions)) s.suggestions = list(set.suggestions, 4, 80);
      if (whole(set.hourlyLimit, 1, 500) !== undefined) s.hourlyLimit = whole(set.hourlyLimit, 1, 500);
      if (whole(set.siteHourlyLimit, 10, 5000) !== undefined) s.siteHourlyLimit = whole(set.siteHourlyLimit, 10, 5000);
      if (typeof set.modelPicker === "boolean") s.modelPicker = set.modelPicker;
      if (typeof set.defaultModel === "string" && isModelId(set.defaultModel)) s.defaultModel = set.defaultModel;
      return nonEmpty(s) ? { op: "assistant", set: s, why } : null;
    }
    case "licenses": {
      const ids = list(a.ids, 200, 32).filter((id) => /^[a-z0-9]{12,32}$/.test(id));
      const what = LICENSE_CHANGES.find((c) => c === a.do);
      if (!ids.length || !what) return null;
      const reason = str(a.reason, "status")?.slice(0, 120);
      return { op: "licenses", ids, do: what, ...(what === "extend" ? { days: whole(a.days, 1, 3650) ?? 30 } : {}), ...(what === "block" && reason ? { reason } : {}), why };
    }
    case "license_new": {
      const product = slug(a.product);
      if (!product) return null;
      const note = str(a.note, "title");
      const target = str(a.target, "status");
      return {
        op: "license_new",
        product,
        count: target ? 1 : (whole(a.count, 1, 50) ?? 1),
        days: whole(a.days, 1, 3650) ?? null,
        ...(note ? { note } : {}),
        ...(target ? { target } : {}),
        why,
      };
    }
    case "product": {
      const id = slug(a.id);
      const s: Extract<KroakAction, { op: "product" }>["set"] = {};
      const name = typeof set.name === "string" ? set.name.trim().slice(0, 60) : "";
      if (name) s.name = name;
      const description = str(set.description, "description");
      if (description !== undefined) s.description = description;
      if (typeof set.active === "boolean") s.active = set.active;
      if (typeof set.buyerTransfers === "boolean") s.buyerTransfers = set.buyerTransfers;
      if (set.defaultDays === null) s.defaultDays = null;
      else if (whole(set.defaultDays, 1, 3650) !== undefined) s.defaultDays = whole(set.defaultDays, 1, 3650);
      if (whole(set.cooldownDays, 0, 365) !== undefined) s.cooldownDays = whole(set.cooldownDays, 0, 365);
      return id && nonEmpty(s) ? { op: "product", id, set: s, why } : null;
    }
    case "address": {
      const who = typeof a.who === "string" ? a.who.trim().toLowerCase().replace(/^visitor[- ]/, "") : "";
      if (!/^[0-9a-f]{8}$/.test(who) || typeof a.block !== "boolean") return null;
      const note = str(a.note, "title");
      return { op: "address", who, block: a.block, ...(note ? { note } : {}), why };
    }
    case "rules": {
      const s: Extract<KroakAction, { op: "rules" }>["set"] = {};
      const choice = (k: "sessionDays" | "idleHours" | "stepUpMinutes") => {
        const v = Number(set[k]);
        if (RULE_CHOICES[k].includes(v)) s[k] = v;
      };
      choice("sessionDays");
      choice("idleHours");
      choice("stepUpMinutes");
      if (typeof set.pinCountry === "boolean") s.pinCountry = set.pinCountry;
      if (Array.isArray(set.countries)) s.countries = list(set.countries, 30, 2).map((c) => c.toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c));
      return nonEmpty(s) ? { op: "rules", set: s, why } : null;
    }
    case "page": {
      const s: PageAction["set"] = {};
      if (typeof set.title === "string" && set.title.trim()) s.title = set.title.trim().slice(0, PAGE_LIMIT.title);
      if (typeof set.description === "string") s.description = set.description.trim().slice(0, PAGE_LIMIT.description);
      if (typeof set.slug === "string" && set.slug.trim()) s.slug = set.slug.trim().replace(/^\/+/, "").slice(0, 80);
      if (typeof set.published === "boolean") s.published = set.published;
      if (typeof set.inMenu === "boolean") s.inMenu = set.inMenu;
      if (isSide(set.titlePosition)) s.titlePosition = set.titlePosition;
      if (isSide(set.textPosition) || set.textPosition === "standard") s.textPosition = set.textPosition;
      const post = a.post === true;
      if (post) delete s.inMenu;
      if (post && Array.isArray(set.tags)) s.tags = list(set.tags, POST_LIMIT.tags, POST_LIMIT.tag);
      if (post && typeof set.cover === "string") s.cover = set.cover.trim().slice(0, 500);
      if (Array.isArray(set.blocks)) s.blocks = set.blocks.slice(0, PAGE_LIMIT.blocks + 1).map(obj);
      if (!nonEmpty(s) || (match === null && !(s.title && s.blocks?.length))) return null;
      const id = typeof a.id === "string" && /^[\w-]{1,40}$/.test(a.id) ? a.id : undefined;
      return { op: "page", ...(post ? { post: true as const } : {}), match, ...(id ? { id } : {}), ...(typeof a.base === "number" ? { base: a.base } : {}), set: s, why };
    }
    case "page_undo":
      return typeof a.id === "string" && /^[\w-]{1,40}$/.test(a.id) && typeof a.at === "number" ? { op: "page_undo", id: a.id, at: a.at, ...(a.post === true ? { post: true as const } : {}), why } : null;
    default:
      return null;
  }
}

export type ReplyPart = { kind: "text"; text: string } | { kind: "action"; action: KroakAction; index: number } | { kind: "drafting" } | { kind: "bad" };

/**
 * Splits a reply into prose and proposals. A block still streaming in shows as "drafting"; one that isn't valid
 * JSON or asks for something Kroak may not change shows as "bad" (never applied).
 */
export function splitReply(text: string): ReplyPart[] {
  const parts: ReplyPart[] = [];
  const re = new RegExp("```" + ACTION_FENCE + "[^\\n]*\\n([\\s\\S]*?)```", "g");
  let last = 0;
  let index = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const before = text.slice(last, m.index);
    if (before.trim()) parts.push({ kind: "text", text: before });
    let action: KroakAction | null = null;
    try {
      action = normalizeAction(JSON.parse(m[1]));
    } catch {
      action = null;
    }
    parts.push(action ? { kind: "action", action, index: index++ } : { kind: "bad" });
    last = m.index + m[0].length;
  }
  const rest = text.slice(last);
  const open = rest.indexOf("```" + ACTION_FENCE);
  if (open >= 0) {
    if (rest.slice(0, open).trim()) parts.push({ kind: "text", text: rest.slice(0, open) });
    parts.push({ kind: "drafting" });
  } else if (rest.trim()) parts.push({ kind: "text", text: rest });
  return parts;
}

/** The reply without its proposal blocks: for copying, reading aloud and the public chat. */
export const stripActions = (text: string) =>
  splitReply(text)
    .map((p) => (p.kind === "text" ? p.text.trim() : ""))
    .filter(Boolean)
    .join("\n\n");

const SECTION_NAMES: Record<SiteSection, string> = { about: "About", now: "Now", stats: "Stats", projects: "Work", services: "Services", skills: "Skills", socials: "Links", wall: "Wall" };

/** A title for the card, and the rows it shows (field, new value). */
export function describeAction(a: KroakAction): { title: string; rows: [string, string][] } {
  const rows = (o: object): [string, string][] =>
    Object.entries(o).map(([k, v]) => [k[0].toUpperCase() + k.slice(1).replace(/([A-Z])/g, " $1").toLowerCase(), Array.isArray(v) ? v.join(", ") : typeof v === "boolean" ? (v ? "On" : "Off") : String(v)]);
  switch (a.op) {
    case "profile":
      return { title: "Update the profile", rows: rows(a.set).map(([k, v]) => (k === "Available" ? ["Taking on work", v === "On" ? "Yes" : "No"] : [k, v])) };
    case "project":
      return { title: a.match ? `Edit the project “${a.match}”` : `Add the project “${a.set.title}”`, rows: rows(a.set) };
    case "service":
      return { title: a.match ? `Edit the service “${a.match}”` : `Add the service “${a.set.title}”`, rows: rows(a.set) };
    case "now":
      return { title: a.match ? `Update “${a.match}” in Now` : `Add “${a.set.label}” to Now`, rows: rows(a.set) };
    case "skills":
      return {
        title: "Change the skills",
        rows: [...(a.add.length ? [["Add", a.add.join(", ")] as [string, string]] : []), ...(a.remove.length ? [["Remove", a.remove.join(", ")] as [string, string]] : [])],
      };
    case "sections":
      return {
        title: "Show or hide sections",
        rows: [
          ...(a.show.length ? [["Show", a.show.map((s) => SECTION_NAMES[s]).join(", ")] as [string, string]] : []),
          ...(a.hide.length ? [["Hide", a.hide.map((s) => SECTION_NAMES[s]).join(", ")] as [string, string]] : []),
        ],
      };
    case "assistant":
      return { title: "Change the public Kroak", rows: rows(a.set).map(([k, v]) => (k === "Hourly limit" || k === "Site hourly limit" ? [k, `${v} messages`] : [k, v])) };
    case "licenses": {
      const n = `${a.ids.length} license${a.ids.length === 1 ? "" : "s"}`;
      const title = { block: `Block ${n}`, unblock: `Unblock ${n}`, extend: `Give ${n} ${a.days} more days`, never: `Make ${n} last for life`, unbind: `Free ${n} from ${a.ids.length === 1 ? "its place" : "their places"}` }[a.do];
      return { title, rows: a.reason ? [["The buyer sees", a.reason]] : [] };
    }
    case "license_new":
      return {
        title: a.count === 1 ? "Print a license" : `Print ${a.count} licenses`,
        rows: [["Product", a.product], ["Valid", a.days ? `${a.days} days` : "For life"], ...(a.note ? [["Note", a.note] as [string, string]] : []), ...(a.target ? [["Only runs in", a.target] as [string, string]] : [])],
      };
    case "product":
      return {
        title: `Change the product ${a.id}`,
        rows: rows(a.set).map(([k, v]) =>
          k === "Default days" ? ["New licenses last", v === "null" ? "For life" : `${v} days`] : k === "Cooldown days" ? ["Buyers wait between moves", `${v} days`] : k === "Buyer transfers" ? ["Buyers can move it", v] : k === "Active" ? ["Checks", v] : [k, v],
        ),
      };
    case "page":
      return {
        title: a.match === null ? `${a.post ? "Write the post" : "Build the page"} “${a.set.title}”` : a.set.slug || a.set.title ? `Change the ${a.post ? "post" : "page"} “${a.set.title ?? a.set.slug}”` : `Change a ${a.post ? "post" : "page"}`,
        rows: [
          ...(a.set.slug ? [["Address", pathOf(a.set.slug, a.post ? "post" : "page")] as [string, string]] : []),
          ...(a.set.published !== undefined || a.match === null ? [["Saved as", a.set.published ? "Published" : "Draft, only you see it"] as [string, string]] : []),
          ...(a.set.blocks ? [["Blocks", String(a.set.blocks.length)] as [string, string]] : []),
        ],
      };
    case "page_undo":
      return { title: `Take the new ${a.post ? "post" : "page"} away`, rows: [] };
    case "address":
      return { title: `${a.block ? "Block" : "Unblock"} visitor ${a.who}`, rows: a.note ? [["Note", a.note]] : [] };
    case "rules":
      return {
        title: "Change the security rules",
        rows: rows(a.set).map(([k, v]) => {
          if (k === "Session days") return ["A sign-in lasts", `${v} days`];
          if (k === "Idle hours") return ["Unused sessions end after", `${v} hours`];
          if (k === "Step up minutes") return ["A passkey check covers", `${v} minutes`];
          if (k === "Pin country") return ["End a session that changes country", v];
          return ["Allowed countries", v || "Any"];
        }),
      };
  }
}

/** Short words for the log. */
export const actionSummary = (a: KroakAction) => {
  const d = describeAction(a);
  return d.rows.length ? `${d.title}: ${d.rows.map(([k]) => k.toLowerCase()).join(", ")}`.slice(0, 160) : d.title;
};

/** The admin page where a change can be seen. */
export const actionPage = (a: KroakAction): string => {
  switch (a.op) {
    case "assistant":
      return "/admin/ai";
    case "licenses":
      return "/admin/licenses";
    case "license_new":
      return `/admin/licenses/${a.product}`;
    case "product":
      return `/admin/licenses/${a.id}`;
    case "page":
      return `${a.post ? "/admin/blog" : "/admin/pages"}${a.match || a.id ? `/${a.match ?? a.id}` : ""}`;
    case "page_undo":
      return a.post ? "/admin/blog" : "/admin/pages";
    case "address":
    case "rules":
      return "/admin/security";
    default:
      return "/admin/content";
  }
};
