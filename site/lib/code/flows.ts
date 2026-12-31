import type { Cost } from "@/lib/tally";
import { toast } from "@/lib/toast";
import { ask, AskError } from "./ask";
import { newChat } from "./chats";
import { applyAnswer, filesIn } from "./project";
import { along } from "./kit-client";
import type { Asked, CodeFile, Makes, Step } from "./shared";
import { makeState, prefs, shelf, uid } from "./store";
import { many, tr } from "./i18n";

// Teams of agents: cards on a canvas, joined by lines. Each card is one question to a model; it starts when every card
// that leads into it has finished, so what doesn't depend on each other runs at the same time.

export type Agent = { id: string; name: string; role: string; /** "" is the model of the page. */ model: string; makes: Makes; think: boolean; x: number; y: number; result?: Result };
export type Result = { text: string; at: number; ms: number; tokens: number; /** It ran out of room. */ cut?: boolean };
/** `from: "task"` is the card with the task. */
export type Wire = { from: string; to: string };
export type Flow = { id: string; name: string; at: number; task: string; tx: number; ty: number; agents: Agent[]; wires: Wire[] };
export type State = { is: "wait" | "run" | "done" | "fail" | "skip"; text: string; thought: string; /** It was asked to think. */ think?: boolean; since?: number; read?: number; cost?: Cost; steps?: Step[]; again?: boolean; /** What it ran on, and every request it took. */ model?: string; id?: string; asked?: Asked[]; ms?: number; error?: string; /** For tomdacat's support, when it was paid for and never came. */ details?: string; cut?: boolean };

export const CARD = { w: 248, h: 142 };
const GAP = { x: 92, y: 34 };
const AT_ONCE = 3;

// ---------- to begin with ----------

type Seed = { name: string; role: string; makes?: Makes; think?: boolean; after: number[] };
export const TEAMS: { id: string; name: string; note: string; task: string; agents: Seed[] }[] = [
  {
    id: "build",
    name: "Plan, build, review",
    note: "Five agents, one after the other",
    task: "A landing page for a night-time cycling club: when they ride, the next three routes, how to join.",
    agents: [
      { name: "Planner", role: "You plan the page: what it has to achieve, its sections in order, the exact words of each, and one clear idea for the look with colours and type. No code.", after: [] },
      { name: "Artist", role: "You draw the one graphic that carries the idea of the plan.", makes: "svg", after: [0] },
      { name: "Builder", role: "You build the page from the plan and the drawing. Put the drawing's SVG straight into the page.", makes: "code", after: [0, 1] },
      { name: "Reviewer", role: "You read the code the way a strict colleague would: what breaks on a phone, what can't be used with a keyboard, what is missing from the plan, what looks careless. List at most eight points, each with the exact fix.", after: [0, 2] },
      { name: "Finisher", role: "You take the builder's files, put in every point of the review, and hand over all files again, whole.", makes: "code", after: [2, 3] },
    ],
  },
  {
    id: "ideas",
    name: "Three ideas, one judge",
    note: "Three at the same time, then the best one is built",
    task: "A 404 page for a site in black and white that people send to their friends.",
    agents: [
      { name: "Calm", role: "You propose the quietest version that still surprises. Half a page: the idea, what one sees, what moves, the words.", after: [] },
      { name: "Playful", role: "You propose a version one can play with for a minute. Half a page: the idea, what one sees, what one can do, the words.", after: [] },
      { name: "Bold", role: "You propose the version nobody expects. Half a page: the idea, what one sees, what moves, the words.", after: [] },
      { name: "Judge", role: "You compare the proposals, pick one, say in two sentences why, and sharpen it into an exact brief for a developer.", think: true, after: [0, 1, 2] },
      { name: "Builder", role: "You build exactly what the judge's brief says.", makes: "code", after: [3] },
    ],
  },
  {
    id: "icons",
    name: "Icon family",
    note: "One sets the rules, two draw, one checks",
    task: "Icons for a weather app: sun, cloud, rain, snow, wind, fog, storm, night.",
    agents: [
      { name: "Rules", role: "You set the rules of the family: grid, stroke, corners, angles, how much empty space, and one sentence for each icon on what it shows.", after: [] },
      { name: "First half", role: "You draw the first half of the list by the rules, each as its own SVG file, whole.", makes: "code", after: [0] },
      { name: "Second half", role: "You draw the second half of the list by the rules, each as its own SVG file, whole.", makes: "code", after: [0] },
      { name: "Sheet", role: "You build index.html, a sheet that shows every icon in three sizes on black and on white, with the SVGs written into the page. Correct any that breaks the rules.", makes: "code", after: [0, 1, 2] },
    ],
  },
];

