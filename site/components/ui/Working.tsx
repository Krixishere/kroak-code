"use client";

import { useEffect, useRef } from "react";
import { calm } from "@/lib/settings";

/*
 * Three drops: something is on its way. They don't repeat one move for minutes: they rise in turn, the row swings
 * round to stand on its end, they circle, twinkle, chase each other, and flow from one into the next.
 */
type Drop = [x: number, y: number, light: number];
const TAU = Math.PI * 2;
const smooth = (k: number) => k * k * (3 - 2 * k);
const clip = (k: number) => Math.min(1, Math.max(0, k));
const noise = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** Where drop `i` is at `t` seconds, on a field from -1 to 1. */
const MOVES: ((i: number, t: number) => Drop)[] = [
  // one after the other
  (i, t) => {
    const up = Math.max(0, Math.sin(t * 5.4 - i * 0.85));
    return [(i - 1) * 0.66, -up * 0.5, 0.4 + 0.6 * up];
  },
  // the row turns by a quarter, waits, turns on
  (i, t) => {
    const k = t * 1.1;
    const a = (Math.floor(k) + smooth(clip((k % 1) * 1.7))) * (TAU / 4);
    return [(i - 1) * 0.66 * Math.cos(a), (i - 1) * 0.66 * Math.sin(a), i === 1 ? 1 : 0.62];
  },
  // round and round, breathing
  (i, t) => {
    const a = t * 3.4 + (i * TAU) / 3;
    const r = 0.56 + 0.14 * Math.sin(t * 2.6);
    return [Math.cos(a) * r, Math.sin(a) * r, 0.7 + 0.3 * Math.sin(a)];
  },
  // little lights that come and go, a bit out of line
  (i, t) => {
    const s = t * 4.2 + i * 0.37;
    const k = s % 1;
    const lit = noise(i, Math.floor(s)) > 0.4 ? Math.sin(k * Math.PI) : 0;
    return [(i - 1) * 0.66, (noise(i, 7) - 0.5) * 0.5, 0.22 + 0.78 * lit];
  },
  // one ahead, two behind it
  (i, t) => {
    const a = t * 4.6 - i * 0.72;
    return [Math.cos(a) * 0.62, Math.sin(a) * 0.62, 1 - i * 0.3];
  },
];
const EACH = 2.3;
const BLEND = 0.5;

export default function Working({ size = 18, colour }: { size?: number; /** The text's colour, if not given. */ colour?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const paint = useRef(colour);
  useEffect(() => {
    paint.current = colour;
  }, [colour]);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const k = Math.min(3, devicePixelRatio || 1);
    el.width = el.height = Math.round(size * k);
    const own = getComputedStyle(el).color;
    const still = calm();
    const start = performance.now();
    // Several on one page don't dance in step.
    const seed = Math.floor(Math.random() * 1000);
    let move = 0;
    let before = 0;
    let turn = 0;
    let raf = 0;
    const draw = (now: number) => {
      const t = Math.max(0, now - start) / 1000;
      const n = Math.floor(t / EACH);
      if (n !== turn) {
        turn = n;
        before = move;
        move = (move + 1 + Math.floor(noise(seed, n) * (MOVES.length - 1))) % MOVES.length;
      }
      const b = turn ? smooth(clip((t - turn * EACH) / BLEND)) : 1;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = paint.current ?? own;
      for (let i = 0; i < 3; i++) {
        const to = still ? ([(i - 1) * 0.66, 0, 0.7] as Drop) : MOVES[move](i, t);
        const from = b < 1 ? MOVES[before](i, t) : to;
        const [x, y, light] = to.map((v, j) => from[j] + (v - from[j]) * b);
        ctx.globalAlpha = light;
        ctx.beginPath();
        ctx.arc((size / 2) * (1 + x * 0.86), (size / 2) * (1 + y * 0.86), size * (0.088 + 0.026 * light), 0, TAU);
        ctx.fill();
      }
      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size]);
  return <canvas ref={canvas} className="cd-working" style={{ width: size, height: size }} aria-hidden="true" />;
}
