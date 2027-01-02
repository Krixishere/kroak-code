"use client";

import { sofar } from "@/lib/markdown";
import { folderName, isFile, weave, type Done, type Part } from "@/lib/code/project";
import { tr } from "@/lib/code/i18n";
import type { Step, View } from "@/lib/code/shared";
import Md from "./Md";
import Plan, { type Test } from "./Plan";
import Work, { type Item, type Open } from "./Work";

/** An answer in the order it came: its words, and between them one line for all it did there. */
export function Answer({ text, steps, views, done, live, folder, test, onOpen }: { text: string; /** What it looked up and did, with its place in the text. */ steps?: Step[]; /** The pictures it took, in the order they stand in it. */ views?: View[]; done?: Done[]; live?: boolean; /** What the project's folder is called. */ folder?: string; /** How the test of it stands: the last step of its plan. */ test?: Test; onOpen?: Open }) {
  const parts = weave(text, steps);
  const left = [...(done ?? [])];
  const files = parts.filter((p): p is Part => p.kind !== "step").filter(isFile);
  const name = live ? parts.findLast((p) => p.kind === "folder")?.name || folder || tr("New folder") : folder || parts.findLast((p) => p.kind === "folder")?.name || folderName(files.filter((p) => p.kind === "file")) || "project";
  // The test it asks for is the last step from the moment it does.
  const last = test ?? (live && parts.some((p) => p.kind === "test") ? "wait" : undefined);
  let looks = 0;
  const rows: ({ kind: "text"; text: string } | (Part & { kind: "plan"; begun: boolean }) | { kind: "work"; items: Item[] })[] = [];
  parts.forEach((p, i) => {
    if (p.kind === "text") return rows.push(p);
    if (p.kind === "plan") return rows.push({ ...p, begun: parts.slice(i + 1).some((x) => x.kind !== "step" && isFile(x)) });
    // Neither shows by itself: a folder is what the files stand in, and the test comes after the answer.
    if (p.kind === "folder" || p.kind === "test") return;
    let row = rows.at(-1);
    if (row?.kind !== "work") rows.push((row = { kind: "work", items: [] }));
    if (p.kind === "step") row.items.push(p);
    else if (p.kind === "look") row.items.push({ kind: "look", part: p, view: views?.[looks++] });
    else {
      const at = left.findIndex((d) => d.path === p.path);
      row.items.push({ kind: "file", part: live || p.kind === "delete" ? p : { ...p, open: false }, done: at >= 0 ? left.splice(at, 1)[0] : undefined });
    }
  });
  return (
    <div className="cd-answer">
      {rows.map((r, i) =>
        r.kind === "text" ? <Md key={i} text={live && i === rows.length - 1 ? sofar(r.text) : r.text} className="kroak-reply" /> : r.kind === "plan" ? <Plan key={i} steps={r.steps} files={files} begun={r.begun} live={live} test={last} onOpen={onOpen} /> : <Work key={i} items={r.items} folder={name} live={live} now={live && i === rows.length - 1} onOpen={onOpen} />,
      )}
    </div>
  );
}
