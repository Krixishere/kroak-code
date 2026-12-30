"use client";

import { useEffect, useRef, useState } from "react";
import { IconEye, IconFolderTree, IconPencil, IconX } from "@/components/keyline";
import type { Rich } from "@/components/site/Markdown";
import { CopyButton } from "@/components/ui/Feedback";
import { isPicture, pictureAddress } from "@/lib/code/project";
import type { CodeFile } from "@/lib/code/shared";
import { prefs, setPrefs } from "@/lib/code/store";
import { calm } from "@/lib/settings";
import Editor from "./Editor";
import Explorer from "./Explorer";
import FileIcon from "./FileIcon";
import Md from "./Md";
import { tr } from "@/lib/code/i18n";

const nameOf = (path: string) => path.split("/").pop()!;
const LOOKS = /\.(md|markdown|svg|csv)$/i;

/** One file with the explorer at its right. Text is written into; what has a look of its own is shown with it first. */
export default function FileView({ folder, files, file, writing, chatId, locked, tabs, want, onPick, onClose, onChange, onCaret }: { /** What the files lie in. */ folder: string; files: CodeFile[]; file?: CodeFile; writing?: string | null; /** Without it the files are there to look at. */ chatId?: string; locked?: boolean; /** Files that stand open side by side. */ tabs?: string[]; /** A line somebody asked to see. */ want?: { path: string; line?: number; n: number }; onClose?: (path: string) => void; onCaret?: (row: number, col: number) => void; onPick: (path: string) => void; onChange?: (path: string, text: string) => void }) {
  const p = prefs.use();
  const box = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  /** Where there is no room beside the file, the tree lies over it, and only when called. */
  const [over, setOver] = useState(false);
  /** Files somebody chose to see as text. */
  const [raw, setRaw] = useState<string[]>([]);
  useEffect(() => {
    if (!box.current) return;
    const seen = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < 540));
    seen.observe(box.current);
    return () => seen.disconnect();
  }, []);
  /** The tab of the file on show is never out of sight. */
  const strip = useRef<HTMLUListElement>(null);
  const now = file?.path;
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>("li[data-on]");
    if (el) strip.current!.scrollTo({ left: el.offsetLeft - 40, behavior: calm() ? "auto" : "smooth" });
  }, [now]);
  const tree = narrow ? over : p.tree;
  const flip = (on: boolean) => (narrow ? setOver(on) : setPrefs({ tree: on }));
  const picture = file && isPicture(file);
  const at = want?.line && want.path === file?.path ? { line: want.line, n: want.n } : undefined;
  // A line can only be shown in the text.
  const [came, setCame] = useState(0);
  if (at && at.n !== came) {
    setCame(at.n);
    if (file && !raw.includes(file.path)) setRaw([...raw, file.path]);
  }
  const looks = Boolean(file && !picture && LOOKS.test(file.path) && file.text.trim() && writing !== file.path);
  const seen = file && looks && !raw.includes(file.path);
  const pick = (path: string) => {
    onPick(path);
    setOver(false);
  };
  return (
    <div ref={box} className="cd-code" data-narrow={narrow} onKeyDown={(e) => e.key === "Escape" && over && setOver(false)}>
      <div className="cd-one">
        <header className="cd-path">
          {tabs && tabs.length > 1 ? (
            <ul className="cd-tabs" ref={strip} aria-label={tr("Open files")}>
              {tabs.map((t) => (
                <li key={t} data-on={t === file?.path || undefined}>
                  <button type="button" title={`${folder}/${t}`} aria-current={t === file?.path || undefined} onClick={() => pick(t)} onAuxClick={(e) => e.button === 1 && onClose?.(t)}>
                    <FileIcon path={t} />
                    <span>{tabs.some((x) => x !== t && nameOf(x) === nameOf(t)) ? t.split("/").slice(-2).join("/") : nameOf(t)}</span>
                  </button>
                  <button type="button" aria-label={tr("Close {0}", t)} onClick={() => onClose?.(t)}>
                    <IconX size={13} strokeWidth={2} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <span title={file?.path}>
              {file && <FileIcon path={file.path} />}
              <span className="cd-path-root">{folder}/</span>
              {file?.path.split("/").map((s, i, all) => (i === all.length - 1 ? <b key={i}>{s}</b> : <span key={i}>{s}/</span>))}
            </span>
          )}
          {file && looks && (
            <button type="button" className="icon-btn" aria-label={seen ? tr("Show the text of the file") : tr("Show how it looks")} title={seen ? tr("Show the text of the file") : tr("Show how it looks")} onClick={() => setRaw(seen ? [...raw, file.path] : raw.filter((x) => x !== file.path))}>
              {seen ? <IconPencil size={16} strokeWidth={1.75} /> : <IconEye size={16} strokeWidth={1.75} />}
            </button>
          )}
          {file && !picture && <CopyButton text={file.text} label={tr("Copy {0}", file.path)} />}
          <button type="button" className="icon-btn" data-tree-key aria-expanded={tree} aria-label={tree ? tr("Hide the files") : tr("Show the files")} title={tree ? tr("Hide the files") : tr("Show the files")} onClick={() => flip(!tree)}>
            <IconFolderTree size={16} strokeWidth={1.75} />
          </button>
        </header>
        {file &&
          (picture ? (
            // eslint-disable-next-line @next/next/no-img-element -- a picture of the project, kept in the browser
            <img className="cd-picture" src={file.text} alt={file.path} />
          ) : seen ? (
            <Looks key={file.path} file={file} files={files} onPick={pick} />
          ) : (
            <Editor key={file.path} file={file} follow={writing === file.path} show={at} readOnly={!onChange || Boolean(locked)} wrap={p.wrap} font={p.font} onCaret={onCaret} onChange={(t) => onChange?.(file.path, t)} />
          ))}
      </div>
      {tree && <Explorer folder={folder} files={files} now={file?.path} writing={writing} chatId={chatId} locked={locked} onPick={pick} />}
    </div>
  );
}

function Looks({ file, files, onPick }: { file: CodeFile; files: CodeFile[]; onPick: (path: string) => void }) {
  // eslint-disable-next-line @next/next/no-img-element -- drawn from the file itself
  if (/\.svg$/i.test(file.path)) return <img className="cd-picture" src={pictureAddress(file) ?? undefined} alt={file.path} />;
  if (/\.csv$/i.test(file.path)) return <Csv text={file.text} />;
  /** A path as it is written in this file, from the folder it lies in. */
  const at = (href: string) => {
    const out = href.startsWith("/") ? [] : file.path.split("/").slice(0, -1);
    let clean = href.split(/[?#]/)[0];
    try {
      clean = decodeURIComponent(clean);
    } catch {
      /* a lone % stays as it is */
    }
    for (const s of clean.split("/")) {
      if (s === "..") out.pop();
      else if (s && s !== ".") out.push(s);
    }
    const path = out.join("/");
    return path && (files.find((f) => f.path === path) ?? files.find((f) => f.path.startsWith(`${path}/`)));
  };
  const rich: Rich = {
    image: (src, alt) => {
      const f = !/^https?:/i.test(src) && at(src);
      const to = f && pictureAddress(f);
      // Nothing is fetched from elsewhere by looking at a file.
      // eslint-disable-next-line @next/next/no-img-element -- a picture of the project
      return to ? <img src={to} alt={alt} /> : /^https:\/\//i.test(src) ? <a className="cd-badge" href={src} target="_blank" rel="noreferrer noopener">{alt || tr("Picture")}</a> : <span className="cd-badge">{alt || src}</span>;
    },
    file: (href, label) => {
      const f = !href.startsWith("#") && at(href);
      return f ? (
        <button type="button" className="cd-to-file" onClick={() => onPick(f.path)}>
          {label}
        </button>
      ) : (
        label
      );
    },
  };
  return (
    <article className="cd-paper" tabIndex={0} aria-label={file.path}>
      <Md text={file.text} rich={rich} />
    </article>
  );
}

/** Commas, quotes around what holds commas, and doubled quotes inside. */
function readCsv(text: string): string[][] {
  const rows: string[][] = [[""]];
  let inside = false;
  const by = (text.split("\n")[0].match(/;/g)?.length ?? 0) > (text.split("\n")[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  for (let i = 0; i < text.length && rows.length <= 501; i++) {
    const c = text[i];
    const row = rows[rows.length - 1];
    if (c === '"') {
      if (inside && text[i + 1] === '"') row[row.length - 1] += text[++i];
      else inside = !inside;
    } else if (c === by && !inside) row.push("");
    else if (c === "\n" && !inside) rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  return rows.filter((r) => r.length > 1 || r[0]);
}
function Csv({ text }: { text: string }) {
  const all = readCsv(text);
  const [head = [], ...rows] = all;
  return (
    <div className="cd-paper" tabIndex={0} role="region" aria-label={tr("Table")}>
      <div className="md">
        <div className="md-table">
          <table>
            <thead>
              <tr>
                {head.map((c, i) => (
                  <th key={i}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 500).map((r, y) => (
                <tr key={y}>
                  {head.map((_, i) => (
                    <td key={i}>{r[i]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length > 500 && <p>{tr("The first 500 rows. The whole file is in its text.")}</p>}
      </div>
    </div>
  );
}
