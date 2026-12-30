"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconAppWindow, IconArrowRight, IconEye, IconPencil, IconPlayerPlayFilled, IconPlayerStopFilled, IconPlus, IconRotate, IconSparkles, IconTidy, IconX, IconMaximize } from "@/components/keyline";
import { AiLogo } from "@/components/brand-logos";
import Kropla from "@/components/kropla/Kropla";
import Seg from "@/components/kropla/Seg";
import Select from "@/components/kropla/Select";
import Switch from "@/components/kropla/Switch";
import { BinMark, CopyButton } from "@/components/ui/Feedback";
import type { ModelInfo } from "@/lib/ai-models";
import { addAgent, addFlow, buildTeam, CARD, circles, currentFlow, cut, edit, editAgent, filesOf, flowFrom, flows, join, openFlow, removeAgent, removeFlow, runFlow, stopFlow, TEAMS, tidy, toProject, type Agent, type Flow, type State, type Wire } from "@/lib/code/flows";
import { shows } from "@/lib/code/site";
import type { CodeFile } from "@/lib/code/shared";
import { prefs } from "@/lib/code/store";
import { toast } from "@/lib/toast";
import { appearSoon, vanish } from "@/lib/vanish";
import { Follow, sayState, StateMark, Talk, Window, type Shown } from "./AgentView";
import { Item, Menu, ModelPick, Rename, when, Working } from "./bits";
import { many, said, tr } from "@/lib/code/i18n";

const MAKES = [
  { value: "text", label: "Words" },
  { value: "code", label: "Files" },
  { value: "svg", label: "A drawing" },
] as const;

type View = { x: number; y: number; k: number };
const end = (f: Flow, id: string) => (id === "task" ? { x: f.tx, y: f.ty } : f.agents.find((a) => a.id === id));
const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const bend = Math.max(44, Math.abs(x2 - x1) / 2);
  return `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`;
};

