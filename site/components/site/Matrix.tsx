"use client";

import { useEffect, useRef } from "react";
import { calm } from "@/lib/settings";

/** Nine by nine dots of light, and what they do while Kroak is busy. Every job has a pattern and a colour of its own. */
export type Pattern = "embers" | "orbit" | "swing" | "spiral" | "scan" | "wave" | "roam" | "ripple";

type Rgb = [number, number, number];
/** From a dot that is out, over its colour, to one at full light. */
const COLOURS: Record<Pattern, [Rgb, Rgb, Rgb]> = {
  embers: [[62, 16, 14], [255, 72, 56], [255, 240, 234]],
  orbit: [[14, 32, 58], [58, 146, 255], [232, 247, 255]],
  swing: [[34, 24, 62], [146, 98, 255], [246, 238, 255]],
  spiral: [[10, 34, 60], [34, 130, 255], [214, 247, 255]],
  scan: [[56, 28, 8], [255, 132, 24], [255, 246, 196]],
  wave: [[12, 44, 38], [38, 208, 158], [230, 255, 246]],
  roam: [[52, 18, 30], [255, 92, 138], [255, 238, 243]],
  ripple: [[50, 32, 8], [245, 166, 35], [255, 247, 222]],
};
const SHADES = 48;
const RAMP = Object.fromEntries(
  Object.entries(COLOURS).map(([k, [off, mid, hot]]) => [
    k,
    Array.from({ length: SHADES + 1 }, (_, i) => {
      const v = i / SHADES;
      const [a, b, t] = v < 0.55 ? [off, mid, v / 0.55] : [mid, hot, (v - 0.55) / 0.45];
      return `rgb(${a.map((c, j) => Math.round(c + (b[j] - c) * t)).join(" ")})`;
    }),
  ]),
) as Record<Pattern, string[]>;
/** The colour of a pattern, for the light that runs along the words next to it. */
export const tint = (p: Pattern) => RAMP[p][Math.round(SHADES * 0.72)];

const N = 9;
const MID = (N - 1) / 2;
const TAU = Math.PI * 2;
/** Light around a point: 1 in the middle, gone at `r`. */
const near = (d: number, r: number) => Math.max(0, 1 - Math.abs(d) / r);
const wrap = (x: number) => x - Math.floor(x);
/** A number from 0 to 1 that is always the same for the same place and moment. */
const noise = (x: number, y: number, t: number) => wrap(Math.sin(x * 127.1 + y * 311.7 + t * 74.7) * 43758.5453);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** The way inwards, ring after ring. */
const SPIRAL = (() => {
  const at = new Array<number>(N * N).fill(0);
  let i = 0;
  for (let ring = 0; ring <= MID; ring++) {
    const a = ring;
    const b = N - 1 - ring;
    if (a === b) at[a * N + a] = i++;
    for (let x = a; x < b; x++) at[a * N + x] = i++;
    for (let y = a; y < b; y++) at[y * N + b] = i++;
    for (let x = b; x > a; x--) at[b * N + x] = i++;
    for (let y = b; y > a; y--) at[y * N + a] = i++;
  }
  return at;
})();

