"use client";

import { useEffect, useRef } from "react";
import { calm } from "@/lib/settings";

/** Nine by nine dots of light, and what they do while Kroak is busy. Every job has a pattern and a colour of its own. */
export type Pattern = "embers" | "orbit" | "swing" | "spiral" | "scan" | "wave" | "roam" | "ripple" | "frog";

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
  frog: [[14, 40, 20], [72, 206, 104], [240, 255, 236]],
};
const SHADES = 48;
const RAMP = Object.fromEntries(
  Object.entries(COLOURS).map(([k, [off, mid, hot]]) => [
    k,
    Array.from({ length: SHADES + 1 }, (_, i): Rgb => {
      const v = i / SHADES;
      const [a, b, t] = v < 0.55 ? [off, mid, v / 0.55] : [mid, hot, (v - 0.55) / 0.45];
      return a.map((c, j) => c + (b[j] - c) * t) as Rgb;
    }),
  ]),
) as Record<Pattern, Rgb[]>;
/** The colour of a pattern, for the light that runs along the words next to it. */
export const tint = (p: Pattern) => `rgb(${RAMP[p][Math.round(SHADES * 0.72)].map(Math.round).join(" ")})`;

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

/** A frog, seen from the front: it sits, and it is in the air. */
const [SITS, FLIES] = [
  [".........", ".........", ".##...##.", ".#O#.#O#.", ".#######.", ".#ooooo#.", "#########", "#.#####.#", "##.....##"],
  [".##...##.", ".#O#.#O#.", ".#######.", ".#ooooo#.", "..#####..", ".##...##.", ".#.....#.", "##.....##", "........."],
].map((rows) => rows.map((r) => [...r].map((c) => (c === "O" ? 1 : c === "#" ? 0.6 : c === "o" ? 0.32 : 0))));
const HOP = 1.7;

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
  // Who waits long enough gets to see it: it sits, blinks, ducks, and jumps.
  frog: (x, y, t) => {
    const k = (t % HOP) / HOP;
    const up = k > 0.5 && k < 0.84 ? Math.sin(((k - 0.5) / 0.34) * Math.PI) : 0;
    const low = (k > 0.4 && k <= 0.5) || (k >= 0.84 && k < 0.9) ? 1 : 0;
    const rows = up ? FLIES : SITS;
    const from = y + Math.round(up * 2) - low - (up ? 1 : 0);
    const v = rows[from]?.[x] ?? 0;
    const blinks = !up && k > 0.12 && k < 0.18 && Math.floor(t / HOP) % 2 === 0;
    return blinks && v === 1 ? 0.6 : v;
  },
};

/** The patterns that count dots, not places: they are read at whole dots only. */
const WHOLE: Pattern[] = ["embers", "spiral"];
const EACH = 3.1;
const TURN = 0.8;
/** A new pattern opens from the middle outwards, in so many seconds, and so does its colour. */
const OPENS = 0.55;
/** The light around a dot: how wide, in dots, and how strong. */
const GLOW = [[1.35, 0.1], [0.85, 0.22]];
/** How far out a dot is: 0 in the middle, 1 in the corners. */
const FAR = Array.from({ length: N * N }, (_, i) => Math.hypot((i % N) - MID, Math.floor(i / N) - MID) / Math.hypot(MID, MID));

