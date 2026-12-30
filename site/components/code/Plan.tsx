"use client";

import { Tick } from "@/components/ui/Feedback";
import { tr } from "@/lib/code/i18n";
import type { FilePart, PlanStep } from "@/lib/code/project";
import { Working } from "./bits";

/** The last step of a plan, which the studio does itself. */
export type Test = "wait" | "run" | "good" | "bad";
type Is = "wait" | "now" | "done" | "bad";

export function Mark({ is }: { is: Is }) {
  return (
    <i className="cd-mark" data-is={is} aria-hidden="true">
      {is === "now" ? <Working /> : is === "done" ? <Tick size={12} stroke={2.75} /> : is === "bad" ? "!" : null}
    </i>
  );
}
const SAID: Record<Is, string> = { wait: "Still to do", now: "At it now", done: "Done", bad: "Something was found" };

/** What an answer sets out to do. A step is done once all of its files are written; the test comes last. */
export default function Plan({ steps, files, begun, live, test, onOpen }: { steps: PlanStep[]; files: FilePart[]; /** The first file has been started. */ begun: boolean; live?: boolean; test?: Test; onOpen?: (path: string) => void }) {
  const has = (path: string, whole: boolean) => files.some((f) => f.path === path && (!whole || f.kind === "delete" || !f.open));
  const reached = steps.map((s) => s.files.some((f) => has(f, false)));
  const is: Is[] = steps.map((s, i) => {
    const later = reached.slice(i + 1).some(Boolean);
    if (!s.files.length) return !live || later ? "done" : "wait";
    return s.files.every((f) => has(f, true)) || ((!live || later) && s.files.some((f) => has(f, true))) ? "done" : "wait";
  });
  // One at a time is being worked on, the first that isn't done.
  const at = live ? is.indexOf("wait") : -1;
  if (at >= 0 && (begun || steps.length > 1)) is[at] = "now";
  if (!steps.length) return null;
  const rows: { text: string; is: Is; file?: string }[] = steps.map((s, i) => ({ text: s.text, is: is[i], file: s.files.find((f) => has(f, true)) }));
  if (test) rows.push({ text: tr("Test it: it starts, it fits, colours, buttons"), is: test === "run" ? "now" : test === "good" ? "done" : test });
  const done = rows.filter((r) => r.is === "done" || r.is === "bad").length;
  return (
    <section className="cd-plan" aria-label={tr("Plan")}>
      <header>
        <b>{tr("Plan")}</b>
        <span>{tr("{0} of {1}", done, rows.length)}</span>
      </header>
      <ol>
        {rows.map((r, i) => (
          <li key={i} data-is={r.is}>
            <Mark is={r.is} />
            {r.file && onOpen && !live ? (
              <button type="button" onClick={() => onOpen(r.file!)}>
                {r.text}
              </button>
            ) : (
              <span>{r.text}</span>
            )}
            <span className="sr-only">{tr(SAID[r.is])}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
