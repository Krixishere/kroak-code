"use client";

// The buttons that show what they're doing: one that saves, one you hold down for things that can't be undone,
// and one that copies. Plain .btn underneath; the look is in mono.css.
import { useEffect, useRef, useState } from "react";
import { BinMark, CopyMark, Tick, UndoMark, Words } from "./Feedback";

type Phase = "idle" | "busy" | "done" | "fail";

/** Runs `action`; says so while it runs, and how it ended. An error thrown by `action` is a failure. */
export function Action({
  action,
  labels,
  className = "btn-light",
}: {
  action: () => Promise<unknown> | void;
  labels: { label: string; busyLabel: string; doneLabel: string; failLabel: string; retryLabel?: string };
  className?: string;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
    };
  }, []);
  const run = async () => {
    if (phase === "busy") return;
    clearTimeout(timer.current);
    setPhase("busy");
    let end: Phase = "done";
    try {
      await action();
    } catch {
      end = "fail";
    }
    if (!alive.current) return;
    setPhase(end);
    timer.current = setTimeout(() => setPhase("idle"), end === "done" ? 1600 : 2600);
  };
  const text = { idle: labels.label, busy: labels.busyLabel, done: labels.doneLabel, fail: labels.failLabel }[phase];
  return (
    <button type="button" className={`btn act ${className}`} data-phase={phase} aria-busy={phase === "busy"} onClick={run}>
      {/* Every label keeps its place, so the button never changes width */}
      <span className="act-size" aria-hidden="true">
        {[labels.label, labels.busyLabel, labels.doneLabel, labels.failLabel].map((l) => (
          <span key={l}>{l}</span>
        ))}
      </span>
      <span key={phase} className="act-text" aria-live="polite">
        {phase === "done" && (/^undo/i.test(labels.label) ? <UndoMark done /> : <Tick />)}
        {text}
      </span>
    </button>
  );
}

const HOLD_MS = 900;
const UNDO_MS = 4000;

/**
 * Hold it down until it fills up. `onConfirm` runs then; `onCommit` instead waits a few seconds with Undo.
 * With a keyboard: hold Enter or Space. Both get the button, to find what it stands in.
 */
export function Hold({
  labels,
  onConfirm,
  onCommit,
  className = "btn-outline",
}: {
  labels: { label: string; hint: string; doneLabel: string; undoLabel?: string };
  onConfirm?: (button: HTMLButtonElement | null) => void | Promise<unknown>;
  onCommit?: (button: HTMLButtonElement | null) => void | Promise<unknown>;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "holding" | "tap" | "undo" | "done">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Letting go after a full hold also clicks: only a press that began on Undo counts as undo.
  const onUndo = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const later = (fn: () => void, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(fn, ms);
  };
  const finish = () => {
    setState("done");
    later(() => setState("idle"), 1600);
    void (onConfirm ?? onCommit)?.(button.current);
  };
  const press = () => {
    if (state === "undo" || state === "done" || state === "holding") return;
    setState("holding");
    later(() => (onCommit ? (setState("undo"), later(finish, UNDO_MS)) : finish()), HOLD_MS);
  };
  const release = () => {
    if (state !== "holding") return;
    // A tap: say what it wants instead of doing nothing.
    setState("tap");
    later(() => setState("idle"), 1800);
  };
  const undo = () => {
    clearTimeout(timer.current);
    setState("idle");
  };
  const text = state === "done" ? labels.doneLabel : state === "undo" ? (labels.undoLabel ?? "Undo") : state === "idle" ? labels.label : labels.hint;
  // What is thrown away goes into a bin.
  const face = (
    <>
      {state === "undo" ? <UndoMark /> : /^(delete|remove|clear|usuń)/i.test(labels.label) && <BinMark done={state === "done"} size={15} />}
      {text}
    </>
  );
  return (
    <button
      ref={button}
      type="button"
      style={{ "--undo": `${UNDO_MS}ms` } as React.CSSProperties}
      className={`btn hold ${className}`}
      data-state={state}
      title={labels.hint}
      aria-label={state === "undo" ? undefined : labels.hint}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        onUndo.current = state === "undo";
        press();
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        if (e.repeat) return;
        if (state === "undo") undo();
        else press();
      }}
      onKeyUp={(e) => {
        if (e.key === "Enter" || e.key === " ") release();
      }}
      onBlur={release}
      onClick={() => {
        if (state === "undo" && onUndo.current) undo();
        onUndo.current = false;
      }}
    >
      <span className="hold-text">{face}</span>
      <span className="hold-fill" aria-hidden="true">
        <span>{face}</span>
      </span>
    </button>
  );
}

/** Copies `value` and says so. */
export function Copy({ value, labels, className = "btn-light" }: { value: string; labels: { label: string; doneLabel: string; failLabel: string }; className?: string }) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className={`btn act ${className}`}
      onClick={async () => {
        const ok = await navigator.clipboard.writeText(value).then(
          () => true,
          () => false,
        );
        setState(ok ? "done" : "fail");
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setState("idle"), 1600);
      }}
    >
      <CopyMark done={state === "done"} size={15} />
      <Words on={state !== "idle"} yes={state === "fail" ? labels.failLabel : labels.doneLabel}>
        {labels.label}
      </Words>
    </button>
  );
}