/** `beat` changes when something arrives, such as the next thought: a ring of light runs outwards then. */
export default function Matrix({ pattern, size = 24, beat = 0, onClick }: { pattern: Pattern; /** In px. */ size?: number; beat?: number; onClick?: (e: React.MouseEvent) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef({ pattern, was: pattern, since: -9, turn: 0, from: 0, to: 0, ring: -9 });
  const wants = useRef({ pattern, beat });
  useEffect(() => {
    wants.current = { pattern, beat };
  }, [pattern, beat]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const k = Math.min(3, devicePixelRatio || 1);
    el.width = el.height = Math.round(size * k);
    const pitch = size / N;
    const still = calm();
    const s = now.current;
    /** What every dot shows now: it takes a moment to light up and longer to go out. */
    const cells = new Float32Array(N * N);
    let raf = 0;
    let last = 0;
    let beats = wants.current.beat;
    const start = performance.now() / 1000;
    /** One pattern at a place, turned with the field, which now and then goes round by a quarter or a half. */
    const read = (p: Pattern, x: number, y: number, t: number, cos: number, sin: number) => {
      if (p === "frog") return LIGHT.frog(x, y, t);
      let px = MID + (x - MID) * cos + (y - MID) * sin;
      let py = MID + (y - MID) * cos - (x - MID) * sin;
      if (WHOLE.includes(p)) {
        px = Math.min(N - 1, Math.max(0, Math.round(px)));
        py = Math.min(N - 1, Math.max(0, Math.round(py)));
      }
      return LIGHT[p](px, py, t);
    };
    const draw = (ms: number) => {
      const t = ms / 1000;
      const dt = still ? 9 : Math.min(0.05, last ? t - last : 0.016);
      last = t;
      if (wants.current.pattern !== s.pattern) Object.assign(s, { was: s.pattern, pattern: wants.current.pattern, since: t });
      if (wants.current.beat !== beats) {
        beats = wants.current.beat;
        if (t - s.ring > 0.9) s.ring = t;
      }
      const been = Math.max(0, t - start);
      const n = Math.floor(been / EACH);
      if (n !== s.turn) Object.assign(s, { turn: n, from: s.to, to: s.to + [1, -1, 2, 0][Math.floor(noise(n, 3, start) * 4)] });
      const k01 = Math.min(1, (been - s.turn * EACH) / TURN);
      const a = still ? 0 : mix(s.from, s.to, k01 * k01 * (3 - 2 * k01)) * (Math.PI / 2);
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const opens = still ? 9 : (t - s.since) / OPENS;
      const [ramp, before] = [RAMP[s.pattern], RAMP[s.was]];
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, size, size);
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const i = y * N + x;
          /** How much of the new pattern has reached this dot. */
          const here = Math.min(1, Math.max(0, opens * 1.6 - FAR[i]) / 0.6);
          let want = here && read(s.pattern, x, y, still ? 0.4 : t, cos, sin) * here;
          if (here < 1) want += read(s.was, x, y, t, cos, sin) * (1 - here) + Math.sin(here * Math.PI) * 0.35;
          if (!still && s.pattern !== "frog") {
            // A glint here and there, each for a third of a second.
            const g = t * 3 + noise(x, y, 5);
            if (noise(x, y, Math.floor(g)) > 0.978) want = Math.max(want, Math.sin((g % 1) * Math.PI) * 0.85);
            const ring = t - s.ring;
            if (ring < 0.7) want += near(FAR[i] - ring * 1.8, 0.24) * (1 - ring / 0.7) * 0.7;
          }
          want = Math.min(1, want);
          cells[i] += (want - cells[i]) * (1 - Math.exp(-dt / (want > cells[i] ? 0.045 : 0.16)));
          const v = cells[i];
          const shade = Math.round(Math.min(1, v) * SHADES);
          const [r, g, b] = here < 1 ? ramp[shade].map((c, j) => mix(before[shade][j], c, here)) : ramp[shade];
          const cx = (x + 0.5) * pitch;
          const cy = (y + 0.5) * pitch;
          // The light it throws on what is around it, softer the further out.
          if (v > 0.25)
            for (const [wide, much] of GLOW) {
              ctx.fillStyle = `rgb(${r} ${g} ${b} / ${(v - 0.25) * much})`;
              ctx.beginPath();
              ctx.arc(cx, cy, pitch * wide, 0, TAU);
              ctx.fill();
            }
          ctx.fillStyle = `rgb(${r} ${g} ${b})`;
          ctx.beginPath();
          ctx.arc(cx, cy, pitch * (0.29 + 0.14 * v), 0, TAU);
          ctx.fill();
        }
      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size]);

  return <canvas ref={canvas} className="matrix" data-pattern={pattern} style={{ width: size, height: size }} aria-hidden="true" onClick={onClick} />;
}
