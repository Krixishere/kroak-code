"use client";

// The small drawings that show what a button just did. Each is one picture that moves: two sheets become one with a
// tick on it, a bin swallows something, a tick is drawn, an arrow turns back. The motion is in feedback.css.
import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";

type Props = { done?: boolean; size?: number; stroke?: number };

const frame = (size: number, stroke: number) =>
  ({ width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: stroke, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true }) as const;

/** Eight dots thrown out from the middle, on the grid the site's dots lie on. */
const Spray = () => (
  <g className="fb-spray" stroke="none" fill="currentColor">
    {[
      [0, -1],
      [1, -1],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
    ].map(([x, y], i) => (
      <rect key={i} x="11" y="11" width="2" height="2" style={{ "--x": x, "--y": y } as React.CSSProperties} />
    ))}
  </g>
);

export function CopyMark({ done = false, size = 16, stroke = 1.75 }: Props) {
  return (
    <svg {...frame(size, stroke)} className="fb fb-copy" data-done={done}>
      <path className="fb-back" d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8" />
      <rect className="fb-front" x="8" y="8" width="12" height="12" rx="2.5" />
      <path className="fb-tick" pathLength={1} d="M8.4 12.3l2.5 2.5 4.8-5.2" strokeWidth={stroke + 0.35} />
      {done && <Spray />}
    </svg>
  );
}

export function BinMark({ done = false, size = 16, stroke = 1.75 }: Props) {
  return (
    <svg {...frame(size, stroke)} className="fb fb-bin" data-done={done}>
      <rect className="fb-crumb" x="9.5" y="1" width="5" height="5" rx="1" fill="currentColor" stroke="none" />
      <g className="fb-can">
        <path d="M5.5 7l.9 11.2A2 2 0 0 0 8.4 20h7.2a2 2 0 0 0 2-1.8L18.5 7" />
        <path d="M10 11.2v4.6M14 11.2v4.6" />
      </g>
      <path className="fb-lid" d="M4 7h16M9 7V5.4A1.4 1.4 0 0 1 10.4 4h3.2A1.4 1.4 0 0 1 15 5.4V7" />
    </svg>
  );
}

/** A tick that is drawn as it arrives. */
export function Tick({ size = 15, stroke = 2.25 }: Props) {
  return (
    <svg {...frame(size, stroke)} className="fb fb-check">
      <path pathLength={1} d="M5 12.6l4.6 4.6L19 7.4" />
    </svg>
  );
}

export function UndoMark({ done = false, size = 15, stroke = 2 }: Props) {
  return (
    <svg {...frame(size, stroke)} className="fb fb-undo" data-done={done}>
      <path d="M8.5 4.5L4.5 8.5l4 4M4.5 8.5H14a5.5 5.5 0 0 1 0 11H9" />
    </svg>
  );
}

/** Copies where there is no button to show it on: the toast says so. */
export const copyText = (text: string, said = "Copied") =>
  navigator.clipboard.writeText(text).then(
    () => toast(said),
    () => toast.error("Couldn’t copy"),
  );

/** Copies, and remembers for a moment what was copied: `is(id)` says whether it was this one. */
export function useCopy(ms = 1500) {
  const [id, setId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    is: (which = "") => id === which,
    copy: async (text: string | (() => string), which = ""): Promise<boolean> => {
      try {
        await navigator.clipboard.writeText(typeof text === "string" ? text : text());
      } catch {
        toast.error("Couldn’t copy");
        return false;
      }
      setId(which);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setId(null), ms);
      return true;
    },
  };
}

/** A copy button. With `children` it has words, which turn into "Copied"; without, `label` is read out. */
export function CopyButton({
  text,
  label = "Copy",
  className = "icon-btn",
  size = 16,
  copied = "Copied",
  children,
  onCopied,
  ...rest
}: Omit<React.ComponentProps<"button">, "onClick"> & { text: string | (() => string); label?: string; size?: number; /** What it says once that is done. */ copied?: string; onCopied?: () => void }) {
  const { is, copy } = useCopy();
  const done = is();
  return (
    <button type="button" className={className} aria-label={children ? undefined : done ? copied : label} {...rest} onClick={async () => (await copy(text)) && onCopied?.()}>
      <CopyMark done={done} size={size} />
      {children && <Words on={done} yes={copied}>{children}</Words>}
    </button>
  );
}

/** Two labels in one place: the second rolls in from below while `on`. The place is as wide as the wider one. */
export function Words({ on, yes, children }: { on: boolean; yes: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="fb-words" data-on={on} aria-live="polite">
      <span aria-hidden={on}>{children}</span>
      <span aria-hidden={!on}>{yes}</span>
    </span>
  );
}
