"use client";

import { prefs, setPrefs } from "@/lib/code/store";
import { tr } from "@/lib/code/i18n";

const MIN = 25;
const MAX = 70;
const within = (v: number) => Math.min(MAX, Math.max(MIN, v));

/** The line between the conversation and the project: drag it, use the arrow keys, or press twice for the middle. */
export default function Split() {
  const { split } = prefs.use();
  const at = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.parentElement!.getBoundingClientRect();
    return within(((e.clientX - r.left) / r.width) * 100);
  };
  return (
    <div
      className="cd-split"
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={tr("Width of the conversation")}
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      aria-valuenow={Math.round(split)}
      onPointerDown={(e) => {
        if (e.button) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        // Straight onto the element: the two halves needn't be drawn anew for every step.
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.parentElement!.style.setProperty("--chat", `${at(e)}%`);
      }}
      onPointerUp={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && setPrefs({ split: at(e) })}
      onDoubleClick={() => setPrefs({ split: 42 })}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -2, ArrowRight: 2 }[e.key];
        if (!by) return;
        e.preventDefault();
        setPrefs({ split: within(split + by) });
      }}
    />
  );
}
