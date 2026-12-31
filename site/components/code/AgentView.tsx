"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { IconAlertCircle, IconAppWindow, IconArrowRight, IconCheck, IconCodeXml, IconDownload, IconMessage, IconX } from "@/components/keyline";
import Seg from "@/components/kropla/Seg";
import { CopyButton } from "@/components/ui/Feedback";
import { filesOf, type Flow, type State } from "@/lib/code/flows";
import { download, fileName, isPicture, zip } from "@/lib/code/project";
import { shows, siteOf } from "@/lib/code/site";
import type { CodeFile } from "@/lib/code/shared";
import { Answer } from "./Answer";
import { Details, Thought } from "./Thought";
import { Working } from "./bits";
import Busy from "./Busy";
import Device, { DeviceMenu } from "./Device";
import FileView from "./FileView";
import Preview from "./Preview";
import { Face } from "./Project";
import Steps from "./Steps";
import { many, say, tr } from "@/lib/code/i18n";

// What an agent does, to look at: its words as they come, the page as it grows, and the window that shows both.

const WORDS = { wait: "waiting", run: "working", done: "done", fail: "failed", skip: "left out" } as const;
export const sayState = (s?: State) => (s ? tr(WORDS[s.is]) : tr("not run yet"));
export function StateMark({ state }: { state?: State }) {
  if (!state) return null;
  return (
    <span className="cd-is" data-is={state.is}>
      {state.is === "run" ? <Working /> : state.is === "done" ? <IconCheck size={14} strokeWidth={2.5} /> : state.is === "fail" ? <IconAlertCircle size={14} strokeWidth={2} /> : tr(WORDS[state.is])}
    </span>
  );
}

/** Everything one agent thought and wrote, live while it writes. */
export function Talk({ state, onOpen }: { state?: State; onOpen?: (path: string) => void }) {
  if (!state || state.is === "wait" || state.is === "skip") return <p className="cd-quiet">{!state ? tr("It hasn’t run yet.") : state.is === "wait" ? tr("It waits for the agents before it.") : tr("Left out, because an agent before it failed.")}</p>;
  return (
    <>
      {(state.is === "run" ? state.text : state.thought || state.asked?.length) && (
        <div className="cd-agent-line">
          <Thought text={state.thought} ms={state.ms} think={state.think} asked={state.asked} model={state.model} />
          {state.is !== "run" && <Details asked={state.asked} model={state.model} />}
        </div>
      )}
      {state.error && (
        <p className="cd-error" role="alert">
          <IconAlertCircle size={16} /> {say(state.error)}
        </p>
      )}
      {state.details && (
        <CopyButton text={state.details} className="btn btn-outline" copied={tr("Copied")} size={15}>
          {tr("Copy the details for support")}
        </CopyButton>
      )}
      {state.steps && state.steps.length > 0 && <Steps list={state.steps} />}
      {state.text && <Answer text={state.text} live={state.is === "run"} onOpen={onOpen} />}
      {state.is === "done" && state.cut && <p className="cd-quiet">{tr("It ran out of room, so the end may be missing.")}</p>}
      {state.is === "run" && <Busy {...state} since={state.since ?? 0} first={tr("Reading the task")} thinks />}
    </>
  );
}

/** A box that stays at its end while words come in, until somebody scrolls up in it. */
export function Follow({ live, className, children }: { live: boolean; className: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const inside = useRef<HTMLDivElement>(null);
  const stick = useRef(live);
  useEffect(() => {
    const el = box.current;
    if (!live || !el || !inside.current) return;
    const down = () => {
      if (stick.current) el.scrollTop = el.scrollHeight;
    };
    down();
    const seen = new ResizeObserver(down);
    seen.observe(inside.current);
    return () => seen.disconnect();
  }, [live]);
  return (
    <div
      ref={box}
      className={className}
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
      }}
    >
      <div ref={inside} className="cd-follow">
        {children}
      </div>
    </div>
  );
}

const same = (a: CodeFile[], b: CodeFile[]) => a.length === b.length && a.every((f, i) => f.path === b[i].path && f.text === b[i].text);

/** The page, also half written: the next state loads behind the one on show and takes its place once it is there. */
function LivePage({ files, live, title }: { files: CodeFile[]; live: boolean; title: string }) {
  const [shots, setShots] = useState([{ n: 0, files }]);
  const latest = useRef(files);
  useEffect(() => {
    latest.current = files;
  });
  const whole = live ? null : files;
  useEffect(() => {
    const put = () =>
      setShots((s) => {
        const last = s[s.length - 1];
        return same(last.files, latest.current) ? s : [s[0], { n: last.n + 1, files: latest.current }];
      });
    if (whole) {
      const t = setTimeout(put, 0);
      return () => clearTimeout(t);
    }
    const t = setInterval(put, 1500);
    return () => clearInterval(t);
  }, [whole]);
  return shots.map((s, i) => <Preview key={s.n} files={s.files} title={title} still={i > 0} className={i ? "cd-next-page" : undefined} onLoad={() => setShots((all) => all.filter((x) => x.n >= s.n))} />);
}

export type Shown = { /** An agent, or "all" for what the whole team made. */ id: string; /** Only the page, without the conversation. */ page?: boolean; path?: string };

