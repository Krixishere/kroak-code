"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { calm, feel, loop, rubber, Spring, swallowClick } from "@/lib/kropla";
import AppleKnob from "./AppleKnob";
import Knob from "./Knob";
import "./apple.css";

/**
 * The picture of a switch, for inside a `role="switch"` button. Press the button and the knob clears into glass; press
 * the knob itself and you can also slide it across. The button's own click does the switching either way.
 */
export default function Switch({ on, size, apple = false }: { on: boolean; /** Height in px, 26 by default. */ size?: number; /** Drawn as Apple draws it. */ apple?: boolean }) {
  const root = useRef<HTMLSpanElement>(null);
  const run = useRef<HTMLSpanElement>(null);
  const [held, setHeld] = useState(false);
  /** The side the knob is over while it is dragged. */
  const [over, setOver] = useState<boolean | null>(null);
  const now = useRef(on);
  const live = useRef<{ x: Spring; paint: () => void; run: ReturnType<typeof loop>; down: boolean } | null>(null);

  const far = () => (root.current && run.current ? root.current.clientWidth - run.current.offsetWidth - run.current.offsetLeft * 2 : 0);
  const setup = useCallback((at: boolean) => {
    if (live.current) return live.current;
    const x = new Spring(at ? far() : 0, apple ? 0.36 : 0.3, apple ? 0.8 : 0.72);
    const paint = () => {
      const el = run.current;
      if (!el) return;
      // The same drop, longer the faster it goes.
      const pull = Math.min(0.26, Math.abs(x.v) / (apple ? 900 : 1400)) * (1 - feel().frost);
      if (apple) root.current?.style.setProperty("--at", `${x.x}px`);
      else el.style.translate = `${x.x}px`;
      el.style.scale = `${1 + pull} ${1 - pull / 2}`;
    };
    const moving = loop((dt) => {
      const go = x.step(dt);
      paint();
      // Apple's is glass for as long as it runs, the keyboard's doing too, and white again while it still settles.
      if (apple && !live.current?.down) setHeld(Math.abs(x.to - x.x) > 1.5 || Math.abs(x.v) > 60);
      if (go || live.current?.down) return go;
      // At rest the stylesheet has the last word.
      root.current?.style.removeProperty("--at");
      run.current?.style.removeProperty("translate");
      run.current?.style.removeProperty("scale");
      setHeld(false);
      return false;
    });
    return (live.current = { x, paint, run: moving, down: false });
  }, [apple]);

  useLayoutEffect(() => {
    if (now.current === on) return;
    const d = setup(now.current);
    now.current = on;
    if (calm()) d.x.jump(on ? far() : 0);
    else {
      d.paint();
      d.x.to = on ? far() : 0;
    }
    d.run.wake();
  }, [on, setup]);

  useEffect(() => {
    const el = root.current;
    const host = el?.closest<HTMLElement>('[role="switch"]');
    if (!el || !host) return;
    let start: { x: number; id: number; from: number; knob: boolean; moved: boolean } | null = null;
    let side = now.current;
    let late: ReturnType<typeof setTimeout> | undefined;
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || start || calm() || host.matches(":disabled, [aria-disabled]")) return;
      clearTimeout(late);
      const d = setup(now.current);
      d.down = true;
      start = { x: e.clientX, id: e.pointerId, from: d.x.x, knob: el.contains(e.target as Node), moved: false };
      side = now.current;
      setHeld(true);
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    };
    const move = (e: PointerEvent) => {
      if (!start?.knob || e.pointerId !== start.id) return;
      if (!e.buttons) return up(e);
      const by = e.clientX - start.x;
      if (!start.moved && Math.abs(by) < 4) return;
      start.moved = true;
      const d = setup(now.current);
      const room = far();
      // A page set to grow (zoom) moves fewer of its own pixels under the same finger.
      const k = el.offsetWidth / el.getBoundingClientRect().width;
      const at = start.from + by * k;
      d.x.setResponse(0.14);
      d.x.to = at < 0 ? rubber(at, 12, 0.4) : at > room ? room + rubber(at - room, 12, 0.4) : at;
      side = at > room / 2;
      setOver(side);
      d.run.wake();
    };
    const letGo = () => {
      start = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    const up = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const { moved } = start;
      letGo();
      const d = setup(now.current);
      d.down = false;
      d.x.setResponse(apple ? 0.36 : 0.3);
      if (moved) {
        if (e.type === "pointerup") swallowClick(host);
        else side = now.current;
        d.x.to = side ? far() : 0;
        if (side !== now.current) host.click();
        d.run.wake();
      }
      // By now the click has been heard. Whatever came of it, the knob ends where the switch says.
      late = setTimeout(() => {
        setOver(null);
        d.x.to = now.current ? far() : 0;
        d.run.wake();
      }, 90);
    };
    host.addEventListener("pointerdown", down);
    return () => {
      clearTimeout(late);
      letGo();
      host.removeEventListener("pointerdown", down);
      live.current?.run.stop();
      live.current = null;
    };
  }, [setup, apple]);

  if (apple)
    return (
      <span ref={root} className="ak-sw" data-on={over ?? on} data-dragging={held ? "" : undefined} aria-hidden="true">
        <span className="ak-track" />
        <span ref={run} className="ak-sw-run">
          <AppleKnob groove={<span className="ak-track" />} />
        </span>
      </span>
    );
  return (
    <span ref={root} className="kp-sw" data-on={over ?? on} data-dragging={held ? "" : undefined} aria-hidden="true" style={size ? ({ "--h": `${size}px` } as React.CSSProperties) : undefined}>
      <span ref={run} className="kp-sw-run">
        <Knob held={held} />
      </span>
    </span>
  );
}
