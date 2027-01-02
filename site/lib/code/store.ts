// Where Kroak Code keeps its things: conversations, flows and pictures in the browser's own database, settings in
// localStorage. Nothing leaves the browser unless the owner keeps a copy on the site.
import { useSyncExternalStore } from "react";
import { effortsOf, isOneProvider } from "../ai-models";
import type { Effort } from "./shared";

/** Thinks when it is first picked: without a level such a model answers from the hip. */
const thinksFirst = (id: string) => isOneProvider(id) && Boolean(effortsOf(id));

type Shelf = "chats" | "flows" | "pictures" | "later";
/** People who share a browser don't share what is in it: whoever isn't the owner has a place under a name of their own. */
let space = "krix-code";
export const moveIn = (id?: string) => void (space = id ? `krix-code-${id}` : "krix-code");
export const spaceName = () => space;
const opening = new Map<string, Promise<IDBDatabase>>();
function base(shelf: Shelf) {
  // What came later has a database of its own: a page still open with the older code would hold up a change of the first.
  const [name, shelves] = shelf === "later" ? [`${space}-later`, ["later"]] : [space, ["chats", "flows", "pictures"]];
  let db = opening.get(name);
  if (!db) {
    db = new Promise((resolve, reject) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => shelves.forEach((s) => r.result.createObjectStore(s, { keyPath: "id" }));
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    opening.set(name, db);
  }
  return db;
}

async function run<T>(shelf: Shelf, mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await base(shelf);
  return new Promise((resolve, reject) => {
    const t = db.transaction(shelf, mode);
    const r = act(t.objectStore(shelf));
    t.oncomplete = () => resolve(r.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}
export const shelf = {
  all: <T>(s: Shelf) => run(s, "readonly", (o) => o.getAll() as IDBRequest<T[]>),
  put: (s: Shelf, v: object) => run(s, "readwrite", (o) => o.put(v)),
  drop: (s: Shelf, id: string) => run(s, "readwrite", (o) => o.delete(id)),
  clear: (s: Shelf) => run(s, "readwrite", (o) => o.clear()),
  /** Takes one away, and says whether it was there. */
  take: async (s: Shelf, id: string) => {
    const db = await base(s);
    return new Promise<boolean>((resolve, reject) => {
      const t = db.transaction(s, "readwrite");
      const had = t.objectStore(s).getKey(id);
      t.objectStore(s).delete(id);
      t.oncomplete = () => resolve(had.result !== undefined);
      t.onerror = t.onabort = () => reject(t.error);
    });
  },
};

/** A value many components read, changed in one place. */
export function makeState<T extends object>(first: T) {
  let now = first;
  const readers = new Set<() => void>();
  const get = () => now;
  const subscribe = (f: () => void) => {
    readers.add(f);
    return () => void readers.delete(f);
  };
  return {
    get,
    set: (next: Partial<T> | ((s: T) => Partial<T>)) => {
      now = { ...now, ...(typeof next === "function" ? next(now) : next) };
      readers.forEach((f) => f());
    },
    subscribe,
    use: () => useSyncExternalStore(subscribe, get, () => first),
  };
}

// ---------- settings ----------

export type Prefs = {
  /** "" is the site's default model. */
  model: string;
  think: "off" | Effort;
  /** A saved effort choice must not be replaced by the default for OneProvider. */
  thinkConfigured: boolean;
  own: string;
  font: number;
  wrap: boolean;
  auto: boolean;
  /** The sidebar is closed. */
  folded: boolean;
  /** How much of the width the conversation takes, in percent. */
  split: number;
  /** The project is in view, next to the conversation. */
  panel: boolean;
  /** The list of files is in view, next to the code. */
  tree: boolean;
  /** What the page is shown in: a device by its id, "" for all the room there is. */
  device: string;
  /** The moving background behind the conversation. */
  waves: boolean;
  /** The language of the answers, how much is said around the files, and how much in them. */
  speak: "auto" | "pl" | "en";
  long: "short" | "normal" | "full";
  notes: "few" | "some" | "many";
  /** What new projects are built with. */
  stack: "any" | "html" | "next" | "react" | "vue" | "svelte";
  /** Enter sends; off, it takes Ctrl or ⌘ with it. */
  enter: boolean;
  /** Dictation: the language spoken, "" for the browser's, and how much is made of the words. */
  talk: "" | "pl-PL" | "en-US";
  tidy: "pro" | "clean" | "off";
  /** The plan before the files, and what happens after them. "auto": the model says when a test is worth it. "always": a test, and a look at it by the model. */
  plan: boolean;
  check: "auto" | "always" | "test" | "off";
  /** A conversation that gets too long is summed up before the next answer. */
  brief: boolean;
  /** A sound when an answer is done. */
  ding: boolean;
  /** Size of the words in the conversation, and whether they may run wide. */
  say: number;
  wide: boolean;
  /** Words come at an even pace instead of as they arrive. */
  flow: boolean;
  /** Thoughts stand open from the start. */
  thoughts: boolean;
  /** Tokens and credits, and what one often asks next, under an answer. */
  numbers: boolean;
  next: boolean;
  /** What an answer shows once it is whole. */
  after: "makes" | "code";
  /** Spaces for a step in. */
  indent: number;
  rows: boolean;
  /** The line one writes in is lit. */
  line: boolean;
  /** Open files stand side by side over the code. */
  tabs: boolean;
  /** How many earlier versions a project keeps. */
  keep: number;
  /** Skills and MCP servers that go along with every question, by id. */
  skills: string[];
  servers: string[];
};
const FIRST: Prefs = { model: "", think: "off", thinkConfigured: false, own: "", font: 13, wrap: false, auto: true, folded: false, split: 42, panel: true, tree: true, device: "", waves: true, speak: "auto", long: "normal", notes: "some", stack: "any", enter: true, talk: "", tidy: "pro", plan: true, check: "auto", brief: true, ding: false, say: 15, wide: false, flow: true, thoughts: false, numbers: true, next: true, after: "makes", indent: 2, rows: true, line: true, tabs: true, keep: 15, skills: [], servers: [] };
/** What the settings window sets. The model, the skills and where things stand are no part of it. */
const LOOKS: (keyof Prefs)[] = ["font", "wrap", "auto", "waves", "speak", "long", "notes", "stack", "enter", "talk", "tidy", "plan", "check", "ding", "say", "wide", "flow", "thoughts", "numbers", "next", "after", "indent", "rows", "line", "tabs", "keep"];
export const prefs = makeState<Prefs>(FIRST);
let loaded = false;

export function loadPrefs() {
  if (loaded) return;
  loaded = true;
  try {
    const saved = JSON.parse(localStorage.getItem(space) ?? "{}") as Partial<Prefs>;
    const next = { ...FIRST };
    for (const k of Object.keys(FIRST) as (keyof Prefs)[]) if (typeof saved[k] === typeof FIRST[k] && Array.isArray(saved[k]) === Array.isArray(FIRST[k])) (next as Record<string, unknown>)[k] = saved[k];
    // Named otherwise before the model could decide it.
    if (!["auto", "always", "test", "off"].includes(next.check)) next.check = FIRST.check;
    if (thinksFirst(next.model) && !next.thinkConfigured) {
      if (next.think === "off") next.think = "medium";
      next.thinkConfigured = true;
    }
    prefs.set(next);
  } catch {
    /* starts from the defaults */
  }
}
export function setPrefs(next: Partial<Prefs>) {
  prefs.set(next);
  try {
    localStorage.setItem(space, JSON.stringify(prefs.get()));
  } catch {
    /* only for this visit then */
  }
}

export function chooseCodeModel(id: string, siteModel: string) {
  const model = id === siteModel ? "" : id;
  const p = prefs.get();
  const setDefaultThinking = thinksFirst(model) && !p.thinkConfigured;
  setPrefs({
    model,
    ...(setDefaultThinking ? { think: p.think === "off" ? "medium" : p.think, thinkConfigured: true } : {}),
  });
}

export const chooseThink = (think: Prefs["think"]) => setPrefs({ think, thinkConfigured: true });

/** All of them as they were at first; the function it returns takes that back. */
export function resetPrefs(): () => void {
  const was = Object.fromEntries(LOOKS.map((k) => [k, prefs.get()[k]]));
  setPrefs(Object.fromEntries(LOOKS.map((k) => [k, FIRST[k]])));
  return () => setPrefs(was);
}

const SAID: Partial<Record<string, string>> = {
  pl: "Answer in Polish.",
  en: "Answer in English.",
  short: "Say no more than one short sentence around the files.",
  full: "After the files, explain in a few short paragraphs how it works and why you built it that way.",
  few: "Write almost no comments in the code.",
  many: "Comment the code generously, so that a beginner can follow it.",
  html: "Build new projects with plain HTML, CSS and JavaScript, no framework.",
  next: "Build new projects with Next.js: App Router, TypeScript, Tailwind CSS.",
  react: "Build new projects with React and Vite, in TypeScript.",
  vue: "Build new projects with Vue and Vite, in TypeScript.",
  svelte: "Build new projects with Svelte 5, with SvelteKit when they need more than one page.",
};
/** The standing instructions as they go along: what was picked in the settings, then the owner's own words. */
export const ownWords = (p: Prefs) => [...[p.speak, p.long, p.notes, p.stack].flatMap((v) => SAID[v] ?? []), ...(p.plan ? [] : ["Write no plan block."]), ...(p.indent === FIRST.indent ? [] : [`Indent new files with ${p.indent} spaces.`]), p.own].filter(Boolean).join("\n");

export const uid = () => crypto.randomUUID();
