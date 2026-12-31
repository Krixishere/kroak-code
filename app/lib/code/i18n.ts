import { lang, LANG_COOKIE, say as saySite, tr as trSite, type Lang } from "@site/lib/code/i18n";
import { APP } from "./words";

export { lang, LANG_COOKIE, locale, many, manyOf, speak } from "@site/lib/code/i18n";
export type { Lang, Thing } from "@site/lib/code/i18n";

/** The words of the site, except where the app has its own. */
export function tr(text: string, ...with_: (string | number)[]): string {
  const own = APP[text];
  if (!own) return trSite(text, ...with_);
  const s = own[lang()] ?? text;
  return with_.length ? s.replace(/\{(\d)\}/g, (all, i) => String(with_[+i] ?? all)) : s;
}
export const said = <T extends { label: string }>(list: readonly T[]) => list.map((x) => ({ ...x, label: tr(x.label) }));
const AGAIN = " Pick another model or try again.";
export function say(text: string): string {
  if (APP[text]) return tr(text);
  const first = text.endsWith(AGAIN) ? text.slice(0, -AGAIN.length) : "";
  const site = APP[first] ? text : saySite(text);
  // Its first half may be a sentence of the app, or one that is in Polish already.
  return lang() === "pl" && first && site === text ? `${tr(first)} Wybierz inny model albo spróbuj jeszcze raz.` : site;
}
export const keepLang = (l: Lang) => localStorage.setItem(LANG_COOKIE, l);
