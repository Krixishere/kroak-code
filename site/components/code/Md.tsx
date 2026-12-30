"use client";

import Markdown, { type Words } from "@/components/site/Markdown";
import { lang, tr } from "@/lib/code/i18n";

const said: Partial<Record<string, Words>> = {};
/** The words around a text, once for each language, so a text that stays the same isn't drawn again. */
const words = () =>
  (said[lang()] ??= {
    copy: tr("Copy this"),
    copied: tr("Copied"),
    picture: tr("Show the picture"),
    done: tr("Done:"),
    todo: tr("To do:"),
    more: tr("More"),
    notes: tr("Footnotes"),
    back: tr("Back to the text"),
    table: tr("Table"),
    note: tr("Note"),
    tip: tr("Tip"),
    important: tr("Important"),
    warning: tr("Warning"),
    caution: tr("Caution"),
  });

/** Markdown in Kroak Code. */
export default function Md(props: Omit<React.ComponentProps<typeof Markdown>, "words">) {
  return <Markdown {...props} words={words()} />;
}
