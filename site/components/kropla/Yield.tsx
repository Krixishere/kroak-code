"use client";

import { useEffect } from "react";
import { calm, give } from "@/lib/kropla";

/** What gives under the finger: every button, the links that look like one, and the cards that are one. */
const SOFT = "button, summary.btn, a:is(.btn, .icon-btn, .btn-soft, .wg-in, .ed-preview, .kw-section, .lk-product, .sec-stats a), .sec-stats a";
/** What has a movement of its own: panes that give as a whole, rows with a drop to drag, switches, sliders. And lists
 *  with the buttons that open them: there you only choose. */
const OWN = '[data-gives], .kp-row, .kp-select, [role="switch"], [role="slider"], [role="listbox"], [role="menu"], [role="radiogroup"], [aria-haspopup="listbox"], [data-hard]';

/**
 * Every button behaves like a drop of water: it swells under the press, leans after the finger, lights up where it is
 * touched and springs back when let go. One listener for the whole page, so a new button does it without being told.
 */
export default function Yield() {
  useEffect(() => {
    const known = new WeakMap<HTMLElement, ReturnType<typeof give>>();
    let held: { el: HTMLElement; y: ReturnType<typeof give> } | null = null;

    const glow = (el: HTMLElement, e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      el.style.setProperty("--gx", `${(e.clientX - b.left).toFixed(0)}px`);
      el.style.setProperty("--gy", `${(e.clientY - b.top).toFixed(0)}px`);
    };
    const move = (e: PointerEvent) => {
      if (!held) return;
      if (!e.buttons) return up();
      held.y.pull(e.clientX, e.clientY);
      glow(held.el, e);
    };
    const up = () => {
      if (held) {
        held.y.release();
        held.el.dataset.soft = "";
      }
      held = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary || calm()) return;
      const el = (e.target as Element).closest?.<HTMLElement>(SOFT);
      if (!el || el.matches(":disabled, [aria-disabled='true']") || el.closest(OWN)) return;
      if (el.offsetWidth * el.offsetHeight > innerWidth * innerHeight * 0.4) return;
      up();
      let y = known.get(el);
      if (!y) known.set(el, (y = give(el, () => el.removeAttribute("data-soft"))));
      y.press(e.clientX, e.clientY);
      el.dataset.soft = "held";
      glow(el, e);
      held = { el, y };
      window.addEventListener("pointermove", move, { passive: true });
      window.addEventListener("pointerup", up, true);
      window.addEventListener("pointercancel", up, true);
    };
    document.addEventListener("pointerdown", down, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      up();
    };
  }, []);
  return null;
}
