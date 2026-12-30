"use client";

import { useMemo, useState } from "react";
import { IconArrowLeft, IconArrowRight, IconCheck, IconChevronDown } from "@/components/keyline";
import type { CodeFile } from "@/lib/code/shared";
import { pagesOf, type Site } from "@/lib/code/site";
import { tr } from "@/lib/code/i18n";
import { Menu } from "./bits";
import type { Remote } from "./Preview";

/** Where the project is, as its own page says it: the address, and whether there is a way back and forward. */
export type Where = { path: string; back: boolean; on: boolean };
export const START: Where = { path: "/", back: false, on: false };
export function readWhere(text: string): Where | null {
  try {
    const [path, back, on] = JSON.parse(text) as unknown[];
    return typeof path === "string" && path.startsWith("/") ? { path: path.slice(0, 500), back: back === true, on: on === true } : null;
  } catch {
    return null;
  }
}

/** The address of a project with more than one page: read it, write another, or choose one of its pages. */
export default function Address({ files, site, where, remote }: { files: CodeFile[]; site: Site; where: Where; remote: React.RefObject<Remote | null> }) {
  const pages = useMemo(() => pagesOf(files, site.kind), [files, site]);
  // null: nobody is writing in it.
  const [draft, setDraft] = useState<string | null>(null);
  const routed = pages.length > 1 || ["next", "nuxt", "kit", "server"].includes(site.kind) || files.some((f) => /["'](react-router(-dom)?|vue-router)["']/.test(f.text));
  if (!routed) return null;
  const go = (to: string) => remote.current?.tell({ go: to.startsWith("/") ? to : `/${to}` });
  return (
    <div className="cd-address">
      <button type="button" className="icon-btn" aria-label={tr("Back a page")} title={tr("Back a page")} disabled={!where.back} onClick={() => remote.current?.tell({ step: -1 })}>
        <IconArrowLeft size={15} strokeWidth={1.75} />
      </button>
      <button type="button" className="icon-btn" aria-label={tr("Forward a page")} title={tr("Forward a page")} disabled={!where.on} onClick={() => remote.current?.tell({ step: 1 })}>
        <IconArrowRight size={15} strokeWidth={1.75} />
      </button>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (draft !== null) go(draft.trim());
          (document.activeElement as HTMLElement | null)?.blur();
        }}
      >
        <input
          value={draft ?? where.path}
          aria-label={tr("Address in the project")}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          enterKeyHint="go"
          onFocus={(e) => {
            setDraft(where.path);
            e.currentTarget.select();
          }}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => setDraft(null)}
          onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()}
        />
      </form>
      {pages.length > 1 && (
        <Menu label={tr("Pages")} icon={<IconChevronDown size={15} strokeWidth={1.75} />}>
          {pages.map((p) => (
            <button key={p} type="button" role="menuitemradio" aria-checked={p === where.path} onClick={() => go(p)}>
              <span>{p}</span>
              {p === where.path && <IconCheck className="cd-menu-tick" size={14} strokeWidth={2.5} />}
            </button>
          ))}
        </Menu>
      )}
      <small>{site.name}</small>
    </div>
  );
}