/** The window over the canvas: the agents along the top, what one says on the left, what it makes on the right. */
export function Window({ flow, states, running, shown, onShow, onCode, onClose }: { flow: Flow; states: Record<string, State>; running: boolean; shown: Shown; onShow: (s: Shown) => void; onCode: (files: CodeFile[]) => void; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<"page" | "code" | null>(shown.path && !/\.(html|svg)$/.test(shown.path) ? "code" : null);
  const [path, setPath] = useState(shown.path ?? "");
  const [turned, setTurned] = useState(false);
  useEffect(() => box.current?.showModal(), []);

  const all = useMemo(() => (running ? [] : filesOf(flow, states)), [flow, states, running]);
  const agent = flow.agents.find((a) => a.id === shown.id);
  const state = agent && states[agent.id];
  const live = state?.is === "run";
  const files = useMemo(() => (agent ? filesOf(flow, states, agent.id) : all), [agent, flow, states, all]);
  // A project of modules runs once it is whole; plain pages show while they are written.
  const canShow = shows(files) && !(live && siteOf(files));
  const now = canShow ? (view ?? "page") : "code";
  const file = files.find((f) => f.path === path) ?? files[0];
  const talks = Boolean(agent) && !(shown.page && files.length);
  const go = (next: Shown) => {
    setView(null);
    setPath("");
    onShow({ ...next, page: next.id === "all" ? true : shown.id === "all" ? false : shown.page });
  };
  const open = (to: string) => {
    setPath(to);
    setView(/\.(html|svg)$/.test(to) ? "page" : "code");
    // Pressed in the conversation, so it stays.
  };
  const folder = fileName(flow.name);
  const title = agent ? agent.name : flow.name;

  return (
    <dialog ref={box} className="cd-sheet-window cd-show" aria-label={title} onClose={onClose} onClick={(e) => e.target === e.currentTarget && box.current?.close()}>
      <div className="cd-show-in">
        <header>
          <nav aria-label={tr("Agents")}>
            {all.length > 0 && (
              <button type="button" className="cd-talk-tab" aria-current={shown.id === "all" || undefined} onClick={() => go({ id: "all" })}>
                {tr("Everything together")}
              </button>
            )}
            {flow.agents.map((a) => (
              <button key={a.id} type="button" className="cd-talk-tab" aria-current={a.id === shown.id || undefined} onClick={() => go({ id: a.id })}>
                {a.name}
                {(states[a.id]?.is === "run" || states[a.id]?.is === "fail") && <StateMark state={states[a.id]} />}
              </button>
            ))}
          </nav>
          <button type="button" className="icon-btn" aria-label={tr("Close")} onClick={() => box.current?.close()}>
            <IconX size={18} strokeWidth={2} />
          </button>
        </header>
        <div className="cd-show-body" data-talk={talks} data-files={files.length > 0}>
          {talks && (
            <Follow key={shown.id} live={live} className="cd-show-talk">
              <Talk state={state} onOpen={open} />
            </Follow>
          )}
          {files.length > 0 && (
            <section className="cd-show-made" aria-label={tr("What it made")}>
              <div className="cd-bar">
                <Seg
                  label={tr("View")}
                  value={now}
                  onChange={setView}
                  options={[
                    { value: "page", label: <Face icon={IconAppWindow} name={tr("Page")} />, disabled: !canShow },
                    { value: "code", label: <Face icon={IconCodeXml} name={tr("Code")} /> },
                  ]}
                />
                <span className="cd-bar-end">
                  {agent && (
                    <button type="button" className="icon-btn" aria-label={tr("What it wrote")} aria-pressed={talks} onClick={() => onShow({ ...shown, page: talks })}>
                      <IconMessage size={16} strokeWidth={1.75} />
                    </button>
                  )}
                  {now === "page" && <DeviceMenu turned={turned} onTurn={setTurned} onFull={() => void stage.current?.requestFullscreen().catch(() => {})} />}
                  {!live && (
                    <>
                      <button type="button" className="icon-btn" aria-label={files.length > 1 ? tr("Download {0}", many(files.length, "file")) : tr("Download {0}", files[0].path)} onClick={() => (files.length > 1 ? download(zip(files, folder), `${folder}.zip`) : download(isPicture(files[0]) ? files[0].text : new Blob([files[0].text]), files[0].path.split("/").pop()!))}>
                        <IconDownload size={16} strokeWidth={1.75} />
                      </button>
                      <button type="button" className="btn btn-light" onClick={() => onCode(files)}>
                        <IconArrowRight size={16} strokeWidth={1.75} /> {tr("Open in Code")}
                      </button>
                    </>
                  )}
                </span>
              </div>
              {now === "page" ? (
                <div ref={stage} className="cd-page">
                  <Device turned={turned}>
                    <div className="cd-shots">
                      <LivePage key={shown.id} files={files} live={live} title={tr("{0}, running", title)} />
                    </div>
                  </Device>
                </div>
              ) : (
                <FileView folder={folder} files={files} file={file} writing={live ? files.at(-1)?.path : null} onPick={(to) => {
                    setPath(to);
                    setView("code");
                  }} />
              )}
            </section>
          )}
        </div>
      </div>
    </dialog>
  );
}
