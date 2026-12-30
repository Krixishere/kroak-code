"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { calm, canBend, give, makeLens } from "@/lib/kropla";
import { onPace } from "@/lib/pace";
import { getSettings, onSettings } from "@/lib/settings";

export type KroplaProps = {
  /** Width of the rounded rim that bends light, in px. */
  rim?: number;
  /** How far the rim throws it, in px. */
  bend?: number;
  /** Frost, in px: more for panes with text to read. */
  blur?: number;
  /** How much larger the whole pane shows what is behind it: 1 leaves it as it is. */
  zoom?: number;
  /** Splits light into its colours at the rim: how much further blue is thrown than green, as a share. */
  prism?: number;
  /** Gives under the finger: swells and leans towards it. */
  give?: boolean;
  /** Turns light over the white parts of the page (data-over="white" on the host). */
  adapt?: boolean;
};

/** While a pane changes size (data-morph on it) plain glass stands in for its lens: drawing a new one on every frame is
 *  too much. Sent to the pane when it is done, so the lens is drawn for its new size. */
export const SETTLED = "kropla-settled";

// ---------- one light for every pane: the pointer ----------
type Pane = { el: HTMLElement; host: HTMLElement; adapt: boolean };
const panes = new Set<Pane>();
let light = { x: 0, y: -1 };
let pending = 0;

function shine() {
  pending = 0;
  const sheets = [...document.querySelectorAll("[data-sheet='white']")].map((s) => s.getBoundingClientRect());
  // Read everything first, then write.
  const seen = [...panes].map((p) => ({ p, b: p.host.getBoundingClientRect() }));
  for (const { p, b } of seen) {
    if (!b.width || b.bottom < 0 || b.top > innerHeight) continue;
    const a = Math.atan2(light.y - (b.top + b.height / 2), light.x - (b.left + b.width / 2));
    p.el.style.setProperty("--a", `${((a * 180) / Math.PI + 90).toFixed(1)}deg`);
    if (p.adapt) {
      const y = b.top + b.height / 2;
      // The dotted edge of a sheet is mostly white for its last stretch.
      const white = sheets.some((s) => s.top - 90 < y && s.bottom + 90 > y);
      if ((p.host.dataset.over === "white") !== white) p.host.dataset.over = white ? "white" : "black";
    }
  }
}
const queue = () => {
  pending ||= requestAnimationFrame(shine);
};
const follow = (e: PointerEvent) => {
  if (e.pointerType !== "mouse") return;
  light = { x: e.clientX, y: e.clientY };
  queue();
};
function register(p: Pane) {
  if (!panes.size) {
    light = { x: innerWidth * 0.3, y: -200 };
    window.addEventListener("pointermove", follow, { passive: true });
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
  }
  panes.add(p);
  queue();
  return () => {
    panes.delete(p);
    if (panes.size) return;
    window.removeEventListener("pointermove", follow);
    window.removeEventListener("scroll", queue);
    window.removeEventListener("resize", queue);
  };
}

const soft = new WeakMap<Element, ReturnType<typeof give>>();
/** What moves when `host` is pressed: itself, or everything lying in one glass with it (data-merged on one of them). */
const together = (host: HTMLElement) => {
  const row = [...(host.parentElement?.children ?? [])];
  return (row.some((e) => "merged" in (e as HTMLElement).dataset) ? row : [host]).flatMap((e) => soft.get(e) ?? []);
};

/** Swells under a press and leans after the finger, then springs back with the speed it had. */
function yieldTo(host: HTMLElement) {
  const y = give(host);
  soft.set(host, y);
  let held: (typeof y)[] = [];
  const move = (e: PointerEvent) => {
    const still = Boolean(host.querySelector("[data-held]"));
    held.forEach((h) => h.pull(e.clientX, e.clientY, still));
  };
  const up = () => {
    held.forEach((h) => h.release());
    held = [];
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
  };
  const down = (e: PointerEvent) => {
    if (e.button !== 0 || calm()) return;
    up();
    held = together(host);
    held.forEach((h) => h.press(e.clientX, e.clientY));
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  host.addEventListener("pointerdown", down);
  host.dataset.gives = ""; // the buttons inside move with it, not by themselves (kropla/Yield)
  return () => {
    delete host.dataset.gives;
    host.removeEventListener("pointerdown", down);
    up();
    soft.delete(host);
    y.stop();
  };
}

const never = () => () => {};

/**
 * The glass a control is made of. Put it first inside the control (positioned, with its own radius). In Chromium the
 * rim really bends what lies behind; elsewhere it is frosted. The light on the rim comes from the pointer and falls
 * apart into the site's dots.
 */
export default function Kropla({ rim = 16, bend = 26, blur = 1.5, zoom = 1, prism = 0, give: gives, adapt }: KroplaProps) {
  const ref = useRef<HTMLSpanElement>(null);
  /** It came with the page and has been seen as plain glass: the lens may not just jump in. */
  const [seen] = useState(useSyncExternalStore(never, () => false, () => true));

  // Before the pane is painted for the first time.
  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host) return;
    const leave = [register({ el, host, adapt: Boolean(adapt) })];
    if (gives) leave.push(yieldTo(host));
    const pane = el.querySelector<HTMLElement>(".kp-lens")!;
    const lens = makeLens({ rim, bend, blur, zoom, prism });
    let was = "";
    let ready = 0;
    const fit = () => {
      if (!canBend()) {
        if (was) lens.drop();
        was = "";
        delete el.dataset.bends;
        delete el.dataset.raw;
        return;
      }
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const r = parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0;
      const now = `${w} ${h} ${r} ${getSettings().ice}`;
      if (!w || !h || now === was || "morph" in host.dataset) return;
      if (seen && !was) {
        el.dataset.raw = "";
        ready = requestAnimationFrame(() => (ready = requestAnimationFrame(() => delete el.dataset.raw)));
      }
      was = now;
      pane.style.setProperty("--lens", lens.size(w, h, r));
      el.dataset.bends = "";
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    host.addEventListener(SETTLED, fit);
    leave.push(onSettings(fit), onPace(fit), () => {
      cancelAnimationFrame(ready);
      ro.disconnect();
      host.removeEventListener(SETTLED, fit);
      lens.drop();
    });
    return () => leave.forEach((f) => f());
  }, [rim, bend, blur, zoom, prism, gives, adapt, seen]);

  return (
    <span ref={ref} className="kp" aria-hidden="true" style={{ "--blur": `${Math.max(blur, 1) * 5}px`, "--clear": `${blur}px` } as React.CSSProperties}>
      <span className="kp-fog" />
      <span className="kp-lens" />
      <span className="kp-rim" />
      <span className="kp-dots" />
    </span>
  );
}