/** How bright a dot is (0 to 1) at `t` seconds. */
const LIGHT: Record<Pattern, (x: number, y: number, t: number) => number> = {
  // Warm ash: every dot drifts from one brightness to the next, the bright ones huddle around a spot that wanders.
  embers: (x, y, t) => {
    const s = t * 2.2 + noise(x, y, 0) * 3;
    const k = s % 1;
    const own = mix(noise(x, y, Math.floor(s)), noise(x, y, Math.floor(s) + 1), k * k * (3 - 2 * k));
    const d = Math.hypot(x - MID - Math.sin(t * 1.3) * 2.6, y - MID - Math.cos(t * 0.9) * 2.6);
    return own ** 2 * (0.25 + near(d, 5));
  },
  // Four lights on a ring; it turns while it breathes.
  orbit: (x, y, t) => {
    const r = 2.3 + 1.2 * Math.sin(t * 1.6);
    const d = near(Math.hypot(x - MID, y - MID) - r, 0.9);
    const a = wrap(((Math.atan2(y - MID, x - MID) - t * 1.5) / TAU) * 4);
    return d * (0.28 + 0.9 * near(Math.min(a, 1 - a), 0.24));
  },
  // Two arcs swing from the top down both sides, meet, and swing back.
  swing: (x, y, t) => {
    const ax = x - MID;
    const ay = y - MID;
    const at = (Math.PI / 2) * (1 - Math.cos(t * 1.9));
    const here = Math.abs(Math.atan2(ax, -ay));
    const ring = near(Math.hypot(ax, ay) - 3.6, 1.3);
    return Math.max(ring * near(here - at, 0.95) * 1.15, near(Math.hypot(ax, ay), 0.9) * (0.45 + 0.4 * Math.sin(t * 3.8)));
  },
  // A comet winds inwards along the edge and starts again.
  spiral: (x, y, t) => {
    const behind = ((t * 34) % (N * N + 22)) - SPIRAL[y * N + x];
    return behind < 0 ? 0 : near(behind, 17) ** 1.4;
  },
  // It feels its way along the middle line, and what it finds opens up in front of it.
  scan: (x, y, t) => {
    const k = (t * 0.75) % 1;
    const head = k * (N + 5) - 2;
    const wide = 0.8 + Math.max(0, Math.sin(k * Math.PI)) ** 2 * 3.4;
    return near(Math.max(0, x > head ? (x - head) * 2.6 : (head - x) * 0.42), 1) * near(y - MID, wide + 0.6);
  },
  // A line that writes itself as a wave.
  wave: (x, y, t) => {
    const line = MID + Math.sin(x * 0.85 - t * 4.2) * 2.7 * Math.sin(((x + 1) / (N + 1)) * Math.PI);
    return near(y - line, 1.15) * (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(x * 0.7 - t * 2.4)));
  },
  // A drop: one light in the middle, then the ring that runs from it.
  ripple: (x, y, t) => {
    const k = (t * 0.62) % 1;
    const d = Math.hypot(x - MID, y - MID);
    return Math.max(near(d - k * 6.4, 0.95) * (1 - k) ** 0.7, near(d, 0.8) * Math.max(0, 1 - k * 2.6));
  },
  // A few lights walk the edge, each at its own pace.
  roam: (x, y, t) => {
    let most = 0;
    for (let i = 0; i < 3; i++) {
      const a = t * (0.9 + i * 0.23) + i * 2.1;
      const px = MID + Math.max(-1, Math.min(1, Math.cos(a) * 1.35)) * (MID - 0.5);
      const py = MID + Math.max(-1, Math.min(1, Math.sin(a) * 1.35)) * (MID - 0.5);
      most = Math.max(most, near(Math.hypot(x - px, y - py), 1.5));
    }
    return most;
  },
};

/** The patterns that count dots, not places: they are read at whole dots only. */
const WHOLE: Pattern[] = ["embers", "spiral"];
const EACH = 3.1;
const TURN = 0.8;

export default function Matrix({ pattern, size = 24 }: { pattern: Pattern; /** In px. */ size?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  /** What every dot shows now: it takes a moment to light up and longer to go out, also from one pattern to the next. */
  const lit = useRef(new Float32Array(N * N));

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const k = Math.min(3, devicePixelRatio || 1);
    el.width = el.height = Math.round(size * k);
    const pitch = size / N;
    const light = LIGHT[pattern];
    const ramp = RAMP[pattern];
    const still = calm();
    const cells = lit.current;
    let raf = 0;
    let last = 0;
    // Now and then the whole field turns, by a quarter or a half, one way or the other.
    const start = performance.now();
    const whole = WHOLE.includes(pattern);
    let turn = 0;
    let from = 0;
    let to = 0;
    const draw = (now: number) => {
      const dt = still ? 1 : Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const t = now / 1000;
      const been = Math.max(0, now - start) / 1000;
      const n = Math.floor(been / EACH);
      if (n !== turn) {
        turn = n;
        from = to;
        to += [1, -1, 2, 0][Math.floor(noise(n, 3, start) * 4)];
      }
      const k01 = Math.min(1, (been - turn * EACH) / TURN);
      const a = still ? 0 : mix(from, to, k01 * k01 * (3 - 2 * k01)) * (Math.PI / 2);
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const i = y * N + x;
          let px = MID + (x - MID) * cos + (y - MID) * sin;
          let py = MID + (y - MID) * cos - (x - MID) * sin;
          if (whole) {
            px = Math.min(N - 1, Math.max(0, Math.round(px)));
            py = Math.min(N - 1, Math.max(0, Math.round(py)));
          }
          // A glint here and there, each for a third of a second.
          const g = t * 3 + noise(x, y, 5);
          const glint = !still && noise(x, y, Math.floor(g)) > 0.978 ? Math.sin((g % 1) * Math.PI) * 0.85 : 0;
          const want = Math.min(1, Math.max(glint, light(px, py, still ? 0.8 : t)));
          cells[i] += (want - cells[i]) * (1 - Math.exp(-dt / (want > cells[i] ? 0.045 : 0.16)));
          const v = cells[i];
          const cx = (x + 0.5) * pitch;
          const cy = (y + 0.5) * pitch;
          ctx.fillStyle = ramp[Math.round(Math.min(1, v) * SHADES)];
          if (v > 0.3) {
            ctx.globalAlpha = (v - 0.3) * 0.32;
            ctx.beginPath();
            ctx.arc(cx, cy, pitch * 0.9, 0, TAU);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(cx, cy, pitch * (0.33 + 0.07 * v), 0, TAU);
          ctx.fill();
        }
      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [pattern, size]);

  return <canvas ref={canvas} className="matrix" style={{ width: size, height: size }} aria-hidden="true" />;
}
