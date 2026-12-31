"use client";

import { useId, useState } from "react";
import { IconAlertCircle, IconChevronDown, IconPlugConnected, IconTerminal } from "@/components/keyline";
import { CopyButton, Tick } from "@/components/ui/Feedback";
import type { Step } from "@/lib/code/shared";
import { Working } from "./bits";
import { locale, tr } from "@/lib/code/i18n";

const took = (ms: number) => (ms < 1000 ? tr("{0} ms", ms) : `${(ms / 1000).toFixed(1)} s`);
/** JSON on one line is hard to read; anything else stays as it came. */
const tidy = (t: string) => {
  try {
    return /^\s*[[{]/.test(t) ? JSON.stringify(JSON.parse(t), null, 2) : t;
  } catch {
    return t;
  }
};

/** What the model looked up on the way: which server, which tool, what it asked. Press one for all of it. */
export default function Steps({ list }: { list: Step[] }) {
  return (
    <ul className="cd-steps" aria-label={tr("Looked up on the way")}>
      {list.map((s) => (
        <StepRow key={s.id} s={s} />
      ))}
    </ul>
  );
}

function StepRow({ s }: { s: Step }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li data-is={s.is} data-open={open}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {s.at ? <IconPlugConnected size={16} strokeWidth={1.75} /> : <IconTerminal size={16} strokeWidth={1.75} />}
        <b>{s.server}</b>
        <span>
          {s.tool.replace(/[_-]+/g, " ")}
          {s.say && `: ${s.say}`}
        </span>
        {s.ms !== undefined && <small>{took(s.ms)}</small>}
        {s.is === "run" ? <Working /> : s.is === "done" ? <Tick size={14} /> : <IconAlertCircle size={15} aria-label={tr("Didn’t work")} />}
        <IconChevronDown className="cd-turn" size={14} />
      </button>
      {open && (
        <div id={id} className="cd-step-all">
          <dl>
            <dt>{tr("Tool")}</dt>
            <dd>
              <code>{s.tool}</code>
            </dd>
            <dt>{tr(s.at ? "Server" : "Where")}</dt>
            <dd>{s.at ? `${s.server}, ${s.at}` : s.server}</dd>
          </dl>
          <Text title={tr("Sent")} text={s.args} none={tr("Nothing: this tool was called without arguments.")} />
          {s.is === "run" ? <p>{tr("Waiting for the answer.")}</p> : <Text title={s.is === "failed" ? tr("What went wrong") : tr("Came back")} text={s.got} none={tr("Not kept: this was looked up before details were.")} more={s.long ? tr("The first {0} of {1} characters. The model read all of it.", s.got!.length.toLocaleString(locale()), s.long.toLocaleString(locale())) : undefined} />}
        </div>
      )}
    </li>
  );
}

function Text({ title, text, none, more }: { title: string; text?: string; none: string; more?: string }) {
  const shown = text && tidy(text);
  return (
    <section>
      <header>
        <h4>{title}</h4>
        {shown && <CopyButton text={shown} label={tr("Copy: {0}", title)} size={14} />}
      </header>
      {shown ? <pre tabIndex={0}>{shown}</pre> : <p>{none}</p>}
      {more && <p>{more}</p>}
    </section>
  );
}
