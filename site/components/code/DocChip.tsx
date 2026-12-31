"use client";

import { useEffect, useRef, useState } from "react";
import { IconX } from "@/components/keyline";
import { many, tr } from "@/lib/code/i18n";
import type { Doc } from "@/lib/code/shared";
import FileIcon from "./FileIcon";

const TABLE = /\.(xlsx|xlsm|ods)$/i;
const SLIDES = /\.(pptx|odp)$/i;
/** "12 pages", "3 sheets", or how large it is. */
const about = (d: Doc) => (d.parts ? many(d.parts, TABLE.test(d.name) ? "sheet" : SLIDES.test(d.name) ? "slide" : "page") : d.size < 1000 ? `${d.size} B` : d.size < 1e6 ? `${Math.round(d.size / 1000)} KB` : `${(d.size / 1e6).toFixed(1)} MB`);

/** A file that goes along with a question. Pressed, it shows what the model reads of it. */
export default function DocChip({ doc }: { doc: Doc }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="cd-doc" aria-label={tr("{0}, open", doc.name)} title={doc.name} onClick={() => setOpen(true)}>
        <FileIcon path={doc.name} size={26} />
        <span>
          <b>{doc.name}</b>
          <small>{doc.cut ? `${about(doc)}, ${tr("the beginning fits")}` : about(doc)}</small>
        </span>
      </button>
      {open && <Reader doc={doc} onClose={() => setOpen(false)} />}
    </>
  );
}

/** One that is still being opened. */
export const Opening = ({ name }: { name: string }) => (
  <span className="cd-doc" aria-busy="true">
    <FileIcon path={name} size={26} />
    <span>
      <b>{name}</b>
      <small>{tr("Opening")}</small>
    </span>
  </span>
);

function Reader({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => box.current?.showModal(), []);
  return (
    <dialog ref={box} className="cd-sheet-window cd-viewer cd-reader" aria-label={doc.name} onClose={onClose} onClick={(e) => e.target === e.currentTarget && box.current?.close()}>
      <div className="cd-viewer-in">
        <header>
          <b>{doc.name}</b>
          <button type="button" className="icon-btn" aria-label={tr("Close")} onClick={() => box.current?.close()}>
            <IconX size={18} strokeWidth={1.75} />
          </button>
        </header>
        <p>{doc.cut ? tr("The model reads these words, the beginning of the file. The rest doesn’t fit.") : tr("The model reads these words.")}</p>
        <pre tabIndex={0}>{doc.text}</pre>
      </div>
    </dialog>
  );
}
