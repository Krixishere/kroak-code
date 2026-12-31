"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { calm } from "@/lib/settings";

/**
 * One tooltip for the whole site and the admin.
 *
 * It needs no wiring: anything with `data-tip="…"`, a `title`, or an icon-only button/link with an
 * `aria-label` gets a tooltip. A `title` is moved to `data-tip-title`, so the browser's own grey box
 * never shows next to ours.
 *
 * Behaviour (the details that make tooltips feel right):
 * - mouse: waits ~450 ms before the first one; once one has shown, the next appear at once (warm)
 * - keyboard: shows on focus-visible, Escape hides
 * - touch: press and hold (~450 ms) shows it, without the tap's click or the phone's long-press menu;
 *   a tap on something that isn't a control (a badge, a meter) shows it at once. It hides by itself
 *   after a moment, or on the next touch or scroll
 * - sits below the element as on a Mac, flips above near the bottom (and above a finger), and never leaves the screen
 * - from one element to the next beside it, it glides there instead of closing and opening
 * - a shortcut in the text ("Settings, Ctrl comma") is set apart, in the signs of a Mac on a Mac
 */

type Tip = { text: string; rect: DOMRect; instant: boolean; above?: boolean; leaving?: boolean; meter?: number; tone?: string };

const SELECTOR = "[data-tip],[data-tip-title],[title],button[aria-label],a[aria-label],[role='button'][aria-label]";
const FIRST_DELAY = 450;
const WARM_MS = 600;
const HOLD_MS = 450;
const TOUCH_SHOW_MS = 2600;
const MOVE_PX = 10;
/** How long it fades, as in .tip[data-leaving]. */
const LEAVE_MS = 130;
/** Further than this it doesn't glide, it is just there. */
const GLIDE_PX = 260;

const KEYS: Record<string, string> = { comma: ",", przecinek: ",", Enter: "↩" };
/** "Settings, Ctrl comma": what it does, and the keys for it. */
function split(text: string): [string, string?] {
  const at = /^(.+), Ctrl (\S+)$/.exec(text);
  if (!at) return [text];
  const mac = /Mac|iP/.test(navigator.platform);
  const key = KEYS[at[2]] ?? at[2];
  return [at[1], mac ? `⌘${key}` : `Ctrl ${at[2] === "Enter" ? "Enter" : key}`];
}
/** Things a tap already does something with: on these only a press-and-hold shows the tip. */
const CONTROL = "a,button,input,select,textarea,label,summary,[role='button'],[role='link'],[role='switch'],[role='tab'],[contenteditable='true']";

function textFor(el: Element): string | null {
  // What it opened says more, and lies where the tip would.
  if (el.getAttribute("aria-expanded") === "true") return null;
  const own = el.getAttribute("data-tip") ?? el.getAttribute("data-tip-title");
  if (own) return own;
  // Custom elements (Bluma) may use `title` for their own content: leave them alone.
  if (el.tagName.includes("-")) return null;
  const title = el.getAttribute("title");
  if (title) {
    el.setAttribute("data-tip-title", title);
    el.removeAttribute("title");
    return title;
  }
  // Buttons and links that show only an icon say what they do through aria-label.
  const label = el.getAttribute("aria-label");
  if (label && !el.textContent?.trim()) return label;
  return null;
}

