"use client";

import { useState } from "react";
import { IconAlertTriangle, IconChevronDown, IconTrash } from "@/components/keyline";
import { sofar } from "@/lib/markdown";
import { folderName, isFile, pictureAddress, readAnswer, type Done, type FilePart } from "@/lib/code/project";
import { diff } from "@/lib/code/diff";
import Diff from "./Diff";
import FileIcon from "./FileIcon";
import Md from "./Md";
import { Sight } from "./Checks";
import Plan, { type Test } from "./Plan";
import type { View } from "@/lib/code/shared";
import { many, say, tr } from "@/lib/code/i18n";

/** Opens a file, at a line of it. */
type Open = (path: string, line?: number) => void;

const lines = (s: string) => (s ? s.replace(/\n$/, "").split("\n").length : 0);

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

const Count = ({ plus, minus }: { plus: number; minus: number }) => (
  <span className="cd-count">
    <ins>+{plus}</ins>
    <del>−{minus}</del>
  </span>
);

/** A folder that stands open while its files are shown. A new `count` drops another sheet into it. */
function FolderFace({ open, count }: { open: boolean; count: number }) {
  return (
    <span className="cd-folder-face" data-open={open} aria-hidden="true">
      <svg viewBox="0 0 48 38">
        <path d="M2 7a4 4 0 0 1 4-4h10.5a4 4 0 0 1 2.9 1.2L22 7h20a4 4 0 0 1 4 4v20a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5z" />
      </svg>
      {count > 0 && <i key={count} />}
      <b />
    </span>
  );
}

/** The folder an answer works in, with every file it writes there. */
function Folder({ name, files, live, shown, onOpen }: { name: string; files: { part: FilePart; done?: Done }[]; live?: boolean; shown: boolean; onOpen?: Open }) {
  /** null: nobody pressed it yet. */
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = files.length > 0 && (chosen ?? shown);
  const did = (f: (typeof files)[number]) => f.done?.act ?? (f.part.kind === "delete" ? "deleted" : f.part.kind === "edit" ? "changed" : "new");
  const count = (act: Done["act"]) => files.filter((f) => did(f) === act).length;
  const fresh = count("new");
  /** All that changed in files that were there before. */
  const sum = files.reduce((n, { done: d }) => (d?.act === "changed" && !live ? { plus: n.plus + d.plus, minus: n.minus + d.minus } : n), { plus: 0, minus: 0 });
  const said = live
    ? files.length
      ? tr("{0} so far", many(files.length, "file"))
      : tr("Making the folder")
    : fresh === files.length
      ? [many(fresh, "file"), many(files.reduce((n, f) => n + (f.part.kind === "file" ? lines(f.part.text) : 0), 0), "line")].join(", ")
      : files.length === 1 && files[0].done?.act !== "missed" && files[0].done?.act !== "same"
        ? { new: tr("1 file, new"), changed: tr("1 file changed"), deleted: tr("1 file deleted"), same: "", missed: "" }[did(files[0])]
        : [fresh && tr("{0} new", fresh), count("changed") && tr("{0} changed", count("changed")), count("deleted") && tr("{0} deleted", count("deleted")), count("same") && tr("{0} as before", count("same")), count("missed") && tr("{0} not changed", count("missed"))].filter(Boolean).join(", ");
  return (
    <div className="cd-folder" data-live={live || undefined}>
      <button type="button" className="cd-folder-top" aria-expanded={open} disabled={!files.length} onClick={() => setChosen(!open)}>
        <FolderFace open={open || Boolean(live)} count={files.length} />
        <span className="cd-folder-words">
          <b>{name}</b>
          <span>{said}</span>
        </span>
        {sum.plus + sum.minus > 0 && <Count {...sum} />}
        <IconChevronDown size={15} />
      </button>
      {open && (
        <ul>
          {files.map((f, i) => (
            <li key={i}>
              <FileCard part={f.part} done={f.done} onOpen={onOpen} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** An answer: its words, and one folder with all its files, where the first of them stands. */
export function Answer({ text, views, done, live, folder, shown = true, test, onOpen }: { text: string; /** The pictures it took, in the order they stand in it. */ views?: View[]; done?: Done[]; live?: boolean; /** What the project's folder is called. */ folder?: string; /** The folder shows its files from the start. */ shown?: boolean; /** How the test of it stands: the last step of its plan. */ test?: Test; onOpen?: Open }) {
  const parts = readAnswer(text);
  const left = [...(done ?? [])];
  const files = parts.filter(isFile).map((p) => {
    const at = left.findIndex((d) => d.path === p.path);
    return { part: live || p.kind === "delete" ? p : { ...p, open: false }, done: at >= 0 ? left.splice(at, 1)[0] : undefined };
  });
  const said = parts.findLast((p) => p.kind === "folder")?.name;
  const guess = () => folderName(files.flatMap(({ part: p }) => (p.kind === "file" ? [p] : [])));
  const name = live ? said || folder || guess() || tr("New folder") : folder || said || guess() || "project";
  const first = parts.findIndex((p) => p.kind === "folder" || isFile(p));
  const looks = parts.filter((p) => p.kind === "look");
  // The test it asks for is the last step from the moment it does.
  const last = test ?? (live && parts.some((p) => p.kind === "test") ? "wait" : undefined);
  return (
    <div className="cd-answer">
      {parts.map((p, i) =>
        p.kind === "text" ? <Md key={i} text={live && i === parts.length - 1 ? sofar(p.text) : p.text} className="kroak-reply" /> : p.kind === "plan" ? <Plan key={i} steps={p.steps} files={files.map((f) => f.part)} begun={parts.slice(i + 1).some(isFile)} live={live} test={last} onOpen={onOpen} /> : p.kind === "look" ? <Sight key={i} view={views?.[looks.indexOf(p)]} live={live} /> : i === first && (files.length > 0 || live) ? <Folder key="folder" name={name} files={files} live={live} shown={shown} onOpen={onOpen} /> : null,
      )}
    </div>
  );
}
