"use client";

import { IconArrowDown, IconArrowUpRight, IconChevronDown, IconMail } from "@/components/keyline";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { ShowCard, Step } from "@/lib/kroak-events";
import { Copy } from "@/components/ui/Buttons";
import { sized } from "@/lib/pictures";
import { calm } from "@/lib/settings";
import type { Stream } from "./LiveReply";
import { creditsFor, sayTally, tokensIn } from "@/lib/tally";
import Matrix, { tint, type Pattern } from "./Matrix";

/** The dots for what it is doing: they change with the words next to them. */
const PATTERNS: Record<string, Pattern> = {
  Thinking: "embers",
  "Thinking it through": "swing",
  "Looking it up": "scan",
  "Putting it together": "spiral",
  "Still on it": "orbit",
  "This one takes a while": "frog",
  Writing: "wave",
};

/** What Kroak is busy with before the words come, and for how long. `numbers`: its tokens and credits too, for the admin. */
export function Waiting({ text, stream, numbers, onGrow }: { text: string; stream: RefObject<Stream>; numbers: boolean; onGrow: () => void }) {
  const [now, setNow] = useState({ thought: "", facts: [] as string[] });
  useEffect(() => {
    const look = () => {
      const s = stream.current;
      const wrote = tokensIn(s.text.length + s.thought.length);
      setNow({ thought: s.thought, facts: [`${Math.floor((performance.now() - s.since) / 1000)} s`, ...(numbers ? sayTally({ wrote, credits: creditsFor(s.cost, s.read, wrote) }) : [])] });
    };
    const id = setInterval(look, 160);
    return () => clearInterval(id);
  }, [stream, numbers]);
  return <Thinking text={text} pattern={PATTERNS[text] ?? "embers"} onGrow={onGrow} {...now} />;
}