// ---------- places ----------

/** How many cards stand before each one: its column. */
function depths(agents: Agent[], wires: Wire[]): Map<string, number> {
  const d = new Map<string, number>(agents.map((a) => [a.id, 0]));
  for (let round = 0; round < agents.length; round++)
    for (const w of wires) if (d.has(w.from) && d.has(w.to)) d.set(w.to, Math.min(agents.length, Math.max(d.get(w.to)!, d.get(w.from)! + 1)));
  return d;
}

/** Everything in columns from left to right, each centred on the middle. */
export function tidy(f: Flow): Flow {
  const d = depths(f.agents, f.wires);
  const columns: Agent[][] = [];
  for (const a of f.agents) (columns[d.get(a.id)!] ??= []).push(a);
  const full = columns.filter(Boolean);
  const tall = Math.max(...full.map((c) => c.length), 1) * (CARD.h + GAP.y) - GAP.y;
  const place = new Map<string, [number, number]>();
  full.forEach((c, i) => {
    const h = c.length * (CARD.h + GAP.y) - GAP.y;
    c.forEach((a, n) => place.set(a.id, [(i + 1) * (CARD.w + GAP.x), (tall - h) / 2 + n * (CARD.h + GAP.y)]));
  });
  return { ...f, tx: 0, ty: (tall - CARD.h) / 2, agents: f.agents.map((a) => ({ ...a, x: place.get(a.id)![0], y: place.get(a.id)![1] })) };
}

/** Cards nothing leads into get the task; it is always drawn, so it is always a line. */
const withTask = (agents: Agent[], wires: Wire[]): Wire[] => [...agents.filter((a) => !wires.some((w) => w.to === a.id)).map((a) => ({ from: "task", to: a.id })), ...wires];

function flowOf(name: string, task: string, seeds: Seed[]): Flow {
  const agents: Agent[] = seeds.map((s) => ({ id: uid(), name: s.name, role: s.role, model: "", makes: s.makes ?? "text", think: s.think ?? false, x: 0, y: 0 }));
  const wires = seeds.flatMap((s, i) => s.after.map((n) => ({ from: agents[n].id, to: agents[i].id })));
  return tidy({ id: uid(), name, at: Date.now(), task, tx: 0, ty: 0, agents, wires: withTask(agents, wires) });
}
export const flowFrom = (team: (typeof TEAMS)[number]) => flowOf(tr(team.name), tr(team.task), team.agents.map((a) => ({ ...a, name: tr(a.name), role: tr(a.role) })));

/** Would this line close a circle? */
export function circles(wires: Wire[], from: string, to: string): boolean {
  if (from === to) return true;
  const next = (id: string): boolean => id === from || wires.some((w) => w.from === id && next(w.to));
  return next(to);
}

// ---------- kept ----------

export const flows = makeState<{ ready: boolean; list: Flow[]; open: string | null; states: Record<string, State>; running: string | null; building: boolean }>({ ready: false, list: [], open: null, states: {}, running: null, building: false });
export const currentFlow = () => flows.get().list.find((f) => f.id === flows.get().open) ?? null;

