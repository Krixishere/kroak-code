"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { calm, canBend, glassy, loop, Spring, swallowClick } from "@/lib/kropla";

/** The four sides of the drop; the side in front hurries, the one behind lags, so it stretches as it travels. */
const FAST = 0.26;
const SLOW = 0.37;
/** Under a finger it keeps up. */
const HELD = 0.85;
/** A link and where it lies, and how much larger it is just now. */
type Word = { el: HTMLElement; at: number[]; size: number };
export type MoveTo = (l: number, t: number, r: number, b: number) => void;

/** How far it swells past the link while held, in px: as glass it lifts off the row, plain it stays inside it. */
const LIFT = 7;
const SWELL = 2;
/** On its own way to a link that was pressed it lifts a little less, and is glass for at least this long (ms). */
const HOP = 6;
const FLIGHT = 280;
/** Where the glass can't bend what is under it, the words themselves grow by this share as it passes over them. */
const LARGER = 0.16;
/** The white has drained out of the drop after this long (ms): until it lands there is nothing of it to draw. */
const DRAINED = 220;
/** Once it lands the glass closes over this long, and goes wherever the drop goes until then (ms). */
const CLOSING = 400;
/** A press that lasts this long picks the drop up, moved or not (ms). */
const HOLD = 170;

/**
 * A drop that marks the chosen one of a row (or column) of links. It flows to its new place, and where `drag` is on
 * you can pick it up and slide it along: let go over a link and that link is followed. Held, it lifts off the row as
 * clear glass over the words, where the row has a <Lift> for it.
 *   box: the positioned parent. active: selector of the chosen link. links: selector of all of them.
 *   onMove: draw the mark yourself (left, top, right, bottom on every frame); the pill can then be left out.
 */
