"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { PROBLEM } from "@/components/site/VoiceBar";
import { hear, type Hearing } from "@/lib/hearing";
import { toast } from "@/lib/toast";
import { prefs } from "./store";
import { say, tr } from "./i18n";

export type Dictation = {
  /** "tidy": it is over, and the words are being put right. */
  state: "off" | "ready" | "asking" | "on" | "tidy";
  /** What was heard so far. */
  words: string;
  hearing: RefObject<Hearing | null>;
  start: () => void;
  finish: () => void;
  /** Throws the words away. While they are put right it only ends that: they stay as heard. */
  cancel: () => void;
};

/** Speaking instead of typing. The browser listens, and the AI makes of it what one would have written. */
export function useDictation(opts: { before: () => string; files: () => string[]; onText: (text: string, heard: string) => void }): Dictation {
  const [now, setNow] = useState<Pick<Dictation, "state" | "words">>({ state: "off", words: "" });
  const hearing = useRef<Hearing | null>(null);
  const tidying = useRef<AbortController | null>(null);
  const latest = useRef(opts);
  useEffect(() => {
    latest.current = opts;
  });

  const finish = useCallback(async () => {
    const h = hearing.current;
    if (!h || tidying.current) return;
    const ctrl = (tidying.current = new AbortController());
    setNow((n) => ({ ...n, state: "tidy" }));
    const heard = await h.stop();
    hearing.current = null;
    let text = heard;
    const { tidy } = prefs.get();
    if (heard && tidy !== "off" && !ctrl.signal.aborted) {
      setNow({ state: "tidy", words: heard });
      try {
        const res = await fetch("/api/admin/code/dictate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: heard, style: tidy, before: latest.current.before(), files: latest.current.files() }),
          signal: ctrl.signal,
        });
        const out = (await res.json().catch(() => null)) as { text?: string; error?: string } | null;
        if (!res.ok || !out?.text) throw new Error(out?.error ?? "The site didn’t answer.");
        text = out.text;
      } catch (e) {
        if (!ctrl.signal.aborted) toast.info(tr("Kept as heard. {0}", say(e instanceof TypeError || !(e instanceof Error) ? "Couldn’t reach the site." : e.message)));
      }
    }
    // The page was left meanwhile.
    if (tidying.current !== ctrl) return;
    tidying.current = null;
    setNow({ state: "off", words: "" });
    if (text) latest.current.onText(text, heard);
    else toast.info(tr(PROBLEM.silent));
  }, []);

  const start = useCallback(() => {
    if (hearing.current || tidying.current) return;
    setNow({ state: "ready", words: "" });
    hearing.current = hear({
      lang: prefs.get().talk || navigator.language || "en-US",
      long: true,
      onState: (state) => setNow((n) => ({ ...n, state })),
      onWords: (words) => setNow((n) => ({ ...n, words })),
      onQuiet: () => void finish(),
      onProblem: (problem) => {
        hearing.current = null;
        setNow({ state: "off", words: "" });
        toast.error(tr(PROBLEM[problem]));
      },
    });
  }, [finish]);

  const cancel = useCallback(() => {
    if (tidying.current) return tidying.current.abort();
    hearing.current?.cancel();
    hearing.current = null;
    setNow({ state: "off", words: "" });
  }, []);

  const speaking = now.state !== "off";
  useEffect(() => {
    if (!speaking) return;
    const onKey = (e: KeyboardEvent) => {
      // Someone writing elsewhere meanwhile, in the code for one, keeps their keys.
      if (e.target instanceof Element && e.target !== document.body && !e.target.closest(".cd-box")) return;
      if (e.key !== "Escape" && (e.key !== "Enter" || e.target instanceof HTMLButtonElement)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") cancel();
      else void finish();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [speaking, cancel, finish]);
  useEffect(
    () => () => {
      hearing.current?.cancel();
      hearing.current = null;
      tidying.current?.abort();
      tidying.current = null;
    },
    [],
  );

  return { ...now, hearing, start, finish: () => void finish(), cancel };
}