let timer: ReturnType<typeof setTimeout> | undefined;
function keep(f: Flow) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const now = flows.get().list.find((x) => x.id === f.id);
    if (now) void shelf.put("flows", now).catch(() => {});
  }, 400);
}
let loading: Promise<void> | null = null;
export const loadFlows = () =>
  (loading ??= shelf
    .all<Flow>("flows")
    .catch(() => [] as Flow[])
    .then((list) => {
      const sorted = list.sort((a, b) => b.at - a.at);
      flows.set((s) => ({ ready: true, list: [...s.list, ...sorted], open: s.open ?? sorted[0]?.id ?? null, states: s.open ? s.states : statesOf(sorted[0]) }));
    }));

const statesOf = (f?: Flow): Record<string, State> => Object.fromEntries((f?.agents ?? []).filter((a) => a.result).map((a) => [a.id, { is: "done", text: a.result!.text, thought: "", cut: a.result!.cut } satisfies State]));

export function edit(next: (f: Flow) => Partial<Flow>) {
  const f = currentFlow();
  if (!f) return;
  const now = { ...f, ...next(f), at: Date.now() };
  flows.set((s) => ({ list: s.list.map((x) => (x.id === f.id ? now : x)) }));
  keep(now);
}
export function addFlow(f: Flow) {
  stopFlow();
  flows.set((s) => ({ list: [f, ...s.list], open: f.id, states: {} }));
  keep(f);
}
export function openFlow(id: string) {
  stopFlow();
  flows.set((s) => ({ open: id, states: statesOf(s.list.find((f) => f.id === id)) }));
}
export function removeFlow(id: string): () => void {
  stopFlow();
  const gone = flows.get().list.find((f) => f.id === id);
  clearTimeout(timer);
  flows.set((s) => {
    const list = s.list.filter((f) => f.id !== id);
    return { list, open: s.open === id ? (list[0]?.id ?? null) : s.open, states: s.open === id ? statesOf(list[0]) : s.states };
  });
  void shelf.drop("flows", id).catch(() => {});
  return () => gone && addFlow(gone);
}
export const removeAllFlows = async () => {
  stopFlow();
  flows.set({ list: [], open: null, states: {} });
  await shelf.clear("flows");
};

export function addAgent(x: number, y: number): string {
  const a: Agent = { id: uid(), name: tr("New agent"), role: "", model: "", makes: "text", think: false, x, y };
  if (!currentFlow()) addFlow({ id: uid(), name: tr("New team"), at: Date.now(), task: "", tx: 0, ty: 0, agents: [], wires: [] });
  edit((f) => ({ agents: [...f.agents, a], wires: [...f.wires, { from: "task", to: a.id }] }));
  return a.id;
}
export const editAgent = (id: string, next: Partial<Agent>) => edit((f) => ({ agents: f.agents.map((a) => (a.id === id ? { ...a, ...next } : a)) }));
export function removeAgent(id: string): () => void {
  const f = currentFlow();
  const a = f?.agents.find((x) => x.id === id);
  const wires = f?.wires.filter((w) => w.from === id || w.to === id) ?? [];
  edit((x) => ({ agents: x.agents.filter((y) => y.id !== id), wires: x.wires.filter((w) => w.from !== id && w.to !== id) }));
  return () => a && edit((x) => ({ agents: [...x.agents, a], wires: [...x.wires, ...wires.filter((w) => (w.from === "task" || w.from === id || x.agents.some((y) => y.id === w.from)) && (w.to === id || x.agents.some((y) => y.id === w.to)))] }));
}
export function join(from: string, to: string): boolean {
  const f = currentFlow();
  if (!f || to === "task" || circles(f.wires, from, to) || f.wires.some((w) => w.from === from && w.to === to)) return false;
  edit((x) => ({ wires: [...x.wires, { from, to }] }));
  return true;
}
export const cut = (w: Wire) => edit((f) => ({ wires: f.wires.filter((x) => x.from !== w.from || x.to !== w.to) }));

// ---------- running ----------

let stopper: AbortController | null = null;
export function stopFlow() {
  stopper?.abort();
  stopper = null;
  flows.set((s) => ({ running: null, building: false, states: Object.fromEntries(Object.entries(s.states).filter(([, v]) => v.is === "done" || v.is === "fail")) }));
}

