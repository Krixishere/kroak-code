"use client";

import { useState } from "react";
import type { Line } from "./Preview";
import { tr } from "@/lib/code/i18n";

/** What a running project prints, the same line only once with how often. */
export function useLines() {
  const [lines, setLines] = useState<Line[]>([]);
  const say = (l: Omit<Line, "id" | "times">) =>
    setLines((all) => {
      const last = all.at(-1);
      if (last && last.text === l.text && last.level === l.level) return [...all.slice(0, -1), { ...last, times: last.times + 1 }];
      return [...all.slice(-199), { ...l, id: (last?.id ?? 0) + 1, times: 1 }];
    });
  return { lines, errors: lines.filter((l) => l.level === "error"), say, clear: () => setLines([]) };
}

export default function Console({ lines, onFix }: { lines: Line[]; /** Asks for the errors to be taken care of. */ onFix?: (errors: Line[]) => void }) {
  const errors = lines.filter((l) => l.level === "error");
  return (
    <div className="cd-console" role="log" aria-label={tr("Console")}>
      {!lines.length && <p>{tr("Nothing printed yet.")}</p>}
      {lines.map((l) => (
        <p key={l.id} data-level={l.level}>
          {l.text}
          {l.times > 1 && <span> ×{l.times}</span>}
        </p>
      ))}
      {errors.length > 0 && onFix && (
        <button type="button" className="btn btn-light" onClick={() => onFix(errors)}>
          {tr("Have it fixed")}
        </button>
      )}
    </div>
  );
}