export default function Agents({ models, siteModel, onCode }: { models: ModelInfo[]; siteModel: string; onCode: () => void }) {
  const { list, open, states, running, building } = flows.use();
  const flow = list.find((f) => f.id === open) ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  /** Pressed to change it, so its settings come first. */
  const [change, setChange] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const pick = (id: string | null, settings = false) => {
    setPicked(id);
    setChange(settings);
  };
  const [naming, setNaming] = useState(false);
  const [task, setTask] = useState("");
  const agent = flow?.agents.find((a) => a.id === picked) ?? null;

  if (!flow)
    return (
      <div className="cd-teams">
        <h2>{tr("Put a team on it")}</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void buildTeam(task, siteModel);
          }}
        >
          <textarea className="field" rows={2} value={task} onChange={(e) => setTask(e.target.value)} placeholder={tr("What should they make?")} aria-label={tr("The task")} />
          <button type={building ? "button" : "submit"} className="btn btn-light" onClick={building ? stopFlow : undefined}>
            {building ? <Working /> : <IconSparkles size={16} strokeWidth={1.75} />} {building ? tr("Choosing the agents") : tr("Build a team for it")}
          </button>
        </form>
        {list.length > 0 && (
          <>
            <h3>{tr("Yours")}</h3>
            <ul>
              {list.map((f) => (
                <li key={f.id}>
                  <button type="button" className="cd-team" onClick={() => openFlow(f.id)}>
                    <MiniFlow flow={f} />
                    <b>{f.name}</b>
                    <span>{many(f.agents.length, "agent")}, {when(f.at)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <h3>{tr("To start from")}</h3>
          </>
        )}
        <ul>
          {TEAMS.map((t) => (
            <li key={t.id}>
              <button type="button" className="cd-team" onClick={() => addFlow(flowFrom(t))}>
                <MiniFlow flow={flowFrom(t)} />
                <b>{tr(t.name)}</b>
                <span>{tr(t.note)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );

  const files = running ? [] : filesOf(flow, states);
  const toCode = (made: CodeFile[]) => {
    setShown(null);
    toProject(flow, made);
    onCode();
  };
  const dropFlow = () => {
    const back = removeFlow(flow.id);
    setPicked(null);
    toast.info(tr("{0} deleted", flow.name), { undo: back });
  };

  return (
    <div className="cd-agents" data-side={Boolean(agent)}>
      <Canvas key={flow.id} flow={flow} states={states} running={running === flow.id} models={models} siteModel={siteModel} picked={picked} onPick={pick} onShow={setShown} onCode={toCode} />
      <header className="cd-float cd-float-top">
        <Kropla rim={16} bend={18} blur={2} />
        {naming ? <Rename value={flow.name} label={tr("Name of the team")} onSave={(name) => edit(() => ({ name: name.slice(0, 60) }))} onDone={() => setNaming(false)} /> : <Select label={tr("Team")} value={flow.id} onChange={(id) => { setPicked(null); openFlow(id); }} className="cd-pick" options={list.map((f) => ({ value: f.id, label: f.name }))} />}
        <Menu label={tr("More for this team")} icon={<IconPlus size={16} strokeWidth={2} />}>
          <Item icon={<IconPlus size={16} strokeWidth={1.75} />} act={() => { flows.set({ open: null }); setPicked(null); }}>
            {tr("Another team")}
          </Item>
          <Item icon={<IconPencil size={16} strokeWidth={1.75} />} act={() => setNaming(true)}>
            {tr("Rename")}
          </Item>
          <Item icon={<BinMark />} act={dropFlow} danger>
            {tr("Delete this team")}
          </Item>
        </Menu>
      </header>
      <footer className="cd-float cd-float-end">
        <Kropla rim={18} bend={20} blur={2} />
        <button type="button" className="btn" onClick={() => setPicked(addAgent(...freeSpot(flow)))}>
          <IconPlus size={16} strokeWidth={2} /> <span>{tr("Agent")}</span>
        </button>
        <button type="button" className="btn" onClick={() => edit(tidy)}>
          <IconTidy size={16} strokeWidth={1.75} /> <span>{tr("Tidy")}</span>
        </button>
        {files.length > 0 && (
          <button type="button" className="btn" onClick={() => toCode(files)}>
            <IconArrowRight size={16} strokeWidth={1.75} /> <span>{tr("Open in Code")}</span>
          </button>
        )}
        {files.length > 0 && (
          <button type="button" className="btn" onClick={() => setShown({ id: "all", page: true })}>
            <IconAppWindow size={16} strokeWidth={1.75} /> {shows(files) ? tr("See the page") : tr("See the files")}
          </button>
        )}
        {running ? (
          <button type="button" className="btn btn-light" onClick={stopFlow}>
            <IconPlayerStopFilled size={13} /> {tr("Stop")}
          </button>
        ) : (
          <button type="button" className="btn btn-light" onClick={() => void runFlow(siteModel)}>
            <IconPlayerPlayFilled size={13} /> {tr("Run")}
          </button>
        )}
      </footer>
      {agent && <Side key={`${agent.id}${change}`} change={change} onShow={setShown} flow={flow} agent={agent} state={states[agent.id]} busy={running === flow.id} models={models} siteModel={siteModel} onClose={() => setPicked(null)} />}
      {shown && <Window flow={flow} states={states} running={running === flow.id} shown={shown} onShow={setShown} onCode={toCode} onClose={() => setShown(null)} />}
    </div>
  );
}

/** A free place to the right of everything. */
const freeSpot = (f: Flow): [number, number] => [Math.max(f.tx, ...f.agents.map((a) => a.x)) + CARD.w + 60, f.agents.at(-1)?.y ?? f.ty];

function MiniFlow({ flow }: { flow: Flow }) {
  const all = [{ x: flow.tx, y: flow.ty }, ...flow.agents];
  const w = Math.max(...all.map((a) => a.x)) + CARD.w;
  const h = Math.max(...all.map((a) => a.y)) + CARD.h;
  return (
    <svg viewBox={`-20 -20 ${w + 40} ${h + 40}`} aria-hidden="true">
      {flow.wires.map((x) => {
        const a = end(flow, x.from)!;
        const b = end(flow, x.to)!;
        return <path key={x.from + x.to} d={curve(a.x + CARD.w, a.y + CARD.h / 2, b.x, b.y + CARD.h / 2)} />;
      })}
      {all.map((a, i) => (
        <rect key={i} x={a.x} y={a.y} width={CARD.w} height={CARD.h} rx={34} data-task={!i} />
      ))}
    </svg>
  );
}

// ---------- the canvas ----------

function Canvas({ flow, states, running, models, siteModel, picked, onPick, onShow, onCode }: { onShow: (s: Shown) => void; onCode: (files: CodeFile[]) => void; flow: Flow; states: Record<string, State>; running: boolean; models: ModelInfo[]; siteModel: string; picked: string | null; onPick: (id: string | null, settings?: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 40, y: 120, k: 1 });
  /** A line being drawn from a card to the pointer. */
  const [draw, setDraw] = useState<{ from: string; x: number; y: number; to: string | null } | null>(null);
  /** The card under the pointer: its buttons stand over it. */
  const [over, setOver] = useState<string | null>(null);
  const leaving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const enter = (id: string) => {
    clearTimeout(leaving.current);
    setOver(id);
  };
  // A moment to get from the card to its buttons.
  const leave = () => {
    clearTimeout(leaving.current);
    leaving.current = setTimeout(() => setOver(null), 180);
  };
  useEffect(() => () => clearTimeout(leaving.current), []);
  /** Cards whose words stay open over them: several can be watched at once. */
  const [peeks, setPeeks] = useState<string[]>([]);
  const [held, setHeld] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  const hands = useRef(new Map<number, { x: number; y: number }>());

  const fit = () => {
    const el = box.current;
    const f = currentFlow();
    if (!el || !f) return;
    const all = [{ x: f.tx, y: f.ty }, ...f.agents];
    const x0 = Math.min(...all.map((a) => a.x));
    const y0 = Math.min(...all.map((a) => a.y));
    const w = Math.max(...all.map((a) => a.x)) + CARD.w - x0;
    const h = Math.max(...all.map((a) => a.y)) + CARD.h - y0;
    // Clear of the glass above and below.
    const k = Math.min(1, Math.max(0.35, Math.min((el.clientWidth - 48) / w, (el.clientHeight - 170) / h)));
    setView({ k, x: Math.max(24, (el.clientWidth - w * k) / 2) - x0 * k, y: 80 + Math.max(0, (el.clientHeight - 170 - h * k) / 2) - y0 * k });
  };
  useLayoutEffect(fit, []);

  const zoom = (by: number, cx: number, cy: number) =>
    setView((v) => {
      const k = Math.min(1.6, Math.max(0.3, v.k * by));
      return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k };
    });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // Not passive: the page would scroll or zoom along.
    const wheel = (e: WheelEvent) => {
      if ((e.target as Element).closest("textarea:focus, .cd-peek-talk")) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY / 240), e.clientX - r.left, e.clientY - r.top);
      else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  /** Follows one pointer until it lets go. The distance is in the canvas's own pixels. */
  const follow = (e: React.PointerEvent, move: (dx: number, dy: number, ev: PointerEvent) => void, up?: (moved: boolean, ev: PointerEvent) => void) => {
    const { clientX: x, clientY: y, pointerId } = e;
    let moved = false;
    const on = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!moved && Math.hypot(ev.clientX - x, ev.clientY - y) < 4) return;
      moved = true;
      move(ev.clientX - x, ev.clientY - y, ev);
    };
    const off = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      removeEventListener("pointermove", on);
      removeEventListener("pointerup", off);
      removeEventListener("pointercancel", off);
      up?.(moved, ev);
    };
    addEventListener("pointermove", on);
    addEventListener("pointerup", off);
    addEventListener("pointercancel", off);
  };

  const pan = (e: React.PointerEvent) => {
    if (e.button > 1 || (e.target as Element).closest(".cd-card, .cd-cut, .cd-over")) return;
    const from = view;
    hands.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = box.current!.getBoundingClientRect();
    follow(
      e,
      (dx, dy, ev) => {
        const all = hands.current;
        const other = [...all].find(([id]) => id !== ev.pointerId)?.[1];
        const was = all.get(ev.pointerId)!;
        if (other) {
          // Two fingers: closer or further apart.
          const by = Math.hypot(ev.clientX - other.x, ev.clientY - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y));
          zoom(by, (ev.clientX + other.x) / 2 - r.left, (ev.clientY + other.y) / 2 - r.top);
        } else setView({ ...from, x: from.x + dx, y: from.y + dy });
        all.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      },
      (moved, ev) => {
        hands.current.delete(ev.pointerId);
        if (!moved) onPick(null);
      },
    );
  };
  const drag = (e: React.PointerEvent, id: string) => {
    if (e.button || (e.target as Element).closest("textarea, button.cd-port")) return;
    const at = end(flow, id)!;
    follow(
      e,
      (dx, dy) => {
        setHeld(true);
        // On the grid of the dots behind.
        const x = Math.round((at.x + dx / view.k) / 10) * 10;
        const y = Math.round((at.y + dy / view.k) / 10) * 10;
        if (id === "task") edit(() => ({ tx: x, ty: y }));
        else editAgent(id, { x, y });
      },
      (moved) => {
        setHeld(false);
        if (!moved && id !== "task") onPick(id);
      },
    );
  };
  const pull = (e: React.PointerEvent, from: string) => {
    e.stopPropagation();
    if (e.button) return;
    const r = box.current!.getBoundingClientRect();
    const over = (ev: PointerEvent) => {
      const id = document.elementsFromPoint(ev.clientX, ev.clientY).map((x) => x.closest<HTMLElement>("[data-agent]")?.dataset.agent).find(Boolean) ?? null;
      return id && id !== "task" && !circles(flow.wires, from, id) ? id : null;
    };
    follow(
      e,
      (_dx, _dy, ev) => setDraw({ from, x: (ev.clientX - r.left - view.x) / view.k, y: (ev.clientY - r.top - view.y) / view.k, to: over(ev) }),
      (moved, ev) => {
        setDraw(null);
        const to = moved ? over(ev) : null;
        if (to) join(from, to);
        else if (moved && document.elementsFromPoint(ev.clientX, ev.clientY).some((x) => x.closest("[data-agent]"))) toast.info(tr("That would lead in a circle"));
      },
    );
  };

  const wire = (w: Wire) => {
    const a = end(flow, w.from);
    const b = end(flow, w.to);
    if (!a || !b) return null;
    const [x1, y1, x2, y2] = [a.x + CARD.w, a.y + CARD.h / 2, b.x, b.y + CARD.h / 2];
    const name = (id: string) => (id === "task" ? tr("the task") : flow.agents.find((x) => x.id === id)!.name);
    const is = states[w.to]?.is;
    return (
      <g key={`${w.from}>${w.to}`} className="cd-wire" data-is={is === "run" ? "run" : is === "done" ? "done" : undefined}>
        <path d={curve(x1, y1, x2, y2)} />
        {!running && (
          <foreignObject x={(x1 + x2) / 2 - 13} y={(y1 + y2) / 2 - 13} width={26} height={26}>
            <button type="button" className="cd-cut" aria-label={tr("Cut the line from {0} to {1}", name(w.from), name(w.to))} onClick={() => cut(w)}>
              <IconX size={13} strokeWidth={2.25} />
            </button>
          </foreignObject>
        )}
      </g>
    );
  };

  return (
    <div ref={box} className="cd-canvas" onPointerDown={pan} onKeyDown={(e) => e.key === "Escape" && onPick(null)} style={{ "--x": `${view.x}px`, "--y": `${view.y}px`, "--k": view.k } as React.CSSProperties}>
      <div className="cd-plane">
        <svg className="cd-wires" width="1" height="1">
          {flow.wires.map(wire)}
          {draw && <path className="cd-pull" d={curve(end(flow, draw.from)!.x + CARD.w, end(flow, draw.from)!.y + CARD.h / 2, draw.x, draw.y)} />}
        </svg>
        <div className="cd-card cd-task" data-agent="task" style={{ translate: `${flow.tx}px ${flow.ty}px` }} onPointerDown={(e) => drag(e, "task")}>
          <b>{tr("The task")}</b>
          <textarea value={flow.task} onChange={(e) => edit(() => ({ task: e.target.value.slice(0, 6000) }))} placeholder={tr("What should they make?")} aria-label={tr("The task")} readOnly={running} />
          <button type="button" className="cd-port" data-hard data-pull={draw?.from === "task" || undefined} tabIndex={-1} aria-hidden="true" onPointerDown={(e) => pull(e, "task")} />
        </div>
        {flow.agents.map((a) => {
          const s = states[a.id];
          const m = models.find((x) => x.id === (a.model || prefs.get().model || siteModel));
          return (
            <div
              key={a.id}
              className="cd-card"
              data-agent={a.id}
              data-is={s?.is}
              data-on={picked === a.id}
              data-target={draw?.to === a.id || undefined}
              role="button"
              tabIndex={0}
              aria-label={`${a.name}, ${sayState(s)}`}
              style={{ translate: `${a.x}px ${a.y}px` }}
              onPointerDown={(e) => drag(e, a.id)}
              onPointerEnter={() => enter(a.id)}
              // A card can come to lie under a pointer that was there first.
              onPointerMove={() => over !== a.id && enter(a.id)}
              onPointerLeave={leave}
              onDoubleClick={() => s && onShow({ id: a.id })}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onPick(a.id);
                }
              }}
            >
              <header>
                <AiLogo brand={m?.brand ?? ""} size={15} />
                <b>{a.name}</b>
                <StateMark state={s} />
              </header>
              <p>{s?.text ? (a.makes === "svg" ? (s.is === "done" ? tr("The drawing is ready.") : tr("Drawing")) : plain(s.text.slice(-220))) : s?.thought ? plain(s.thought.slice(-160)) : s?.error || a.role || tr("Say what this one does")}</p>
              <footer>{tr(MAKES.find((x) => x.value === a.makes)!.label)}{a.think ? tr(", thinks first") : ""}</footer>
              <button type="button" className="cd-port" data-hard data-pull={draw?.from === a.id || undefined} tabIndex={-1} aria-hidden="true" onPointerDown={(e) => pull(e, a.id)} />
            </div>
          );
        })}
      </div>
      {!held &&
        !draw &&
        size.h > 0 &&
        flow.agents.map((a) => {
          const s = states[a.id];
          const peek = Boolean(s) && peeks.includes(a.id);
          const bar = over === a.id || (picked === a.id && !over);
          if (!peek && !bar) return null;
          const made = s?.text ? filesOf(flow, states, a.id) : [];
          const top = view.y + a.y * view.k;
          const end = top + CARD.h * view.k;
          // Over the card if there is room under the glass at the top, else under it.
          const above = top - 70;
          const under = size.h - end - 10;
          const up = above >= (peek ? 250 : 52) || above >= under;
          const half = Math.min(peek ? 190 : 130, size.w / 2 - 8);
          const mid = Math.min(size.w - half - 8, Math.max(half + 8, view.x + (a.x + CARD.w / 2) * view.k));
          return (
            <div
              key={a.id}
              className="cd-over"
              data-up={up}
              style={{ left: mid, width: peek ? half * 2 : undefined, "--room": `${Math.max(170, Math.min(340, (up ? above : under) - 56))}px`, [up ? "bottom" : "top"]: up ? size.h - top : end } as React.CSSProperties}
              onPointerEnter={() => enter(a.id)}
              onPointerLeave={leave}
            >
              {peek && (
                <div className="cd-peek" role="region" aria-label={tr("What {0} writes", a.name)}>
                  <header>
                    <b>{a.name}</b>
                    <StateMark state={s} />
                    <button type="button" className="icon-btn" aria-label={tr("Close")} onClick={() => setPeeks((all) => all.filter((x) => x !== a.id))}>
                      <IconX size={15} strokeWidth={2} />
                    </button>
                  </header>
                  <Follow live={s?.is === "run"} className="cd-peek-talk">
                    <Talk state={s} onOpen={(path) => onShow({ id: a.id, path })} />
                  </Follow>
                </div>
              )}
              {bar && (
                <div className="cd-acts" role="toolbar" aria-label={a.name}>
                  {s && (
                    <button type="button" className="icon-btn" aria-label={peek ? tr("Hide what it writes") : tr("What it writes")} aria-pressed={peek} onClick={() => setPeeks((all) => (peek ? all.filter((x) => x !== a.id) : [...all, a.id]))}>
                      <IconEye size={17} strokeWidth={1.75} />
                    </button>
                  )}
                  {s && (
                    <button type="button" className="icon-btn" aria-label={tr("Enlarge")} onClick={() => onShow({ id: a.id })}>
                      <IconMaximize size={17} strokeWidth={1.75} />
                    </button>
                  )}
                  {shows(made) && (
                    <button type="button" className="icon-btn" aria-label={a.makes === "svg" ? tr("See the drawing") : tr("See the page")} onClick={() => onShow({ id: a.id, page: true })}>
                      <IconAppWindow size={17} strokeWidth={1.75} />
                    </button>
                  )}
                  {made.length > 0 && s?.is === "done" && (
                    <button type="button" className="icon-btn" aria-label={tr("Open in Code")} onClick={() => onCode(made)}>
                      <IconArrowRight size={17} strokeWidth={1.75} />
                    </button>
                  )}
                  <button type="button" className="icon-btn" aria-label={tr("Run from here")} disabled={running} onClick={() => void runFlow(siteModel, a.id)}>
                    <IconRotate size={17} strokeWidth={1.75} />
                  </button>
                  <button type="button" className="icon-btn" aria-label={tr("Change this agent")} onClick={() => onPick(a.id, true)}>
                    <IconPencil size={17} strokeWidth={1.75} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      <button type="button" className="icon-btn cd-fit" aria-label={tr("Show everything")} title={tr("Show everything")} onClick={fit}>
        <IconMaximize size={16} strokeWidth={1.75} />
      </button>
    </div>
  );
}

/** The end of an answer in a card: its marks would only be noise there. */
const plain = (t: string) => t.replace(/[*#`>]+/g, "");

// ---------- one agent ----------

function Side({ flow, agent: a, state, busy, models, siteModel, change, onShow, onClose }: { change: boolean; onShow: (s: Shown) => void; flow: Flow; agent: Agent; state?: State; busy: boolean; models: ModelInfo[]; siteModel: string; onClose: () => void }) {
  const [tab, setTab] = useState<"is" | "out">(change ? "is" : state?.text || state?.is === "run" || state?.is === "fail" ? "out" : "is");
  const p = prefs.use();
  const model = a.model || p.model || siteModel;
  const from = flow.wires.filter((w) => w.to === a.id).map((w) => w.from);
  const drop = () => {
    const card = () => document.querySelector(`[data-agent="${a.id}"]`);
    let back = () => {};
    onClose();
    void vanish(card(), () => (back = removeAgent(a.id) as () => void), { fold: "none" });
    toast.info(tr("{0} removed", a.name), {
      undo: () => {
        back();
        appearSoon(card, "none");
      },
    });
  };
  return (
    <aside className="cd-side" aria-label={a.name}>
      <Kropla rim={18} bend={18} blur={6} />
      <header>
        <Seg
          label={tr("Show")}
          value={tab}
          onChange={setTab}
          options={[
            { value: "is", label: tr("Agent") },
            { value: "out", label: tr("Result"), disabled: state?.is !== "run" && !state?.text && !state?.thought && !state?.error },
          ]}
        />
        <span className="cd-bar-end">
          {state && (
            <button type="button" className="icon-btn" aria-label={tr("Enlarge")} onClick={() => onShow({ id: a.id })}>
              <IconMaximize size={16} strokeWidth={1.75} />
            </button>
          )}
          <button type="button" className="icon-btn" aria-label={tr("Close")} onClick={onClose}>
            <IconX size={17} strokeWidth={2} />
          </button>
        </span>
      </header>
      {tab === "out" && state ? (
        <Follow live={state.is === "run"} className="cd-side-body">
          <Talk state={state} onOpen={(path) => onShow({ id: a.id, path })} />
          {state.is !== "run" && (
            <footer className="cd-side-end">
              {shows(filesOf(flow, { ...flows.get().states, [a.id]: state }, a.id)) && (
                <button type="button" className="btn btn-light" onClick={() => onShow({ id: a.id, page: true })}>
                  <IconAppWindow size={15} strokeWidth={1.75} /> {a.makes === "svg" ? tr("See the drawing") : tr("See the page")}
                </button>
              )}
              {state.text && (
                <CopyButton text={state.text} className="btn btn-outline" size={15}>
                  {tr("Copy")}
                </CopyButton>
              )}
              <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void runFlow(siteModel, a.id)}>
                <IconRotate size={15} strokeWidth={1.75} /> {tr("Run from here")}
              </button>
            </footer>
          )}
        </Follow>
      ) : (
        <div className="cd-side-body" inert={busy}>
          <label>
            {tr("Name")}
            <input className="field" value={a.name} maxLength={40} onChange={(e) => editAgent(a.id, { name: e.target.value })} />
          </label>
          <label>
            {tr("What it does")}
            <textarea className="field" rows={6} value={a.role} maxLength={3000} onChange={(e) => editAgent(a.id, { role: e.target.value })} placeholder={tr("You read the plan and…")} />
          </label>
          <div className="cd-set">
            <span>{tr("Hands on")}</span>
            <Seg label={tr("Hands on")} value={a.makes} options={said(MAKES)} onChange={(makes) => editAgent(a.id, { makes })} />
          </div>
          <div className="cd-set">
            <span>{tr("Model")}</span>
            <ModelPick models={models} value={model} onChange={(id) => editAgent(a.id, { model: id })} />
          </div>
          {models.find((m) => m.id === model)?.thinking && (
            <button type="button" role="switch" aria-checked={a.think} className="cd-set" onClick={() => editAgent(a.id, { think: !a.think })}>
              <span>{tr("Thinks before it answers")}</span>
              <Switch on={a.think} />
            </button>
          )}
          <fieldset>
            <legend>{tr("Gets the results of")}</legend>
            {[{ id: "task", name: tr("The task only") }, ...flow.agents.filter((x) => x.id !== a.id)].map((x) => {
              const on = from.includes(x.id);
              const no = !on && x.id !== "task" && circles(flow.wires, x.id, a.id);
              if (no) return null;
              return (
                <label key={x.id} className="cd-check">
                  <input type="checkbox" checked={on} onChange={() => (on ? cut({ from: x.id, to: a.id }) : join(x.id, a.id))} /> {x.name}
                </label>
              );
            })}
          </fieldset>
          <footer className="cd-side-end">
            <button type="button" className="btn btn-outline" onClick={drop}>
              <BinMark size={15} /> {tr("Remove")}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => void runFlow(siteModel, a.id)}>
              <IconPlayerPlayFilled size={12} /> {tr("Run from here")}
            </button>
          </footer>
        </div>
      )}
    </aside>
  );
}