/** A field of lights, what it is doing, how far it has come, and its thoughts as they form. */
export function Thinking({ text, pattern, thought = "", facts, onGrow, onFrog }: { text: string; pattern: Pattern; thought?: string; /** "4 s", "312 tokens", "0.02 credits". */ facts: string[]; onGrow?: () => void; /** The frog among the lights was pressed. */ onFrog?: () => void }) {
  const [open, setOpen] = useState(false);
  const grow = useRef(onGrow);
  useEffect(() => {
    grow.current = onGrow;
  });
  const any = Boolean(thought.trim());
  useEffect(() => {
    grow.current?.();
  }, [any, open]);
  // The newest line stays in view.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: calm() ? "auto" : "smooth" });
  }, [thought, open]);

  const now = (
    <>
      <Matrix
        pattern={pattern}
        size={30}
        beat={Math.floor(thought.length / 60)}
        onClick={
          pattern === "frog" && onFrog
            ? (e) => {
                e.stopPropagation();
                onFrog();
              }
            : undefined
        }
      />
      <span className="kt-words">
        <span key={text} className="kt-label" data-text={text}>
          {text}
        </span>
        <span className="kt-facts" aria-hidden="true">
          {facts.map((f, i) => (
            <span key={i}>{f}</span>
          ))}
        </span>
      </span>
      {any && <IconChevronDown size={14} strokeWidth={2} />}
    </>
  );
  return (
    <div className="kt" data-open={open || undefined} data-frog={(pattern === "frog" && Boolean(onFrog)) || undefined} style={{ "--tint": tint(pattern) } as React.CSSProperties}>
      {any ? (
        <button type="button" className="kt-now" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {now}
        </button>
      ) : (
        <p className="kt-now">{now}</p>
      )}
      <div className="collapse-y" data-open={any} inert={!any}>
        <div>
          <div ref={box} className="kt-thought" data-lenis-prevent={open || undefined}>
            <Thoughts text={thought} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Thoughts, step by step. A line in bold is what the model calls the step. */
export function Thoughts({ text }: { text: string }) {
  const steps = text
    .replace(/\r/g, "")
    .replace(/([^\n])(\*\*[^*\n]+\*\*\n)/g, "$1\n\n$2")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <ol className="kt-steps">
      {steps.map((p, i) => {
        const named = /^(?:\*\*([^*\n]+)\*\*|#{1,6}\s+([^\n]+))\s*/.exec(p);
        const rest = (named ? p.slice(named[0].length) : p).replace(/\*\*/g, "").trim();
        return (
          <li key={i}>
            {named && <b>{(named[1] ?? named[2]).trim()}</b>}
            {rest}
          </li>
        );
      })}
    </ol>
  );
}

const Rows = ({ steps }: { steps: Step[] }) => (
  <ol className="ks">
    {steps.map((s) => (
      <li key={s.id} className="ks-row" data-state={s.state}>
        <i className="ks-mark" aria-hidden="true" />
        <span className="ks-label">{s.label}</span>
        {s.note && <span className="ks-note">{s.note}</span>}
      </li>
    ))}
  </ol>
);

/** The things Kroak looked up for an answer: listed while it works, folded into one line afterwards. */
export function Steps({ steps, live }: { steps: Step[]; live?: boolean }) {
  const [open, setOpen] = useState(false);
  if (live || steps.length === 1) return <Rows steps={steps} />;
  return (
    <div className="ks-fold">
      <button type="button" className="ks-head" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <i className="ks-mark" aria-hidden="true" />
        Looked up {steps.length} things
        <IconChevronDown size={13} strokeWidth={2} />
      </button>
      <div className="collapse-y" data-open={open} inert={!open}>
        <div>
          <Rows steps={steps} />
        </div>
      </div>
    </div>
  );
}

/** What Kroak puts under an answer on the public page: projects, an e-mail ready to send, a way to a part of the page. */
export function Shows({ cards, onLeave }: { cards: ShowCard[]; onLeave: () => void }) {
  return (
    <div className="kw">
      {cards.map((card, i) => {
        if (card.kind === "projects")
          return (
            <ul key={i} className="kw-projects">
              {card.items.map((p, j) => {
                const inside = (
                  <>
                    <span className="kw-pic" aria-hidden="true">
                      {/* eslint-disable-next-line @next/next/no-img-element -- a picture from Site content */}
                      {p.cover && <img src={sized(p.cover, 192)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />}
                    </span>
                    <span className="kw-text">
                      <b>{p.title}</b>
                      {p.line && <span>{p.line}</span>}
                    </span>
                    {p.url && <IconArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" />}
                  </>
                );
                return (
                  <li key={p.title} style={{ "--i": j } as React.CSSProperties}>
                    {p.url ? (
                      <a className="kw-project" href={p.url} target="_blank" rel="noreferrer noopener">
                        {inside}
                      </a>
                    ) : (
                      <span className="kw-project">{inside}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          );
        if (card.kind === "email")
          return (
            <div key={i} className="kc" role="group" aria-label="An e-mail ready to send">
              <p className="kc-title">{card.subject}</p>
              <p className="kc-sub">To {card.to}</p>
              <p className="kw-mail">{card.body}</p>
              <div className="kc-foot">
                <a className="btn btn-light kc-btn" href={`mailto:${card.to}?subject=${encodeURIComponent(card.subject)}&body=${encodeURIComponent(card.body)}`}>
                  <IconMail size={15} strokeWidth={1.9} /> Open in your mail app
                </a>
                <Copy value={`${card.subject}\n\n${card.body}`} labels={{ label: "Copy", doneLabel: "Copied", failLabel: "Failed" }} className="kc-btn kc-quiet" />
              </div>
            </div>
          );
        return (
          <a key={i} className="kw-section" href={`${location.pathname === "/" ? "" : "/"}#${card.at}`} onClick={onLeave}>
            <IconArrowDown size={14} strokeWidth={2} aria-hidden="true" /> Go to {card.label}
          </a>
        );
      })}
    </div>
  );
}
