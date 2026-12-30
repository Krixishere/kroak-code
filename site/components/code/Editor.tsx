"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { highlight } from "@/lib/code/highlight";
import type { CodeFile } from "@/lib/code/shared";
import { prefs } from "@/lib/code/store";
import { tr } from "@/lib/code/i18n";

/** Text you type into, over the same text in its colours. Both have the same letters in the same places. */
export default function Editor({ file, follow, show, readOnly, wrap, font, onChange, onCaret }: { file: CodeFile; follow: boolean; /** A line to go to; a new `n` goes there again. */ show?: { line: number; n: number }; readOnly: boolean; wrap: boolean; font: number; onChange?: (t: string) => void; /** Where one writes: line and place in it. */ onCaret?: (row: number, col: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const pieces = useMemo(() => highlight(file.path, file.text), [file]);
  const rows = file.text.split("\n").length;
  const { indent, rows: numbered, line } = prefs.use();
  /** The line one writes in, while the editor has the keyboard. */
  const [at, setAt] = useState<number | null>(null);
  /** The line somebody came for flashes once. */
  const [flash, setFlash] = useState<number | null>(null);
  const look = (t: HTMLTextAreaElement) => {
    const before = t.value.slice(0, t.selectionEnd).split("\n");
    setAt(before.length);
    onCaret?.(before.length, before.at(-1)!.length + 1);
  };
  const lit = flash ?? (line && !readOnly && at !== null && at <= rows ? at : null);
  const count = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i).join("\n");
  useEffect(() => {
    if (follow && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [follow, file.text]);
  const goTo = show?.line;
  const asked = show?.n;
  useEffect(() => {
    const el = box.current;
    if (!goTo || !el) return;
    const all = el.querySelector<HTMLElement>(".cd-sheet > pre")!;
    // Broken lines have no even height, so there the place is found by measuring.
    const spot = document.createRange();
    const walk = document.createTreeWalker(all, NodeFilter.SHOW_TEXT);
    let left = goTo - 1;
    let y = 0;
    for (let t = walk.nextNode() as Text | null; t; t = walk.nextNode() as Text | null) {
      let i = 0;
      while (left && (i = t.data.indexOf("\n", i) + 1)) left--;
      if (left) continue;
      if (i >= t.data.length) continue;
      spot.setStart(t, i);
      spot.setEnd(t, i + 1);
      y = spot.getBoundingClientRect().top - all.getBoundingClientRect().top;
      break;
    }
    el.scrollTo({ top: y - el.clientHeight / 3, left: 0 });
    setFlash(goTo);
    const t = setTimeout(() => setFlash(null), 1600);
    return () => clearTimeout(t);
  }, [goTo, asked]);
  const key = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Escape first, then Tab leaves the editor: the keyboard is never caught in it.
    const t = e.currentTarget;
    if (e.key === "Escape") return void (t.dataset.leave = "1");
    if (e.key === "Enter" && !readOnly && !e.nativeEvent.isComposing && !e.ctrlKey && !e.metaKey) {
      // The next line starts where this one does, a step further in after an opening bracket.
      const before = t.value.slice(0, t.selectionStart).split("\n").at(-1)!;
      const lead = /^[ \t]*/.exec(before)![0] + (/[{([]\s*$/.test(before) ? " ".repeat(indent) : "");
      if (!lead) return;
      e.preventDefault();
      return void document.execCommand("insertText", false, `\n${lead}`);
    }
    if (e.key !== "Tab" || t.dataset.leave || e.shiftKey) return void delete t.dataset.leave;
    e.preventDefault();
    // Goes through the browser's own typing, so its undo knows about it.
    document.execCommand("insertText", false, " ".repeat(indent));
  };
  return (
    <div ref={box} className="cd-editor" data-wrap={wrap} data-follow={follow || undefined} style={{ "--font": `${font}px` } as React.CSSProperties}>
      {!wrap && numbered && (
        <pre className="cd-rows" aria-hidden="true">
          {lit === null ? (
            count(1, rows)
          ) : (
            <>
              {lit > 1 && `${count(1, lit - 1)}\n`}
              <b>{lit}</b>
              {lit < rows && `\n${count(lit + 1, rows)}`}
            </>
          )}
        </pre>
      )}
      <div className="cd-sheet" data-lit={(lit !== null && !wrap) || undefined} style={{ "--at": (lit ?? 1) - 1, tabSize: indent } as React.CSSProperties}>
        <pre aria-hidden="true">
          {pieces.map(([k, t], i) => (k ? <span key={i} className={`hl-${k}`}>{t}</span> : t))}
          {"\n"}
        </pre>
        <textarea value={file.text} readOnly={readOnly} onChange={(e) => onChange?.(e.target.value)} onKeyDown={key} onSelect={(e) => look(e.currentTarget)} onBlur={() => setAt(null)} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" wrap={wrap ? "soft" : "off"} aria-label={tr("{0}. Escape, then Tab, leaves the editor", file.path)} />
      </div>
    </div>
  );
}
