import { useEffect, useRef, useState } from "react";
import { calm } from "@/lib/settings";

/**
 * Words come from a model in clumps. This lets them out at an even pace that speeds up when more is waiting, so the
 * answer flows and is never more than a moment behind. What is there when it starts is shown at once.
 */
export function useFlow(text: string, on: boolean): string {
  const [shown, setShown] = useState(text.length);
  const all = useRef(text);
  useEffect(() => {
    all.current = text;
  }, [text]);
  const start = useRef(text.length);
  useEffect(() => {
    if (!on || calm()) return;
    let at = start.current;
    let last = performance.now();
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      const now = performance.now();
      const t = all.current;
      const behind = t.length - at;
      if (behind) {
        let to = document.hidden || behind < 0 ? t.length : Math.min(t.length, at + Math.max(1, Math.round((Math.max(120, behind * 6) * (now - last)) / 1000)));
        // Whole words only.
        while (to < t.length && /\S/.test(t[to]) && to - at < 24) to++;
        setShown((start.current = at = to));
      }
      last = now;
      timer = setTimeout(step, 36);
    };
    step();
    return () => clearTimeout(timer);
  }, [on]);
  return on && !calm() ? text.slice(0, shown) : text;
}
