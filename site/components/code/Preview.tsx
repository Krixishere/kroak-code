"use client";

import { useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from "react";
import { tr } from "@/lib/code/i18n";
import { eyesFor, takeFilm, takeShot } from "@/lib/code/look";
import { buildPreview } from "@/lib/code/project";
import type { CodeFile, Film, Shot } from "@/lib/code/shared";
import { buildSite, siteOf } from "@/lib/code/site";

export type Line = { id: number; level: "log" | "warn" | "error"; text: string; times: number };

/**
 * The project running, in a frame of its own, an origin without a name: what a model wrote can't reach the admin around
 * it. Forms may tell the page that they were sent, and `form-action 'none'` in its policy keeps them from going anywhere. What it
 * prints comes out as messages, taken only from this very frame.
 */
export type Remote = { /** Something for the page to do: a key, counting its frames, letting somebody point at a part of it. */ tell: (what: { key: string; code: string; n: number; type: "keydown" | "keyup"; repeat?: boolean } | { fps: boolean } | { pick: boolean } | { /** An address of the project, for those that have more than one. */ go: string } | { step: -1 | 1 }) => void; focus: () => void; /** The page as it stands there now. */ shoot: () => Promise<Shot>; film: (ms: number) => Promise<Film> };

export type Told = "fps" | "pick" | "ready" | "path";

export default function Preview({ ref, files, title, onLine, onTell, onStart, onLoad, className, still }: { ref?: React.Ref<Remote>; files: CodeFile[]; title: string; /** How many frames a second it draws, the part that was pointed at, and the address it is at. */ onTell?: (what: Told, text: string) => void; onLine?: (l: Omit<Line, "id" | "times">) => void; onStart?: () => void; onLoad?: () => void; className?: string; /** Not to be pressed: a picture of itself. */ still?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  // A new list of files is a new run, with a name of its own: messages of the one before are not taken for it.
  const id = useId();
  const [now, setNow] = useState({ files, n: 0 });
  if (now.files !== files) setNow({ files, n: now.n + 1 });
  const site = siteOf(files);
  const whole = site?.kind === "other" ? null : site;
  // Plain pages are there at once. A project with libraries is put together first; the one before stays until then.
  const plain = useMemo(() => (whole ? null : buildPreview(files, `${id}${now.n}`)), [files, id, now.n, whole]);
  const [made, setMade] = useState<{ run: string; page: string } | null>(null);
  const run = whole ? (made?.run ?? "") : `${id}${now.n}`;
  const page = whole ? made?.page : plain;
  const heard = useRef({ onLine, onStart, onTell });
  useEffect(() => {
    heard.current = { onLine, onStart, onTell };
  });
  /** Where it was, so that running it again doesn't lead back to the start. */
  const at = useRef("/");
  const times = useRef(0);
  const start = useCallback(
    (n: string) => {
      if (!whole) return;
      let on = true;
      const next = `${id}${n}`;
      buildSite(files, whole, next, at.current).then(
        (page) => on && setMade({ run: next, page }),
        () => on && heard.current.onLine?.({ level: "error", text: tr("The libraries for the preview didn’t load. Run it again.") }),
      );
      return () => void (on = false);
    },
    [files, whole, id],
  );
  useEffect(() => start(String(now.n)), [start, now.n]);
  useEffect(() => {
    if (!run) return;
    heard.current.onStart?.();
    let n = 0;
    const hear = (e: MessageEvent) => {
      const d = e.data as { krixPreview?: unknown; level?: unknown; text?: unknown } | null;
      if (e.source !== frame.current?.contentWindow || d?.krixPreview !== run || typeof d.text !== "string") return;
      if (d.level === "reload") return void start(`${now.n}.${++times.current}`);
      if (d.level === "path") {
        try {
          const to: unknown = JSON.parse(d.text)[0];
          if (typeof to === "string" && to.startsWith("/")) at.current = to.slice(0, 500);
        } catch {
          return;
        }
        return heard.current.onTell?.("path", d.text.slice(0, 600));
      }
      if (d.level === "fps" || d.level === "pick" || d.level === "ready") return heard.current.onTell?.(d.level, d.text.slice(0, 400));
      // A loop that prints for ever is cut off here.
      if (++n > 500) return;
      heard.current.onLine?.({ level: d.level === "error" || d.level === "warn" ? d.level : "log", text: d.text.slice(0, 2000) });
    };
    window.addEventListener("message", hear);
    return () => window.removeEventListener("message", hear);
  }, [run, now.n, start]);
  const eyes = useRef<{ run: string; ask: ReturnType<typeof eyesFor> } | null>(null);
  const look = async <T,>(take: (ask: Awaited<ReturnType<typeof eyesFor>>, frame: HTMLIFrameElement) => Promise<T>) => {
    const f = frame.current;
    if (!f) throw new Error("no page");
    if (eyes.current?.run !== run) eyes.current = { run, ask: eyesFor(f, run) };
    return take(await eyes.current.ask, f).catch((e: unknown) => {
      // The page may have started over by itself: next time it gets new eyes.
      eyes.current = null;
      throw e;
    });
  };
  useImperativeHandle(ref, () => ({ shoot: () => look(takeShot), film: (ms) => look((ask, f) => takeFilm(ask, f, ms)), tell: (what) => frame.current?.contentWindow?.postMessage({ krixPreview: run, ...what }, "*"), focus: () => frame.current?.focus() }), [run]);
  if (whole && !page) return <div className={`cd-starting ${className ?? ""}`} role="status">{tr("Starting {0}…", whole.name)}</div>;
  if (!page) return null;
  return <iframe key={run} ref={frame} className={className} title={title} sandbox="allow-scripts allow-forms" srcDoc={page} onLoad={onLoad} referrerPolicy="no-referrer" tabIndex={still ? -1 : undefined} aria-hidden={still || undefined} />;
}

/** Holds a value back until it has been still for a moment. */
export function useSettled<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    if (!ms) return;
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return ms ? v : value;
}