export default function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  /** Where its middle was, while it is there. */
  const was = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let warmUntil = 0;
    let anchor: Element | null = null;
    let gone: ReturnType<typeof setTimeout> | undefined;
    // Touch: the press being held, where it started, and whether it ended up showing a tip.
    let hold: ReturnType<typeof setTimeout> | undefined;
    let touchHide: ReturnType<typeof setTimeout> | undefined;
    let press: { el: Element; x: number; y: number; id: number } | null = null;
    let held: Element | null = null;
    // Mouse: what was just pressed. Its tip has done its job and stays away until the pointer has left.
    let pressed: Element | null = null;

    const hide = () => {
      clearTimeout(timer);
      clearTimeout(touchHide);
      if (anchor) warmUntil = performance.now() + WARM_MS;
      anchor = null;
      setTip((t) => t && { ...t, leaving: true });
      clearTimeout(gone);
      gone = setTimeout(() => setTip(null), LEAVE_MS);
    };

    const show = (el: Element, now: boolean, above = false) => {
      const text = textFor(el);
      if (!text) return;
      clearTimeout(timer);
      anchor = el;
      // Warm: another tip just closed, so this one simply appears. `now` skips the wait but keeps the entrance.
      const warm = performance.now() < warmUntil;
      const open = () => {
        if (anchor !== el || !el.isConnected) return;
        clearTimeout(gone);
        const raw = el.getAttribute("data-tip-meter");
        const meter = raw === null ? undefined : Math.min(1, Math.max(0, Number(raw) || 0));
        setTip({ text, rect: el.getBoundingClientRect(), instant: warm, above, meter, tone: el.getAttribute("data-tip-tone") ?? "ok" });
      };
      if (now || warm) open();
      else timer = setTimeout(open, FIRST_DELAY);
    };

    const find = (target: EventTarget | null) => (target instanceof Element ? target.closest(SELECTOR) : null);

    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const el = find(e.target);
      if (el && el === pressed) return;
      pressed = null;
      if (el === anchor) return;
      if (!el) return hide();
      show(el, false);
    };
    const onOut = (e: PointerEvent) => {
      // A finger lifting also "leaves" the element: touch tips close on their own timer instead.
      if (!anchor || e.pointerType !== "mouse") return;
      const next = find(e.relatedTarget);
      if (next !== anchor) hide();
    };
    const showTouch = (el: Element) => {
      show(el, true, true);
      clearTimeout(touchHide);
      touchHide = setTimeout(hide, TOUCH_SHOW_MS);
    };
    const onDown = (e: PointerEvent) => {
      clearTimeout(hold);
      press = null;
      held = null;
      if (e.pointerType === "mouse") {
        pressed = find(e.target);
        return hide();
      }
      const el = find(e.target);
      const wasOpen = anchor;
      hide();
      if (!el || !textFor(el)) return;
      // A second tap on the same badge closes its tip instead of opening it again.
      if (wasOpen === el && !el.matches(CONTROL) && !el.closest(CONTROL)) return;
      press = { el, x: e.clientX, y: e.clientY, id: e.pointerId };
      hold = setTimeout(() => {
        if (!press) return;
        held = press.el;
        showTouch(press.el);
        navigator.vibrate?.(8);
      }, HOLD_MS);
    };
    const onMove = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      // A drag or scroll is not a hold.
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > MOVE_PX) {
        clearTimeout(hold);
        press = null;
      }
    };
    const onUp = (e: PointerEvent) => {
      clearTimeout(hold);
      const p = press;
      press = null;
      if (!p || e.pointerId !== p.id || held) return;
      // A plain tap: controls just do their thing; anything else with a tip shows it.
      if (e.type === "pointerup" && !p.el.matches(CONTROL) && !p.el.closest(CONTROL)) showTouch(p.el);
    };
    // After a hold showed a tip, the click (and the phone's long-press menu) that follow are swallowed.
    const onClick = (e: MouseEvent) => {
      if (!held) return;
      const el = held;
      held = null;
      if (e.target instanceof Node && el.contains(e.target)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const onMenu = (e: Event) => {
      if (held || press) e.preventDefault();
    };
    const onFocus = (e: FocusEvent) => {
      const el = find(e.target);
      if (el && el instanceof HTMLElement && el.matches(":focus-visible")) show(el, true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide();
    };

    document.addEventListener("pointerover", onOver, { passive: true });
    document.addEventListener("pointerout", onOut, { passive: true });
    document.addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerup", onUp, { passive: true });
    document.addEventListener("pointercancel", onUp, { passive: true });
    document.addEventListener("click", onClick, true);
    document.addEventListener("contextmenu", onMenu);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", hide);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", hide, { capture: true, passive: true });
    window.addEventListener("blur", hide);
    return () => {
      clearTimeout(timer);
      clearTimeout(gone);
      clearTimeout(hold);
      clearTimeout(touchHide);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("contextmenu", onMenu);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", hide, { capture: true });
      window.removeEventListener("blur", hide);
    };
  }, []);

  // Place it: below the element, above when there is no room, always inside the screen.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!tip) was.current = null;
    if (!box || !tip || tip.leaving) return;
    // In the top layer, so it lies over an open window too, not behind it.
    if ("showPopover" in box && !box.matches(":popover-open")) box.showPopover();
    const { rect } = tip;
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const vw = document.documentElement.clientWidth;
    const gap = 7;
    const below = tip.above ? rect.top - h - gap < 8 : rect.bottom + gap + h < document.documentElement.clientHeight - 8;
    const top = below ? rect.bottom + gap : rect.top - h - gap;
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - w / 2), vw - w - 8);
    box.style.top = `${Math.round(top)}px`;
    box.style.left = `${Math.round(left)}px`;
    box.dataset.side = below ? "bottom" : "top";
    box.style.visibility = "visible";
    const from = was.current;
    const to = { x: left + w / 2, y: top + h / 2 };
    was.current = to;
    if (tip.instant && from && !calm() && Math.hypot(from.x - to.x, from.y - to.y) < GLIDE_PX)
      box.animate({ translate: [`${from.x - to.x}px ${from.y - to.y}px`, "0px 0px"] }, { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  }, [tip]);

  if (!tip) return null;
  const [text, keys] = split(tip.text);
  return (
    <div
      ref={boxRef}
      role="tooltip"
      popover="manual"
      className="tip"
      data-instant={tip.instant}
      data-leaving={tip.leaving || undefined}
      style={{ visibility: "hidden" }}
    >
      {text}
      {keys && <kbd>{keys}</kbd>}
      {tip.meter !== undefined && (
        <span className="tip-meter" data-tone={tip.tone}>
          <span style={{ transform: `scaleX(${tip.meter})` }} />
        </span>
      )}
    </div>
  );
}
