"use client";

import { useEffect, useRef, useState } from "react";
import { IconX } from "@/components/keyline";
import { many, tr } from "@/lib/code/i18n";

// Something to do while an answer is being written: hold to gather strength, let go to jump to the next lily pad.

type Pad = { x: number; w: number };
type Game = { pads: Pad[]; on: number; x: number; y: number; from: number; to: number; t: number; power: number; is: "sits" | "holds" | "flies" | "falls" | "over"; camera: number; score: number };
const FAR = 260;
const next = (p: Pad, score: number): Pad => {
  const w = Math.max(34, 78 - score * 2);
  return { x: p.x + p.w / 2 + w / 2 + 40 + Math.random() * Math.min(130, 50 + score * 6), w };
};
const fresh = (): Game => {
  const pads: Pad[] = [{ x: 0, w: 84 }];
  while (pads.length < 5) pads.push(next(pads[pads.length - 1], 0));
  return { pads, on: 0, x: 0, y: 0, from: 0, to: 0, t: 0, power: 0, is: "sits", camera: 0, score: 0 };
};
const best = () => {
  try {
    return Number(localStorage.getItem("krix-hop")) || 0;
  } catch {
    return 0;
  }
};

export default function Hop({ onClose }: { onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const [score, setScore] = useState(0);
  const [top, setTop] = useState(best);
  const [over, setOver] = useState(false);

  const down = () => {
    const g = game.current;
    if (!g) return;
    if (g.is === "over") {
      game.current = fresh();
      setScore(0);
      setOver(false);
    } else if (g.is === "sits") Object.assign(g, { is: "holds", power: 0 });
  };
  const up = () => {
    const g = game.current;
    if (g?.is === "holds") Object.assign(g, { is: "flies", from: g.x, to: g.x + 30 + g.power * FAR, t: 0 });
  };

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d")!;
    game.current = fresh();
    canvas.current!.focus();
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const g = game.current!;
      const dt = Math.min(40, now - last) / 1000;
      last = now;
      if (g.is === "holds") g.power = Math.min(1, g.power + dt * 0.95);
      if (g.is === "flies") {
        g.t = Math.min(1, g.t + dt / 0.46);
        g.x = g.from + (g.to - g.from) * g.t;
        g.y = Math.sin(g.t * Math.PI) * (50 + (g.to - g.from) * 0.25);
        if (g.t === 1) {
          const at = g.pads.findIndex((p) => Math.abs(p.x - g.x) <= p.w / 2 + 5);
          if (at < 0) g.is = "falls";
          else {
            g.is = "sits";
            // The middle of a pad counts double.
            if (at > g.on) g.score += (at - g.on) * (Math.abs(g.pads[at].x - g.x) < 6 ? 2 : 1);
            g.on = at;
            setScore(g.score);
            while (g.pads.length < at + 5) g.pads.push(next(g.pads[g.pads.length - 1], g.score));
          }
        }
      }
      if (g.is === "falls") {
        g.y -= dt * 190;
        if (g.y < -50) {
          g.is = "over";
          setOver(true);
          if (g.score > best()) {
            setTop(g.score);
            try {
              localStorage.setItem("krix-hop", String(g.score));
            } catch {
              /* only the record is lost */
            }
          }
        }
      }
      g.camera += (g.pads[g.on].x - g.camera) * Math.min(1, dt * 6);

      const k = devicePixelRatio || 1;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (el.width !== Math.round(w * k) || el.height !== Math.round(h * k)) Object.assign(el, { width: Math.round(w * k), height: Math.round(h * k) });
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const left = Math.min(90, w * 0.24) - g.camera;
      const water = h * 0.66;
      // Water, in the dots of this site
      ctx.fillStyle = "#fff";
      for (let y = water + 14; y < h; y += 11)
        for (let x = 6; x < w; x += 11) {
          const s = 1.2 + 1.3 * Math.max(0, Math.sin((x - left) / 60 + now / 900 + y / 30)) * (1 - (y - water) / (h - water));
          ctx.globalAlpha = 0.34 + 0.4 * (1 - (y - water) / (h - water));
          ctx.fillRect(x - s / 2, y - s / 2, s, s);
        }
      ctx.globalAlpha = 1;
      for (const p of g.pads) {
        ctx.beginPath();
        ctx.ellipse(left + p.x, water + 4, p.w / 2, 7, 0, 0, 7);
        ctx.fill();
        ctx.fillStyle = "#000";
        ctx.fillRect(left + p.x - 3, water + 2.5, 6, 3);
        ctx.fillStyle = "#fff";
      }
      if (g.is !== "over") {
        const squat = g.is === "holds" ? 1 - g.power * 0.42 : g.is === "flies" ? 1.14 : 1;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, g.is === "falls" ? water + 4 : h);
        ctx.clip();
        ctx.translate(left + g.x, water - g.y);
        ctx.scale(2 - squat, squat);
        ctx.beginPath();
        ctx.roundRect(-13, -19, 26, 19, 9);
        ctx.roundRect(-13, -26, 10, 12, 5);
        ctx.roundRect(3, -26, 10, 12, 5);
        ctx.fill();
        ctx.fillStyle = "#000";
        ctx.fillRect(-9.5, -22, 3.5, 4);
        ctx.fillRect(6.5, -22, 3.5, 4);
        ctx.restore();
      }
      if (g.is === "holds") {
        ctx.fillStyle = "rgb(255 255 255 / 0.25)";
        ctx.fillRect(left + g.x - 24, water - 48, 48, 4);
        ctx.fillStyle = "#fff";
        ctx.fillRect(left + g.x - 24, water - 48, 48 * g.power, 4);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="cd-hop">
      <header>
        <b>{score}</b>
        <span>{tr("Best")} {top}</span>
        <button type="button" className="icon-btn" aria-label={tr("Close the game")} onClick={onClose}>
          <IconX size={16} strokeWidth={2} />
        </button>
      </header>
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-label={tr("Frog hop. Hold space to gather strength, let go to jump.")}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          down();
        }}
        onPointerUp={up}
        onPointerCancel={up}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === "Escape") return onClose();
          if (e.key !== " " && e.key !== "Enter") return;
          e.preventDefault();
          if (!e.repeat) down();
        }}
        onKeyUp={(e) => (e.key === " " || e.key === "Enter") && up()}
      />
      <p aria-live="polite">{over ? tr("Splash. {0}. Press to try again.", many(score, "point")) : tr("Hold, then let go to jump.")}</p>
    </div>
  );
}
