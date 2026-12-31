"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { calm, feel, loop, rubber, Spring } from "@/lib/kropla";
import AppleKnob from "./AppleKnob";
import Knob from "./Knob";
import "./apple.css";

/**
 * A slider with a drop for a knob. Held, it clears into glass and stays under the finger between the steps, stretches
 * as it runs and leans a little past the ends; let go, it settles on its step. The native slider under it has the
 * keyboard, the name and the value.
 */
export default function Slider({
  value,
  min = 0,
  max = 100,
  step = 1,
  label,
  text,
  disabled,
  apple = false,
  onChange,
}: {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  /** The value in words. */
  text?: string;
  disabled?: boolean;
  /** Drawn as Apple draws it. */
  apple?: boolean;
  onChange: (v: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [held, setHeld] = useState(false);
  const share = (value - min) / (max - min);
  // Only the first place comes from the markup: from then on the springs hold it.
  const [first] = useState(share);
  const live = useRef<{ x: Spring; run: ReturnType<typeof loop>; finger: { id: number; off: number } | null } | null>(null);
  const said = useRef(value);

  /** How far the knob can run, in px. */
  const room = () => {
    const el = box.current;
    return el ? Math.max(1, el.clientWidth - (el.lastElementChild as HTMLElement).offsetWidth) : 1;
  };
  const setup = useCallback(() => {
    if (live.current) return live.current;
    const x = new Spring(first, 0.3, 0.78, first, 0.0002);
    const run = loop((dt) => {
      const go = x.step(dt);
      const el = box.current;
      if (el) {
        const speed = Math.abs(x.v) * room();
        const past = Math.max(0, x.x - 1, -x.x) * room();
        const pull = Math.min(0.3, speed / 2600 + past / 70) * (1 - feel().frost);
        el.style.setProperty("--x", x.x.toFixed(4));
        el.style.setProperty("--long", (1 + pull).toFixed(3));
      }
      return go;
    });
    return (live.current = { x, run, finger: null });
  }, [first]);

  useLayoutEffect(() => {
    said.current = value;
    const d = live.current ?? (share === first ? null : setup());
    if (!d || d.finger) return;
    if (calm()) d.x.jump(share);
    else d.x.go(share, 0.3);
    d.run.wake();
  }, [value, share, first, setup]);
  useEffect(
    () => () => {
      live.current?.run.stop();
      live.current = null;
    },
    [],
  );

  const follow = (e: React.PointerEvent) => {
    const el = box.current;
    const d = live.current;
    if (!el || !d?.finger) return;
    const b = el.getBoundingClientRect();
    const k = el.offsetWidth / b.width;
    const w = room();
    const knob = el.clientWidth - w;
    const at = ((e.clientX - b.left) * k - d.finger.off - knob / 2) / w;
    const over = at < 0 ? at : at > 1 ? at - 1 : 0;
    d.x.to = Math.min(1, Math.max(0, at)) + rubber(over * w, 16, 0.35) / w;
    if (calm()) d.x.jump(Math.min(1, Math.max(0, at)));
    d.run.wake();
    const v = Math.min(max, Math.max(min, min + Math.round(((max - min) * at) / step) * step));
    if (v !== said.current) {
      said.current = v;
      onChange(v);
    }
  };
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0 || live.current?.finger) return;
    const el = box.current!;
    const d = setup();
    const b = el.getBoundingClientRect();
    const k = el.offsetWidth / b.width;
    const w = room();
    const knob = el.clientWidth - w;
    const off = (e.clientX - b.left) * k - (d.x.x * w + knob / 2);
    // Taken by the knob it keeps its grip; anywhere else on the groove the knob comes to the finger.
    d.finger = { id: e.pointerId, off: Math.abs(off) < knob / 2 + 4 ? off : 0 };
    d.x.setResponse(d.finger.off ? 0.12 : 0.24);
    el.setPointerCapture(e.pointerId);
    input.current?.focus({ preventScroll: true });
    setHeld(true);
    follow(e);
  };
  const up = (e: React.PointerEvent) => {
    const d = live.current;
    if (d?.finger?.id !== e.pointerId) return;
    d.finger = null;
    d.x.setResponse(0.34);
    d.x.to = (said.current - min) / (max - min);
    d.run.wake();
    setHeld(false);
  };

  return (
    <div
      ref={box}
      className={apple ? "ak-slider" : "kp-slider"}
      data-dragging={held ? "" : undefined}
      data-off={disabled || undefined}
      style={{ "--x": first } as React.CSSProperties}
      onPointerDown={down}
      // Or the browser takes the focus away from the slider again.
      onMouseDown={(e) => e.preventDefault()}
      onPointerMove={follow}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
    >
      <input ref={input} type="range" min={min} max={max} step={step} value={value} disabled={disabled} aria-label={label} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} />
      <span className={apple ? "ak-line" : "kp-groove"} aria-hidden="true" />
      <span className={apple ? "ak-slider-run" : "kp-slider-run"} aria-hidden="true">
        {apple ? <AppleKnob groove={<span className="ak-line" />} /> : <Knob held={held} />}
      </span>
    </div>
  );
}
