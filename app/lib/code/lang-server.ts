import { LANG_COOKIE, type Lang } from "@/lib/code/i18n";

/** The language that was picked, else the one of the system when it is Polish. */
export async function readLang(): Promise<Lang> {
  const picked = localStorage.getItem(LANG_COOKIE);
  return picked === "pl" || picked === "en" ? picked : /^pl\b/i.test(navigator.language) ? "pl" : "en";
}
