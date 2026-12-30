"use client";

import { IconWand } from "@/components/keyline";
import { useEffect, useRef, useState, type RefObject } from "react";
import { ACTION_FENCE } from "@/lib/kroak-actions";
import { showable } from "@/lib/kroak-next";
import Markdown from "./Markdown";
import { calm as isCalm } from "@/lib/settings";
import type { Cost } from "@/lib/tally";

/** What has arrived so far. A ref, not state: only this component redraws as words come in, not the whole panel. */
export type Stream = { text: string; /** The model's thoughts, when it shares them. */ thought: string; done: boolean; onShown?: () => void; /** When it was asked, the tokens that went in, and the price: for the numbers next to "Thinking". */ since: number; read: number; cost?: Cost };

/**
 * An answer while it is being written. Models send words in clumps, so they are let out at an even pace that speeds
 * up when more is waiting: the text flows instead of jumping, and never falls more than a moment behind.
 */
export default function LiveReply({ stream, onGrow, waiting, thinking }: { stream: RefObject<Stream>; onGrow: () => void; waiting: React.ReactNode; thinking: boolean }) {
  const [shown, setShown] = useState("");
  const grow = useRef(onGrow);
  useEffect(() => {
    grow.current = onGrow;
  });
  useEffect(() => {
    grow.current();
  }, [shown]);

  useEffect(() => {
    const calm = isCalm();
    let at = 0;
    let last = performance.now();
    let raf = 0;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      const s = stream.current;
      const now = performance.now();
      const behind = s.text.length - at;
      if (behind > 0) {
        // About 90 characters a second, more when a lot is waiting or the reply has ended.
        const rate = Math.max(90, behind * (s.done ? 9 : 3.2));
        let to = calm || document.hidden ? s.text.length : Math.min(s.text.length, at + Math.max(1, Math.round((rate * (now - last)) / 1000)));
        // Whole words only.
        while (to < s.text.length && /\S/.test(s.text[to]) && to - at < 24) to++;
        at = to;
        setShown(s.text.slice(0, at));
      }
      last = now;
      if (s.done && at >= s.text.length) return s.onShown?.();
      // Around 25 redraws a second is smooth for text; a hidden tab gets no frames, so it runs on the timer alone.
      timer = setTimeout(() => (document.hidden ? step() : (raf = requestAnimationFrame(step))), 36);
    };
    step();
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [stream]);

  const { text, drafting } = showable(shown, ACTION_FENCE);
  if (!text.trim() && !drafting) return waiting;
  return (
    <div className="kroak-live" data-thinking={thinking || undefined} aria-busy="true">
      {text.trim() && <Markdown text={text} className="kroak-reply" />}
      {drafting && (
        <p className="kroak-drafting">
          <IconWand size={14} strokeWidth={1.8} /> Preparing the change
        </p>
      )}
      {/* Between two rounds: some words are out, and it is looking something up again */}
      {thinking && !drafting && waiting}
    </div>
  );
}
