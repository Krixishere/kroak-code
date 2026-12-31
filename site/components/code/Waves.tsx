"use client";

import { useEffect, useRef, useState } from "react";
import { useAsleep } from "@/lib/asleep";
import { prefs } from "@/lib/code/store";
import { SYSTEM_CALM } from "@/lib/settings";
import { useSettings, useSlow, useSystem } from "@/lib/useSettings";
import type { Waves as Drawing } from "./wave-field";

/** Where the middle of the sign is and how tall it is, as shares of the height. */
const SIGN = { textAt: 0.205, textSize: 0.3 };

/** How much of its size the sign keeps above the words of a new project, which then lie at the bottom. 0: there is no room. */
function useRoom(canvas: React.RefObject<HTMLCanvasElement | null>, on: boolean, talking: boolean) {
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const el = canvas.current;
    const words = el?.parentElement?.querySelector(".cd-start");
    if (!on || talking || !el || !words) return;
    const look = () => {
      const [first, last] = [words.firstElementChild, words.lastElementChild];
      if (!first || !last) return;
      const all = el.getBoundingClientRect();
      const tall = last.getBoundingClientRect().bottom - first.getBoundingClientRect().top;
      const end = words.getBoundingClientRect().bottom - parseFloat(getComputedStyle(words).paddingBottom);
      const share = (end - tall - all.top) / all.height / (SIGN.textAt + SIGN.textSize / 2);
      setRoom(share < 0.6 ? 0 : Math.min(1, Math.floor(share * 50) / 50));
    };
    const size = new ResizeObserver(look);
    const watch = () => {
      size.disconnect();
      for (const x of [el, words, ...words.children]) size.observe(x);
    };
    const change = new MutationObserver(watch);
    change.observe(words, { childList: true });
    watch();
    return () => {
      size.disconnect();
      change.disconnect();
    };
  }, [canvas, on, talking]);
  return room;
}

/**
 * What the conversation lies on: waves of small shapes (wave-field.ts). Before the first question they stand bright around a
 * sign cut out of them; behind a conversation they are faint, and quicker while an answer is on its way.
 */
export default function Waves({ talking, busy }: { talking: boolean; busy: boolean }) {
  const { calm, scene } = useSettings();
  const asleep = useAsleep();
  const still = useSystem(SYSTEM_CALM) || calm || scene === "still" || (asleep && !busy);
  const slow = useSlow();
  const { waves } = prefs.use();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<Drawing | null>(null);
  const on = waves && scene !== "off";
  const room = useRoom(canvas, on, talking);
  const text = talking || !room ? "" : "</>";
  const textAt = SIGN.textAt * (room || 1);
  const textSize = SIGN.textSize * (room || 1);
  const speed = busy ? 3.4 : 1;
  const light = slow && scene !== "full";

  /** For the moment the drawing arrives: it is fetched, and by then these may have changed. */
  const look = useRef({ text, textAt, textSize, speed, still, light });
  useEffect(() => {
    look.current = { text, textAt, textSize, speed, still, light };
    drawing.current?.set(look.current);
  }, [text, textAt, textSize, speed, still, light]);

  useEffect(() => {
    const el = canvas.current;
    if (!on || !el) return;
    let gone = false;
    import("./wave-field").then(
      ({ createWaves }) => {
        if (gone) return;
        drawing.current = createWaves(el, look.current);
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
