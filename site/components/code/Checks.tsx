"use client";

import { useEffect, useRef, useState } from "react";
import { IconBug, IconChevronLeft, IconChevronRight, IconX } from "@/components/keyline";
import { Action } from "@/components/ui/Buttons";
import { pin } from "@/lib/code/chats";
import { many, tr } from "@/lib/code/i18n";
import { fill, filmFile, filmShot } from "@/lib/code/look";
import { download } from "@/lib/code/project";
import type { Check, Film, Shot, TestId, View } from "@/lib/code/shared";
import { calm } from "@/lib/settings";
import { toast } from "@/lib/toast";
import { Mark, type Test } from "./Plan";

const NAMES: Record<TestId, string> = { run: "It starts", fit: "Computer and phone", colour: "Colours and contrast", press: "Buttons and links", pages: "Other pages" };
const SHOWS: Record<Shot["of"], string> = { computer: "On a computer", phone: "On a phone", below: "Further down", pages: "Another page", film: "Moments of a film", yours: "Your picture" };

/** How a test stands, for the last step of the plan. */
export const stands = (c: Check | undefined, running: boolean): Test | undefined => (!c ? undefined : running || c.look === "run" ? "run" : c.found.length && c.look !== "fixed" ? "bad" : "good");

const isFilm = (x: Shot | Film): x is Film => "frames" in x;

/** The test of an answer: what was tried, what it found, and the pictures. */
export default function Checks({ check: c, running, busy, onFix }: { check: Check; running: boolean; busy: boolean; onFix?: (text: string) => void }) {
  const [wide, setWide] = useState(false);
  const all: (Shot | Film)[] = [...c.shots, ...(c.film ? [c.film] : [])];
  const looks = c.look === "run" && busy;
  const n = c.found.length;
  const head = running
    ? tr("Testing")
    : looks
      ? tr("The model looks at the page")
      : n
        ? c.look === "fixed"
          ? tr("Tested, {0} found and dealt with", many(n, "fault"))
          : tr("Tested, {0} found", many(n, "fault"))
        : c.look === "fixed"
          ? tr("Tested. The model saw something to mend")
          : c.look === "good"
            ? tr("Tested and looked at, all is well")
            : tr("Tested, all is well");
  return (
    <section className="cd-check" aria-label={tr("Test")} aria-busy={running || looks}>
      <div className="cd-work-line">
        <button type="button" aria-expanded={wide} onClick={() => setWide(!wide)}>
          <span role="status">{head}</span>
          {c.ms !== undefined && <small>{(c.ms / 1000).toFixed(1)} s</small>}
          <IconChevronRight className="cd-turn" size={14} />
        </button>
        {all.length > 0 && <Shots list={all} />}
      </div>
      <div className="collapse-y" data-open={wide} inert={!wide}>
        <div>
          <ul>
            {c.rows.map((r) => (
              <li key={r.id} data-is={r.is}>
                <Mark is={r.is === "run" ? "now" : r.is === "good" ? "done" : r.is} />
                <span>{tr(NAMES[r.id])}</span>
                {r.n ? <small>{r.id === "press" ? tr("{0} pressed", r.n) : many(r.n, "page")}</small> : null}
              </li>
            ))}
          </ul>
          {c.look === "blind" && <p>{tr("This model can’t see pictures, so it only got what was measured.")}</p>}
        </div>
      </div>
      {n > 0 && (
        <ul className="cd-found">
          {c.found.map((f, i) => (
            <li key={i}>{fill(tr(f.say), f.with)}</li>
          ))}
        </ul>
      )}
      {n > 0 && c.look !== "fixed" && onFix && (
        <button type="button" className="btn btn-outline" onClick={() => onFix(`${tr("Fix what the test found:")}\n\n${c.found.map((f) => `- ${fill(tr(f.say), f.with)}`).join("\n")}`)}>
          <IconBug size={16} strokeWidth={1.75} /> {tr("Fix it")}
        </button>
      )}
    </section>
  );
}

/** Small pictures at the end of a line, the first few of them. Pressed, all of them large. */
export function Shots({ list }: { list: (Shot | Film)[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const few = list.length > 4 ? 3 : 4;
  return (
    <span className="cd-shots-row">
      {list.slice(0, few).map((x, i) => (
        <button key={i} type="button" aria-label={tr("{0}, open", isFilm(x) ? tr("A film of the page") : tr(SHOWS[x.of]))} title={isFilm(x) ? tr("A film of the page") : tr(SHOWS[x.of])} onClick={() => setOpen(i)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- taken here, a data address */}
          <img src={isFilm(x) ? x.frames[0] : x.src} alt="" />
        </button>
      ))}
      {list.length > few && (
        <button type="button" aria-label={tr("{0} more, open", list.length - few)} onClick={() => setOpen(few)}>
          +{list.length - few}
        </button>
      )}
      {open !== null && list[open] && <Viewer list={list} first={open} onClose={() => setOpen(null)} />}
    </span>
  );
}

/** Plays the pictures of a film one after the other, over and over. */
function Play({ film, still }: { film: Film; still?: boolean }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (still) return;
    const next = (i + 1) % film.frames.length;
    const t = setTimeout(() => setI(next), Math.max(30, (next ? film.at[next] : film.ms) - film.at[i]));
    return () => clearTimeout(t);
  }, [film, i, still]);
  // eslint-disable-next-line @next/next/no-img-element -- taken here, a data address
  return <img src={film.frames[i] ?? film.frames[0]} alt={tr("A film of the page")} />;
}

