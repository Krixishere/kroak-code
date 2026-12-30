"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Hearing, HearingProblem, HearingState } from "@/lib/hearing";
import { calm as isCalm } from "@/lib/settings";

export type Voice = { state: HearingState | "off"; words: string; problem?: HearingProblem };

const SAYS: Record<Voice["state"], string> = { ready: "Getting ready", asking: "Allow the microphone", on: "Listening", off: "Nothing heard" };
export const PROBLEM: Record<HearingProblem, string> = {
  unsupported: "This browser can’t turn speech into text",
  blocked: "The microphone is blocked for this site",
  missing: "No microphone found",
  offline: "Speech needs a connection",
  silent: "Didn’t hear anything",
};

const PITCH = 5;
const DOT = 3;
const ROWS = 4;
/** A new column this often: the voice walks across the bar. */
const STEP_MS = 70;

/** The last few seconds of the voice in pixels, newest on the right. */
export function Meter({ hearing, live }: { hearing: RefObject<Hearing | null>; live: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const past = useRef<number[]>([]);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const calm = isCalm();
    const dpr = Math.min(2, devicePixelRatio || 1);
    let cols = 0;
    let raf = 0;
    let last = 0;
    let peak = 0;
    const fit = () => {
      cols = Math.max(1, Math.floor((canvas.clientWidth + PITCH - DOT) / PITCH));
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      draw();
    };
    const draw = () => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      for (let c = 0; c < cols; c++) {
        // Calm: the bar fills from the left with the level, nothing walks.
        const v = calm ? (c / cols < peak ? 1 : 0) : (past.current[past.current.length - cols + c] ?? 0);
        const lit = v < 0.06 ? 0 : Math.max(1, Math.round(v * ROWS));
        for (let r = 0; r < ROWS; r++) {
          const full = r < lit;
          const size = full ? DOT : 1;
          g.fillStyle = full ? "#fff" : "rgb(255 255 255 / 0.28)";
          g.fillRect(c * PITCH + (DOT - size) / 2, (ROWS - 1 - r) * PITCH + (DOT - size) / 2, size, size);
        }
      }
    };
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      peak = Math.max(peak, hearing.current?.level() ?? 0);
      if (t - last < STEP_MS) return;
      last = t;
      past.current.push(peak);
      if (past.current.length > 200) past.current.splice(0, 100);
      draw();
      peak = 0;
    };
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    if (live) raf = requestAnimationFrame(tick);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [hearing, live]);
  return <canvas ref={ref} className="kv-meter" aria-hidden="true" />;
}

/** Seconds since it started listening. */
export function Clock() {
  const [s, setS] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setS((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="kv-time">
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
    </span>
  );
}

/** What the text field shows while you speak: the words as they come, and the voice under them. */
export default function VoiceBar({ voice, hearing }: { voice: Voice; hearing: RefObject<Hearing | null> }) {
  const { state, words, problem } = voice;
  const line = useRef<HTMLParagraphElement>(null);
  // One line: once it is full, the newest words stay in view and the first ones leave on the left.
  useLayoutEffect(() => {
    const el = line.current;
    const text = el?.firstElementChild as HTMLElement | null;
    if (!el || !text) return;
    const past = Math.max(0, text.offsetWidth - el.clientWidth);
    text.style.transform = `translateX(${-past}px)`;
    el.dataset.past = String(past > 0);
  }, [words, state, problem]);

  return (
    <div className="kv" data-problem={problem}>
      <p ref={line} className="kv-line" aria-live={words && !problem ? "off" : "polite"}>
        {problem ? (
          <span>{PROBLEM[problem]}</span>
        ) : words ? (
          <span className="kv-words">
            {words.split(" ").map((w, i) => (
              <span key={i}>{w} </span>
            ))}
          </span>
        ) : (
          <span className="kv-hint">{SAYS[state]}</span>
        )}
      </p>
      <div className="kv-under">
        <Meter hearing={hearing} live={state === "on" && !problem} />
        {state === "on" && !problem && <Clock />}
      </div>
    </div>
  );
}
