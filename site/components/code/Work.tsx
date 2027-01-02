"use client";

import { useState } from "react";
import { IconAlertTriangle, IconChevronDown, IconChevronRight, IconTrash } from "@/components/keyline";
import { diff } from "@/lib/code/diff";
import { locale, many, say, tr, type Thing } from "@/lib/code/i18n";
import { pictureAddress, type Done, type FilePart, type Part } from "@/lib/code/project";
import type { Step, View } from "@/lib/code/shared";
import { Shots, Sight } from "./Checks";
import Diff from "./Diff";
import FileIcon from "./FileIcon";
import { StepRow } from "./Steps";

// What an answer did between two pieces of its words: one quiet line that says it all in short, and folds out to every
// command, question, file and picture behind it, strung on a line. While it is at it, the newest of them stand there by
// themselves and fold into that line once it goes on with words.

/** Opens a file, at a line of it. */
export type Open = (path: string, line?: number) => void;
export type Item = { kind: "step"; step: Step } | { kind: "file"; part: FilePart; done?: Done } | { kind: "look"; part: Part & { kind: "look" }; view?: View };

const lines = (s: string) => (s ? s.replace(/\n$/, "").split("\n").length : 0);
const over = (x: Item) => (x.kind === "step" ? x.step.is !== "run" : x.kind === "file" ? x.part.kind === "delete" || !x.part.open : Boolean(x.view && x.view.is !== "run"));
const failed = (x: Item) => (x.kind === "step" ? x.step.is === "failed" : x.kind === "file" ? x.done?.act === "missed" : false);
const upper = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);

/** "Created 2 files, ran 3 commands, asked GitHub", in the order of how much it changes. */
function sum(all: Item[], live?: boolean): string {
  const files = { made: new Set<string>(), wrote: new Set<string>(), changed: new Set<string>(), gone: new Set<string>(), read: new Set<string>() };
  const n = { run: 0, list: 0, find: 0, open: 0, save: 0, look: 0 };
  const asked = new Map<string, number>();
  for (const x of all) {
    if (x.kind === "look") n.look++;
    else if (x.kind === "file") {
      const { part: p, done } = x;
      if (done?.act === "same") continue;
      const to = p.kind === "delete" ? files.gone : p.kind === "edit" || done?.act === "changed" || done?.act === "missed" ? files.changed : live ? files.wrote : files.made;
      to.add(p.path);
    } else {
      const { does, say: what, server } = x.step;
      if (!does) asked.set(server, (asked.get(server) ?? 0) + 1);
      else if (does === "read") files.read.add(what);
      else if (does === "write") files.wrote.add(what);
      else if (does === "edit") files.changed.add(what);
      else n[does]++;
    }
  }
  const of = (count: number, one: string, more: string, thing: Thing) => (count === 1 ? tr(one) : count ? tr(more, many(count, thing)) : "");
  return [
    of(files.made.size, "created a file", "created {0}", "file"),
    of(files.wrote.size, "wrote a file", "wrote {0}", "file"),
    of(files.changed.size, "edited a file", "edited {0}", "file"),
    of(files.gone.size, "deleted a file", "deleted {0}", "file"),
    of(n.run, "ran a command", "ran {0}", "command"),
    of(files.read.size, "read a file", "read {0}", "file"),
    of(n.list, "looked into a folder", "looked into {0}", "folder"),
    of(n.find, "searched the files", "searched the files {0}", "time"),
    n.save && tr("laid the project on the disk"),
    of(n.open, "opened something", "opened something {0}", "time"),
    ...[...asked].map(([who, times]) => (times === 1 ? tr("asked {0}", who) : tr("asked {0} {1}", who, many(times, "time")))),
    of(n.look, "looked at the page", "looked at the page {0}", "time"),
  ]
    .filter(Boolean)
    .join(", ");
}

/** Lines that came and went, all together. While it writes, what a file replaces isn't known yet. */
function count(all: Item[], live?: boolean) {
  const n = { plus: 0, minus: 0 };
  for (const x of all) {
    if (failed(x)) continue;
    const { plus = 0, minus = 0 } =
      x.kind === "step" ? x.step : x.kind === "look" || live ? {} : x.done?.act === "changed" ? x.done : x.part.kind === "file" && x.done?.act !== "same" ? { plus: lines(x.part.text) } : {};
    n.plus += plus;
    n.minus += minus;
  }
  return n;
}

/** How many of the newest stand there while it works. */
const TAIL = 4;