/** A picture the model took, in the place of its answer where it did. One that failed leaves nothing behind. */
export function Sight({ view: v, live }: { view?: View; live?: boolean }) {
  const [open, setOpen] = useState(false);
  const shot = v?.film ?? v?.shot;
  if (!shot && !(live && (!v || v.is === "run"))) return null;
  const name = v?.film ? tr("A film of the page") : tr(SHOWS[v?.shot?.of ?? "computer"]);
  return (
    <figure className="cd-sight" data-how={v?.how ?? "computer"} aria-busy={!shot}>
      {shot ? (
        <button type="button" aria-label={tr("{0}, open", name)} onClick={() => setOpen(true)}>
          {isFilm(shot) ? <Play film={shot} still={calm()} /> : (
            // eslint-disable-next-line @next/next/no-img-element -- taken here, a data address
            <img src={shot.src} width={shot.w} height={shot.h} alt="" />
          )}
        </button>
      ) : (
        <span />
      )}
      {shot && v?.at && v.at !== "/" && <figcaption>{v.at}</figcaption>}
      {open && shot && <Viewer list={[shot]} onClose={() => setOpen(false)} />}
    </figure>
  );
}

export function Thumb({ shot, onOpen }: { shot: Shot | Film; onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  const film = isFilm(shot);
  const name = film ? tr("A film of the page") : (shot.path ?? tr(SHOWS[shot.of]));
  return (
    <>
      <button type="button" className="cd-thumb" aria-label={tr("{0}, open", name)} title={name} onClick={onOpen ?? (() => setOpen(true))}>
        {film ? <Play film={shot} still={calm()} /> : (
          // eslint-disable-next-line @next/next/no-img-element -- taken here, a data address
          <img src={shot.src} width={shot.w} height={shot.h} alt="" />
        )}
        {film && <small>{(shot.ms / 1000).toFixed(0)} s</small>}
      </button>
      {open && <Viewer list={[shot]} onClose={() => setOpen(false)} />}
    </>
  );
}

/** One picture or film, large: to keep, or to ask about. */
export function Viewer({ list, first = 0, name = "page", onClose }: { list: (Shot | Film)[]; first?: number; name?: string; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(first);
  useEffect(() => box.current?.showModal(), []);
  const x = list[Math.min(at, list.length - 1)];
  const film = isFilm(x);
  const step = (by: number) => setAt((at + by + list.length) % list.length);
  const ask = async () => {
    const shot = film ? await filmShot(x) : x;
    if (!shot) throw new Error();
    pin([shot]);
    box.current?.close();
    toast(tr("It goes along with your next question"));
  };
  return (
    <dialog
      ref={box}
      className="cd-sheet-window cd-viewer"
      aria-label={film ? tr("A film of the page") : tr(SHOWS[x.of])}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && box.current?.close()}
      onKeyDown={(e) => {
        if (list.length > 1 && (e.key === "ArrowLeft" || e.key === "ArrowRight")) step(e.key === "ArrowLeft" ? -1 : 1);
      }}
    >
      <div className="cd-viewer-in">
        <header>
          <b>{film ? tr("A film of the page") : tr(SHOWS[x.of])}</b>
          <button type="button" className="icon-btn" aria-label={tr("Close")} onClick={() => box.current?.close()}>
            <IconX size={18} strokeWidth={1.75} />
          </button>
        </header>
        <div className="cd-viewer-art">
          {film ? <Play key={at} film={x} /> : (
            // eslint-disable-next-line @next/next/no-img-element -- taken here, a data address
            <img src={x.src} alt={tr(SHOWS[x.of])} />
          )}
        </div>
        <footer>
          {list.length > 1 && (
            <span>
              <button type="button" className="icon-btn" aria-label={tr("The one before")} onClick={() => step(-1)}>
                <IconChevronLeft size={18} strokeWidth={1.75} />
              </button>
              {tr("{0} of {1}", at + 1, list.length)}
              <button type="button" className="icon-btn" aria-label={tr("The next one")} onClick={() => step(1)}>
                <IconChevronRight size={18} strokeWidth={1.75} />
              </button>
            </span>
          )}
          <Action className="btn-outline" action={ask} labels={{ label: tr("Ask about it"), busyLabel: tr("Adding it"), doneLabel: tr("Added"), failLabel: tr("It didn’t work") }} />
          <Action
            className="btn-outline"
            action={async () => {
              if (!film) return download(x.src, `${name}-${x.of}.jpg`);
              const { file, name: kind } = await filmFile(x);
              download(file, `${name}.${kind}`);
            }}
            labels={{ label: tr("Download"), busyLabel: tr("Making the file"), doneLabel: tr("Downloaded"), failLabel: tr("It didn’t work") }}
          />
        </footer>
      </div>
    </dialog>
  );
}