/** Everything, or `from` one card on: what stands before it keeps its result. */
export async function runFlow(siteModel: string, from?: string) {
  const f = currentFlow();
  if (!f || flows.get().running) return;
  if (!f.task.trim()) return toast.info(tr("Write the task first"));
  const ctrl = new AbortController();
  stopper = ctrl;
  const after = (id: string) => f.wires.filter((w) => w.to === id && w.from !== "task").map((w) => w.from);
  const again = new Set<string>();
  const mark = (id: string) => {
    if (again.has(id)) return;
    again.add(id);
    f.wires.filter((w) => w.from === id).forEach((w) => mark(w.to));
  };
  if (from) mark(from);
  const results = new Map<string, string>();
  const states: Record<string, State> = {};
  for (const a of f.agents) {
    if (from && !again.has(a.id) && a.result) {
      results.set(a.id, a.result.text);
      states[a.id] = { is: "done", text: a.result.text, thought: "", cut: a.result.cut };
    } else states[a.id] = { is: "wait", text: "", thought: "" };
  }
  flows.set({ running: f.id, states });
  const set = (id: string, next: Partial<State>) => ctrl.signal.aborted || flows.set((s) => ({ states: { ...s.states, [id]: { ...s.states[id], ...next } } }));

  const left = new Set(f.agents.filter((a) => !results.has(a.id)).map((a) => a.id));
  const failed = new Set<string>();
  const now = new Map<string, Promise<void>>();
  const one = async (a: Agent) => {
    const since = Date.now();
    set(a.id, { is: "run", since, think: a.think });
    const said = after(a.id).map((id) => `## From ${f.agents.find((x) => x.id === id)!.name}\n${results.get(id)}`);
    let due = 0;
    try {
      const out = await ask(
        { kind: "agent", model: a.model || prefs.get().model || siteModel, think: a.think, effort: "medium", makes: a.makes, own: `Your name is ${a.name}. ${a.role}`, messages: [{ role: "user", content: [`## The task\n${f.task.trim()}`, ...said].join("\n\n").slice(0, 78_000) }], ...along() },
        ctrl.signal,
        (n) => {
          if (Date.now() < due) return;
          due = Date.now() + 90;
          set(a.id, { text: n.text, thought: n.thought, read: n.read, cost: n.cost, steps: n.steps, again: n.again, model: n.model, id: n.id, asked: n.asked });
        },
      );
      if (ctrl.signal.aborted) return;
      results.set(a.id, out.text);
      set(a.id, { is: "done", text: out.text, thought: out.thought, cut: out.cut, model: out.model, asked: out.asked, ms: Date.now() - since });
      if (currentFlow()?.id === f.id) editAgent(a.id, { result: { text: out.text, at: Date.now(), ms: Date.now() - since, tokens: out.tokens, cut: out.cut } });
    } catch (e) {
      failed.add(a.id);
      set(a.id, { is: "fail", error: e instanceof Error ? e.message : tr("It failed."), ...(e instanceof AskError && { details: e.details, thought: e.so.thought, model: e.so.model, asked: e.so.asked, ms: Date.now() - since }) });
    }
  };
  while ((left.size || now.size) && !ctrl.signal.aborted) {
    for (const id of [...left]) {
      const needs = after(id);
      if (needs.some((n) => failed.has(n))) {
        left.delete(id);
        failed.add(id);
        set(id, { is: "skip" });
      } else if (now.size < AT_ONCE && needs.every((n) => results.has(n))) {
        left.delete(id);
        now.set(
          id,
          one(f.agents.find((a) => a.id === id)!).finally(() => now.delete(id)),
        );
      }
    }
    if (!now.size) {
      if ([...left].some((id) => after(id).some((n) => failed.has(n)))) continue;
      break;
    }
    await Promise.race(now.values());
  }
  if (ctrl.signal.aborted) return;
  stopper = null;
  flows.set({ running: null });
  if (failed.size) toast.error(tr("Not finished: {0}", many(failed.size, "agent")));
  else toast(tr("{0} is done", f.name));
}