export function useKroplaMark({ active, links, drag = false, onMove }: { active: string; links: string; drag?: boolean; onMove?: MoveTo }) {
  const box = useRef<HTMLElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const lift = useRef<HTMLSpanElement>(null);
  const live = useRef<{ s: Spring[]; grow: Spring; run: ReturnType<typeof loop>; lower: () => void; on: boolean; held: boolean; hop: number; landed: number; raised: number; pressed: number; walls: number[]; words: Word[] } | null>(null);

  const moved = useRef(onMove);
  useLayoutEffect(() => {
    moved.current = onMove;
  });

  const setup = useCallback(() => {
    if (live.current) return live.current;
    const s = [0, 0, 0, 0].map((x) => new Spring(x, FAST, 0.92)); // left, top, right, bottom
    const grow = new Spring(0, 0.28, 0.78);
    /** Lands on the row again. */
    const lower = () => {
      grow.go(0, 0.32);
      if (live.current) Object.assign(live.current, { hop: 0, raised: 0, landed: performance.now() });
      if (box.current) delete box.current.dataset.lift;
      run.wake();
    };
    const run = loop((dt) => {
      const go = [...s, grow].map((q) => q.step(dt)).some(Boolean);
      const el = pill.current;
      const raised = live.current?.raised;
      if (el && !(raised && performance.now() - raised > DRAINED)) {
        // However hard it is thrown, it never leaves the row: at the end it flattens against the wall.
        const [x0, y0, x1, y1] = live.current?.walls ?? [-Infinity, -Infinity, Infinity, Infinity];
        const l = Math.max(x0, s[0].x);
        const t = Math.max(y0, s[1].x);
        const r = Math.min(x1, s[2].x);
        const b = Math.min(y1, s[3].x);
        // The faster it goes, the thinner it gets: the same amount of water.
        const across = Math.abs(s[0].v + s[2].v) / 2;
        const fall = Math.abs(s[1].v + s[3].v) / 2;
        const thinY = Math.min(5, across / 420) - grow.x;
        const thinX = Math.min(5, fall / 420) - grow.x;
        el.style.transform = `translate(${l + thinX}px, ${t + thinY}px)`;
        el.style.width = `${Math.max(4, r - l - thinX * 2)}px`;
        el.style.height = `${Math.max(4, b - t - thinY * 2)}px`;
      }
      const up = lift.current;
      if (up && box.current && ("lift" in box.current.dataset || performance.now() - (live.current?.landed ?? 0) < CLOSING)) {
        // One lens for the size of the link it is over; between links the glass is only stretched.
        const w = Math.round(s[2].to - s[0].to);
        const h = Math.round(s[3].to - s[1].to);
        if (up.offsetWidth !== w) up.style.width = `${w}px`;
        if (up.offsetHeight !== h) up.style.height = `${h}px`;
        const flat = Math.min(6, Math.abs(s[0].v + s[2].v) / 420);
        const sx = Math.max(0.4, (s[2].x - s[0].x + grow.x * 2) / w);
        const sy = Math.max(0.4, (s[3].x - s[1].x + (grow.x - flat) * 2) / h);
        up.style.transform = `translate(${(s[0].x + s[2].x - w) / 2}px, ${(s[1].x + s[3].x - h) / 2}px) scale(${sx}, ${sy})`;
        // Stretched, its ends stay round. A lens is drawn for one shape, so where there is one it keeps that.
        const round = Math.min(w * sx, h * sy) / 2;
        up.style.borderRadius = canBend() ? "" : `${(round / sx).toFixed(1)}px / ${(round / sy).toFixed(1)}px`;
      }
      const larger = up && !canBend() ? (LARGER * Math.max(0, grow.x)) / HOP : 0;
      for (const word of live.current?.words ?? []) {
        const [l, t, r, b] = word.at;
        const over = larger && Math.max(0, Math.min(r, s[2].x) - Math.max(l, s[0].x)) * Math.max(0, Math.min(b, s[3].x) - Math.max(t, s[1].x));
        const size = Math.round((1 + (larger * over) / Math.max(1, (r - l) * (b - t))) * 500) / 500;
        if (size === word.size) continue;
        word.size = size;
        word.el.style.transform = size === 1 ? "" : `scale(${size})`;
      }
      // Pressed, not held: it is glass only on its way there.
      const hop = live.current?.hop;
      if (hop && performance.now() - hop > FLIGHT && s.every((q) => Math.abs(q.to - q.x) < 1.5)) lower();
      moved.current?.(s[0].x - grow.x, s[1].x - grow.x, s[2].x + grow.x, s[3].x + grow.x);
      return go || Boolean(hop);
    });
    return (live.current = { s, grow, run, lower, on: false, held: false, hop: 0, landed: -CLOSING, raised: 0, pressed: 0, walls: [-Infinity, -Infinity, Infinity, Infinity], words: [] });
  }, []);

  /** Lifts the drop off the row, `by` px larger on every side. */
  const raise = useCallback((by: number, seconds = 0.28) => {
    const d = live.current;
    const el = box.current;
    if (!d || !el) return;
    const glass = Boolean(lift.current) && glassy();
    if (glass) {
      el.dataset.lift = "";
      d.raised ||= performance.now();
    }
    d.grow.go(glass ? by : SWELL, seconds);
    d.run.wake();
  }, []);
  /** Pressed, not picked up: it swells into glass, flies to where it is sent, lands and closes. */
  const hop = useCallback(() => {
    const d = live.current;
    if (!d) return;
    d.hop = performance.now();
    d.pressed = 0;
    raise(HOP, 0.2);
  }, [raise]);
  const send = useCallback(
    (to: number[], now = false) => {
      const d = setup();
      const dx = to[0] - d.s[0].to;
      const dy = to[1] - d.s[1].to;
      const speed = [dx > 0 ? SLOW : FAST, dy > 0 ? SLOW : FAST, dx > 0 ? FAST : SLOW, dy > 0 ? FAST : SLOW];
      d.s.forEach((q, i) => {
        if (now) return q.jump(to[i]);
        if (dx || dy) q.setResponse(speed[i] * (d.held ? HELD : 1));
        q.to = to[i];
      });
      d.run.wake();
    },
    [setup],
  );

  const place = useCallback(() => {
    const el = pill.current;
    const d = setup();
    if (d.held) return;
    const link = box.current?.querySelector<HTMLElement>(active);
    if (el) el.dataset.on = String(Boolean(link));
    if (!link) {
      d.on = false;
      return;
    }
    const row = [...box.current!.querySelectorAll<HTMLElement>(links)];
    // It can be dragged along one line that is all in view; wrapped or scrolling rows keep their own gestures.
    const el0 = box.current!;
    const line = row.every((a) => a.offsetTop === row[0].offsetTop) || row.every((a) => a.offsetLeft === row[0].offsetLeft);
    el0.dataset.line = String(line && el0.scrollWidth <= el0.clientWidth + 1);
    d.walls = [
      Math.min(...row.map((a) => a.offsetLeft)),
      Math.min(...row.map((a) => a.offsetTop)),
      Math.max(...row.map((a) => a.offsetLeft + a.offsetWidth)),
      Math.max(...row.map((a) => a.offsetTop + a.offsetHeight)),
    ];
    d.words = row.map((el) => ({
      el,
      at: [el.offsetLeft, el.offsetTop, el.offsetLeft + el.offsetWidth, el.offsetTop + el.offsetHeight],
      size: d.words.find((x) => x.el === el)?.size ?? 1,
    }));
    const { offsetLeft: l, offsetTop: t, offsetWidth: w, offsetHeight: h } = link;
    const now = !d.on || calm();
    if (drag && !now && performance.now() - d.pressed < 500 && Math.abs(l - d.s[0].to) + Math.abs(t - d.s[1].to) > 8) hop();
    send([l, t, l + w, t + h], now);
    d.on = true;
  }, [active, links, drag, hop, send, setup]);

  // After every render: whatever changed, the drop knows where to be.
  useLayoutEffect(place);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(place);
    ro.observe(el);
    // A link can change width (the font arrives) while the row itself does not.
    el.querySelectorAll(links).forEach((a) => ro.observe(a));
    return () => {
      ro.disconnect();
      live.current?.run.stop();
    };
  }, [place, links]);

  useEffect(() => {
    const el = box.current;
    if (!el || !drag) return;
    /** `off`: where on the drop it was taken, from its middle. */
    let start: { x: number; y: number; id: number; off: number } | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const all = () => [...el.querySelectorAll<HTMLElement>(links)];
    const nearest = (x: number, y: number) =>
      all().reduce<{ link: HTMLElement; d: number } | null>((best, link) => {
        const b = link.getBoundingClientRect();
        const d = Math.hypot(x - (b.left + b.width / 2), (y - (b.top + b.height / 2)) * 0.6);
        return !best || d < best.d ? { link, d } : best;
      }, null)?.link;
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || start || calm() || el.dataset.line === "false" || !(e.target as Element).closest?.(links)) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId, off: 0 };
      const { clientX, clientY } = e;
      timer = setTimeout(() => pick(clientX, clientY), HOLD);
      // On the window: a quick pull leaves the row before the first move is heard there.
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    };
    const letGo = () => {
      clearTimeout(timer);
      start = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    const pick = (x: number, y: number) => {
      clearTimeout(timer);
      const d = setup();
      if (!start || d.held || !d.on) return;
      d.held = true;
      d.hop = 0;
      const b = el.getBoundingClientRect();
      const across = start.x - b.left + el.scrollLeft - (d.s[0].x + d.s[2].x) / 2;
      // Taken by the drop itself, it keeps that grip. Taken anywhere else, it comes to the finger.
      start.off = Math.abs(across) < (d.s[2].x - d.s[0].x) / 2 ? across : 0;
      el.setPointerCapture(start.id);
      el.dataset.held = "";
      raise(LIFT);
      follow(x, y);
    };
    const follow = (x: number, y: number) => {
      const list = all();
      const over = nearest(x - (start?.off ?? 0), y);
      if (!over || !list.length) return;
      const b = el.getBoundingClientRect();
      const across = list.length < 2 || Math.abs(list[1].offsetLeft - list[0].offsetLeft) > Math.abs(list[1].offsetTop - list[0].offsetTop);
      const first = list[0];
      const last = list[list.length - 1];
      const { offsetWidth: w, offsetHeight: h } = over;
      const hold = (at: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, at));
      if (across) {
        const l = hold(x - (start?.off ?? 0) - b.left + el.scrollLeft - w / 2, first.offsetLeft, last.offsetLeft + last.offsetWidth - w);
        send([l, over.offsetTop, l + w, over.offsetTop + h]);
      } else {
        const t = hold(y - b.top - h / 2, first.offsetTop, last.offsetTop + last.offsetHeight - h);
        send([over.offsetLeft, t, over.offsetLeft + w, t + h]);
      }
    };
    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      // Let go outside the browser window: nobody told us, but no button is down any more.
      if (!e.buttons) return up(e);
      const d = setup();
      if (!d.on) return;
      if (d.held) follow(e.clientX, e.clientY);
      else if (Math.hypot(e.clientX - start.x, e.clientY - start.y) >= 6) pick(e.clientX, e.clientY);
    };
    const up = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const { off } = start;
      letGo();
      const d = setup();
      d.pressed = e.type === "pointerup" ? performance.now() : 0;
      if (!d.held) {
        // The one it is already on: it answers all the same.
        if (d.pressed && d.on && (e.target as Element).closest?.(links)?.matches(active)) hop();
        return;
      }
      d.held = false;
      d.pressed = 0;
      delete el.dataset.held;
      live.current?.lower();
      const link = e.type === "pointerup" ? nearest(e.clientX - off, e.clientY) : null;
      if (link && !link.matches(active)) link.click();
      place();
      d.run.wake();
      swallowClick(el);
    };
    // A long press on a phone is ours, not the menu for the link.
    const menu = (e: Event) => start && e.preventDefault();
    const still = (e: DragEvent) => e.preventDefault();
    el.addEventListener("pointerdown", down);
    el.addEventListener("dragstart", still);
    el.addEventListener("contextmenu", menu);
    return () => {
      el.removeEventListener("pointerdown", down);
      letGo();
      el.removeEventListener("dragstart", still);
      el.removeEventListener("contextmenu", menu);
    };
  }, [active, links, drag, hop, place, raise, send, setup]);

  return { box, pill, lift, place };
}