export default function Work({ items, folder, live, now = false, onOpen }: { items: Item[]; /** The project's folder, for the files. */ folder?: string; live?: boolean; /** It is at this right now. */ now?: boolean; onOpen?: Open }) {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? now;
  /** Drawn from the first time it is opened, so that it can also fold back. */
  const [seen, setSeen] = useState(open);
  if (open && !seen) setSeen(true);
  // What was broken off in the middle never came to an end.
  const all = items
    .map((x): Item => (!live && x.kind === "step" && x.step.is === "run" ? { ...x, step: { ...x.step, is: "failed", got: tr("Stopped before an answer came.") } } : x))
    .filter((x) => x.kind !== "look" || live || x.view?.shot || x.view?.film);
  const done = all.filter(over);
  // Before the first of them is over, the line under the answer says what it is at.
  if (!done.length) return null;
  const said = sum(done, live);
  const bad = done.filter(failed).length;
  const n = count(done, live);
  const shots = done.flatMap((x) => (x.kind === "look" ? (x.view?.film ?? x.view?.shot ?? []) : []));
  const files = all.some((x) => x.kind === "file");
  // By itself it shows what is over: what it is at stands in the line below, next to the lights.
  const tail = chosen === null;
  const from = tail ? Math.max(0, done.length - TAIL) : 0;
  const rows = tail ? done.slice(from) : all;
  return (
    <div className="cd-work" data-open={open}>
      <div className="cd-work-line">
        <button
          type="button"
          aria-expanded={open}
          // The first press on the newest few brings all of them.
          onClick={() => setChosen(chosen === null && now && from > 0 ? true : !open)}
        >
          <span>
            {said ? upper(said) : tr("Nothing changed")}
            {bad > 0 && (
              <>
                {", "}
                <em>{tr("{0} failed", bad)}</em>
              </>
            )}
          </span>
          {n.plus + n.minus > 0 && <Count {...n} />}
          <IconChevronRight className="cd-turn" size={14} />
        </button>
        {shots.length > 0 && <Shots list={shots} />}
      </div>
      <div className="collapse-y" data-open={open} inert={!open}>
        <div>
          {seen && (
            <div className="cd-work-all">
              {files && folder && !tail && (
                <p className="cd-work-folder">
                  <FolderFace open={open} /> {folder}
                </p>
              )}
              <ul className="cd-steps" data-cut={from > 0 || undefined}>
                {rows.map((x) => (x.kind === "step" ? <StepRow key={x.step.id} s={x.step} /> : <li key={all.indexOf(x)}>{x.kind === "file" ? <FileCard part={x.part} done={x.done} onOpen={onOpen} /> : <Sight view={x.view} live={live} />}</li>))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** A folder that opens with the list under it. */
function FolderFace({ open }: { open: boolean }) {
  return (
    <span className="cd-folder-face" data-open={open} aria-hidden="true">
      <svg viewBox="0 0 48 38">
        <path d="M2 7a4 4 0 0 1 4-4h10.5a4 4 0 0 1 2.9 1.2L22 7h20a4 4 0 0 1 4 4v20a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5z" />
      </svg>
      <i />
      <b />
    </span>
  );
}

const Count = ({ plus, minus }: { plus: number; minus: number }) => (
  <span className="cd-count">
    {plus > 0 && <ins>+{plus.toLocaleString(locale())}</ins>}
    {minus > 0 && <del>−{minus.toLocaleString(locale())}</del>}
  </span>
);

function FileCard({ part, done, onOpen }: { part: FilePart; done?: Done; onOpen?: Open }) {
  const open = part.kind !== "delete" && part.open;
  const art = part.kind === "file" && !open && part.path.endsWith(".svg") ? pictureAddress(part) : null;
  const said = open
    ? part.kind === "file"
      ? tr("Writing, {0}", many(lines(part.text), "line"))
      : tr("Changing")
    : done?.act === "missed"
      ? (done.note ? say(done.note) : tr("Didn’t find its place"))
      : part.kind === "delete"
        ? tr("Deleted")
        : part.kind === "file" && done?.act !== "changed"
          ? many(lines(part.text), "line")
          : tr("Changed");
  const [seen, setSeen] = useState(false);
  const changed = !open && done?.act === "changed" && done.plus + done.minus > 0 ? done : null;
  // Answers from before the lines were kept: what they asked to change, without its place in the file.
  const rows = () => changed?.rows ?? (part.kind === "edit" ? part.changes.flatMap((c) => diff(c.find, c.replace).rows.map(([s, , , t]): [typeof s, number, number, string] => [s, 0, 0, t])) : []);
  const card = (
    <button type="button" className="cd-file" data-open={open} data-bad={(!open && done?.act === "missed") || undefined} disabled={part.kind === "delete" || !onOpen} onClick={() => onOpen?.(part.path)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- drawn here, from the answer itself */}
      <span className="cd-file-face">{art ? <img src={art} alt="" /> : done?.act === "missed" ? <IconAlertTriangle size={17} /> : part.kind === "delete" ? <IconTrash size={17} /> : <FileIcon path={part.path} size={19} />}</span>
      <span className="cd-file-words">
        <b>{part.path}</b>
        <span>
          {said}
          {done?.act === "changed" && done.note && `. ${say(done.note)}`}
        </span>
      </span>
    </button>
  );
  if (!changed) return card;
  const [has, count] = [changed.rows?.length || part.kind === "edit", <Count key="n" plus={changed.plus} minus={changed.minus} />];
  return (
    <>
      <div className="cd-file-row">
        {card}
        {has ? (
          <button type="button" className="cd-lines" aria-expanded={seen} aria-label={seen ? tr("{0} lines added, {1} removed in {2}. Hide them", changed.plus, changed.minus, part.path) : tr("{0} lines added, {1} removed in {2}. Show them", changed.plus, changed.minus, part.path)} title={seen ? tr("Hide the lines") : tr("Show the lines")} onClick={() => setSeen(!seen)}>
            {count}
            <IconChevronDown size={14} />
          </button>
        ) : (
          <span className="cd-lines">{count}</span>
        )}
      </div>
      {has && (
        <div className="collapse-y" data-open={seen} inert={!seen}>
          <div>{seen && <Diff rows={rows()} more={changed.more} onLine={onOpen && ((n) => onOpen(part.path, n))} />}</div>
        </div>
      )}
    </>
  );
}
