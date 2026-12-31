"use client";

import { useEffect, useRef } from "react";
import { calm } from "@/lib/settings";

/*
 * Something is on its way: six flat drops go round. Every other one shoots through the middle and melts into the drop
 * across from it, three big ones come apart again, and in the end all of them fall into one and burst out of it.
 *
 * Numbers are in frames of 1/25 s and on a field from -64 to 64.
 */
type Key = [frame: number, value: number];
const LOOP = 214;
/** Where the two rounds of jumps begin, with the drop that goes first. */
const JUMPS = [
  [-1.3, 0],
  [105.8, 3],
];
const FLIGHT = 6;
const APART = 18;
/** How far from the middle they go round. */
const REACH: Key[] = [[0, 33], [6, 33], [18, 36], [36, 36], [60, 32], [80, 28.5], [92, 30], [107, 33], [125, 36], [140, 35], [152, 33], [164, 31], [168, 22], [180, 24], [184, 34], [192, 30], [LOOP, 33]];
/** 1: all of them are one drop in the middle. */
const ONE: Key[] = [[0, 0], [163.5, 0], [168, 1], [180.2, 1], [183.2, 0], [LOOP, 0]];
/** How big that drop is. */
const CORE: Key[] = [[0, 20], [167, 20], [176, 15.5], [181, 23], [LOOP, 23]];

const TAU = Math.PI * 2;
const smooth = (k: number) => k * k * (3 - 2 * k);
const clip = (k: number) => Math.min(1, Math.max(0, k));
const at = (keys: Key[], f: number) => {
  const i = Math.max(1, keys.findIndex(([x]) => x >= f));
  const [[a, from], [b, to]] = [keys[i - 1], keys[i]];
  return from + (to - from) * smooth(clip((f - a) / (b - a)));
};

type Drop = { x: number; y: number; r: number; /** Its long side: which way and how long. */ cos: number; sin: number; long: number };
/** The six drops at a frame. */
function drops(f: number): Drop[] {
  /** How far each one is on its way to the other side. */
  const over = [0, 0, 0, 0, 0, 0];
  for (const [start, first] of JUMPS)
    for (let n = 0; n < 3; n++) {
      const t = (f - start - n * FLIGHT + LOOP) % LOOP;
      if (t > 0 && t < APART + FLIGHT) over[(first + n * 2) % 6] = smooth(clip(t / FLIGHT)) - smooth(clip((t - APART) / FLIGHT));
    }
  const one = at(ONE, f);
  const reach = at(REACH, f);
  return over.map((gone, i) => {
    /** How much of the drop across has melted into this one, or this one into that. */
    const both = smooth(clip((Math.max(gone, over[(i + 3) % 6]) - 0.6) / 0.4));
    const a = (i / 6 - f / LOOP) * TAU;
    const out = (reach + 7 * both) * (1 - 2 * gone) * (1 - one);
    const wobble = Math.sin((f / LOOP) * TAU * 2 + i * 2.1) * (1 - one);
    const lie = a + Math.PI / 2 + wobble * 0.5;
    return {
      x: Math.cos(a) * out,
      y: Math.sin(a) * out,
      r: 10 * (1 + 0.36 * both) * (1 - one) + at(CORE, f) * one,
      cos: Math.cos(lie),
      sin: Math.sin(lie),
      long: 1 + (0.09 + 0.07 * wobble) * (1 - one),
    };
  });
}

/** How softly they run into each other. */
const MELT = 1.7;
/** Paints them as one shape: where two come close, a neck grows between them. */
function paint(px: Uint8ClampedArray, w: number, all: Drop[]) {
  const unit = 128 / w;
  for (let y = 0, i = 3; y < w; y++)
    for (let x = 0; x < w; x++, i += 4) {
      let near = 0;
      for (const d of all) {
        const dx = (x + 0.5) * unit - 64 - d.x;
        const dy = (y + 0.5) * unit - 64 - d.y;
        const u = (dx * d.cos + dy * d.sin) / d.long;
        const v = (dy * d.cos - dx * d.sin) * d.long;
        const gap = Math.sqrt(u * u + v * v) - d.r;
        if (gap < 14) near += Math.exp(-gap / MELT);
      }
      px[i] = near ? 255 * clip(0.5 + (MELT * Math.log(near)) / unit) : 0;
    }
}

export default function Working({ size = 18 }: { size?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const w = Math.round(size * Math.min(3, window.devicePixelRatio || 1));
    el.width = el.height = w;
    const image = ctx.createImageData(w, w);
    const show = (f: number) => {
      paint(image.data, w, drops(f));
      ctx.putImageData(image, 0, 0);
      ctx.fillRect(0, 0, w, w);
    };
    ctx.globalCompositeOperation = "source-in";
    /** The colour of the words around it. It can change under the pointer. */
    const dye = () => (ctx.fillStyle = getComputedStyle(el).color);
    dye();
    if (calm()) return show(LOOP - 40);
    const start = performance.now();
    let n = 0;
    let raf = requestAnimationFrame(function draw(now) {
      if (++n % 20 === 0) dye();
      show((Math.max(0, now - start) / 40 + 40) % LOOP);
      raf = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(raf);
  }, [size]);
  return <canvas ref={canvas} className="cd-working" style={{ width: size, height: size }} aria-hidden="true" />;
}
