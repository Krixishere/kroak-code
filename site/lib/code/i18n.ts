import { PL, PL_COUNTS, PL_GAPS } from "./pl";

/*
 * The languages of Kroak Code. English stands in the code itself, tr("Copy path"), and Polish in pl.ts under the same words;
 * what isn't there yet stays English. {0} and {1} are filled in, so a sentence can put them where its grammar wants them.
 */
export type Lang = "en" | "pl";
export const LANG_COOKIE = "krix_code_lang";
let now: Lang = "en";

/** Set by the page before it draws anything. */
export const speak = (l: Lang) => void (now = l);
export const lang = () => now;
/** For dates and numbers. */
export const locale = () => (now === "pl" ? "pl-PL" : "en-US");

export function tr(text: string, ...with_: (string | number)[]): string {
  const s = now === "pl" ? (PL[text] ?? text) : text;
  return with_.length ? s.replace(/\{(\d)\}/g, (all, i) => String(with_[+i] ?? all)) : s;
}

export type Thing = keyof typeof PL_COUNTS;
const pl = new Intl.PluralRules("pl");
/** "1 file", "3 files", "5 plików". */
/** The word alone, for a number that stands by itself: 3 → "models". */
export const manyOf = (n: number, one: Thing) => many(n, one).slice(String(n).length + 1);
export function many(n: number, one: Thing): string {
  if (now === "pl") {
    const [a, b, c] = PL_COUNTS[one];
    const form = pl.select(n);
    return `${n} ${form === "one" ? a : form === "few" ? b : c}`;
  }
  return `${n} ${one}${n === 1 ? "" : "s"}`;
}

/** Choices whose labels stand in a list outside of any function. */
export const said = <T extends { label: string }>(list: readonly T[]) => list.map((x) => ({ ...x, label: tr(x.label) }));
export const keepLang = (l: Lang) => void (document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`);

/** Words that were put together elsewhere, by the site or before the language changed: known sentences, and some with a gap. */
export function say(text: string): string {
  if (now !== "pl" || PL[text]) return tr(text);
  for (const [find, words] of PL_GAPS) {
    const m = find.exec(text);
    if (m) return words(...m.slice(1));
  }
  return text;
}
