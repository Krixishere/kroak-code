import changelog from "../../CHANGELOG.md?raw";
import { lang } from "@/lib/code/i18n";

/** The lines of a part of CHANGELOG.md in the language of the app: English first, then the same under "Po polsku". */
export function linesOf(part: string): string[] {
  const [en, pl] = part.split(/^### Po polsku\s*$/m).map((t) => [...t.matchAll(/^- (.+)$/gm)].map((m) => m[1]));
  return lang() === "pl" && pl?.length ? pl : en;
}
/** The part of one version, out of the file this build was made with. */
export const partOf = (version: string) => changelog.split(/^## /m).find((p) => p.startsWith(`${version}\n`)) ?? "";
