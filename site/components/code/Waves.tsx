"use client";

import { useEffect, useRef } from "react";
import { useAsleep } from "@/lib/asleep";
import { prefs } from "@/lib/code/store";
import { SYSTEM_CALM } from "@/lib/settings";
import { useSettings, useSlow, useSystem } from "@/lib/useSettings";
import type { Waves as Drawing } from "./wave-field";

/**
 * What the conversation lies on: waves of small shapes (wave-field.ts). Before the first question they stand bright around a
 * sign cut out of them; behind a conversation they are faint, and quicker while an answer is on its way.
 */
export default function Waves({ talking, busy }: { talking: boolean; busy: boolean }) {
  const { calm, scene } = useSettings();
  const asleep = useAsleep();
  const still = useSystem(SYSTEM_CALM) || calm || scene === "still" || (asleep && !busy);
  const slow = useSlow();
  const tall = useSystem("(min-height: 720px)");
  const { waves } = prefs.use();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<Drawing | null>(null);
  const on = waves && scene !== "off";
  const text = talking || !tall ? "" : "</>";
  const speed = busy ? 3.4 : 1;
  const light = slow && scene !== "full";

  /** For the moment the drawing arrives: it is fetched, and by then these may have changed. */
  const look = useRef({ text, speed, still, light });
  useEffect(() => {
    look.current = { text, speed, still, light };
    drawing.current?.set(look.current);
  }, [text, speed, still, light]);

  useEffect(() => {
    const el = canvas.current;
    if (!on || !el) return;
    let gone = false;
    import("./wave-field").then(
      ({ createWaves }) => {
        if (gone) return;
        drawing.current = createWaves(el, { ...look.current, textAt: 0.205, textSize: 0.3 });
        el.dataset.ready = String(Boolean(drawing.current));
      },
      () => {},
    );
    return () => {
      gone = true;
      drawing.current?.dispose();
      drawing.current = null;
    };
  }, [on]);

  return on ? <canvas ref={canvas} className="cd-waves" data-sign={Boolean(text)} data-talking={talking} aria-hidden="true" /> : null;
}