/** What one agent wrote, as files. One that hands on words counts only if it wrote a whole page after all. */
function madeBy(a: Agent, text: string) {
  const parts = filesIn(text);
  return a.makes !== "text" || parts.some((p) => p.kind === "file" && p.path.endsWith(".html") && /<(!doctype|html|body)\b/i.test(p.text)) ? parts : [];
}
/**
 * Every file the team made, the later over the earlier. With `id`: as they stand after that agent, while it writes too,
 * and none if it made none.
 */
export function filesOf(f: Flow, states: Record<string, State>, id?: string): CodeFile[] {
  const d = depths(f.agents, f.wires);
  const before = new Set<string>();
  const lead = (to: string) => {
    if (before.has(to)) return;
    before.add(to);
    f.wires.filter((w) => w.to === to).forEach((w) => lead(w.from));
  };
  if (id && !states[id]?.text) return [];
  if (id) lead(id);
  let files: CodeFile[] = [];
  for (const a of [...f.agents].sort((x, y) => d.get(x.id)! - d.get(y.id)!)) {
    const s = states[a.id];
    if (!s?.text || (id && !before.has(a.id)) || (s.is !== "done" && a.id !== id)) continue;
    const parts = madeBy(a, s.text);
    if (a.id === id && !parts.length) return [];
    // A file that was cut off is better than none, but not better than a whole one from before.
    files = applyAnswer(files, a.id === id ? parts.filter((p) => p.kind !== "edit" || !p.open) : parts.filter((p) => p.kind === "delete" || !p.open || (p.kind === "file" && !files.some((x) => x.path === p.path)))).files;
  }
  return files;
}
/** Starts a project with what the team made. */
export const toProject = (f: Flow, files: CodeFile[]) => newChat(files, f.name);

/** Asks a model which agents a task needs, and puts them on the canvas. */
export async function buildTeam(task: string, siteModel: string) {
  if (!task.trim()) return toast.info(tr("Write the task first"));
  const ctrl = new AbortController();
  stopper = ctrl;
  flows.set({ building: true });
  try {
    const p = prefs.get();
    const out = await ask({ kind: "team", model: p.model || siteModel, think: false, effort: "low", messages: [{ role: "user", content: task.trim() }] }, ctrl.signal);
    if (ctrl.signal.aborted) return;
    const raw = JSON.parse(out.text.slice(out.text.indexOf("{"), out.text.lastIndexOf("}") + 1)) as { agents?: { id?: unknown; name?: unknown; role?: unknown; makes?: unknown; after?: unknown }[] };
    const list = (Array.isArray(raw.agents) ? raw.agents : []).filter((a) => typeof a?.name === "string" && typeof a.role === "string").slice(0, 8);
    if (!list.length) throw new Error();
    const name = task.trim().split("\n")[0].slice(0, 40);
    // Only lines to agents named before: that rules out circles whatever the model wrote.
    const seeds: Seed[] = list.map((a, i) => ({
      name: String(a.name).slice(0, 40),
      role: String(a.role).slice(0, 1500),
      makes: a.makes === "code" || a.makes === "svg" ? a.makes : "text",
      after: (Array.isArray(a.after) ? a.after : []).map((id) => list.findIndex((x) => x.id === id)).filter((n) => n >= 0 && n < i),
    }));
    const flow = flowOf(name, task.trim(), seeds);
    flows.set((s) => ({ list: [flow, ...s.list], open: flow.id, states: {} }));
    keep(flow);
  } catch (e) {
    if (!ctrl.signal.aborted) toast.error(e instanceof SyntaxError || !(e instanceof Error && e.message) ? tr("The model didn’t come up with a team. Try again or another model.") : e.message);
  } finally {
    if (stopper === ctrl) stopper = null;
    if (!ctrl.signal.aborted) flows.set({ building: false });
  }
}
