"use client";

import { useState } from "react";
import { IconChevronRight, IconCopy, IconDownload, IconFilePlus, IconFolder, IconFolderOpen, IconMore, IconPencil, IconSearch, IconUpload, IconX } from "@/components/keyline";
import { BinMark } from "@/components/ui/Feedback";
import { addFiles, moveFile, moveFolder, removeFiles, renameFolder } from "@/lib/code/chats";
import { download, isPicture, zip } from "@/lib/code/project";
import type { CodeFile } from "@/lib/code/shared";
import { toast } from "@/lib/toast";
import { appearSoon, vanish } from "@/lib/vanish";
import { Item, Menu, Rename } from "./bits";
import FileIcon from "./FileIcon";
import { readFiles } from "./files";
import { many, tr } from "@/lib/code/i18n";

type Folder = { path: string; name: string; folders: Folder[]; files: CodeFile[] };
const nameOf = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const homeOf = (p: string) => p.slice(0, Math.max(0, p.lastIndexOf("/")));

/** Folders are nothing but the beginnings of paths. */
function grow(files: CodeFile[]): Folder {
  const top: Folder = { path: "", name: "", folders: [], files: [] };
  for (const f of files) {
    let at = top;
    for (const name of f.path.split("/").slice(0, -1)) {
      const path = at.path ? `${at.path}/${name}` : name;
      let next = at.folders.find((d) => d.path === path);
      if (!next) at.folders.push((next = { path, name, folders: [], files: [] }));
      at = next;
    }
    at.files.push(f);
  }
  const sort = (d: Folder) => {
    d.folders.sort((a, b) => a.name.localeCompare(b.name));
    d.files.sort((a, b) => nameOf(a.path).localeCompare(nameOf(b.path)));
    d.folders.forEach(sort);
  };
  sort(top);
  return top;
}

const MOVE = "text/x-krix-path";

/** The files of a project as a tree. Without `chatId` it is only there to look at. */
export default function Explorer({ folder, files, now, writing, chatId, locked, onPick }: { /** The folder all of it lies in. */ folder: string; files: CodeFile[]; now?: string; /** The file that is being written. */ writing?: string | null; chatId?: string; /** An answer is on its way: nothing is moved under its feet. */ locked?: boolean; onPick: (path: string) => void }) {
  const [shut, setShut] = useState<string[]>([]);
  /** What is being named: a file or folder by its path, or a new file ("+" and where it goes). */
  const [naming, setNaming] = useState<string | null>(null);
  const [find, setFind] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const can = Boolean(chatId) && !locked;
  const tree = grow(files);
  const words = find?.trim().toLowerCase();
  const found = words ? files.filter((f) => f.path.toLowerCase().includes(words) || (!isPicture(f) && f.text.toLowerCase().includes(words))) : null;

  const drop = (paths: string[], name: string) => {
    const row = () => document.querySelector(`[data-file="${CSS.escape(name)}"]`);
    let back = () => {};
    void vanish(row(), () => (back = removeFiles(chatId!, paths)));
    toast.info(tr("{0} deleted", name), {
      undo: () => {
        back();
        appearSoon(row);
      },
    });
  };
  const take = async (list: File[], into = "") => {
    const { files: good, bad } = await readFiles(list);
    if (good.length) {
      addFiles(good.map((f) => ({ ...f, path: into ? `${into}/${f.path}` : f.path })));
      onPick(into ? `${into}/${good[0].path}` : good[0].path);
    }
    if (bad.length) toast.error(tr("Left out: {0}", bad.slice(0, 3).join(", ")));
  };
  const move = (from: string, into: string) => {
    const to = into ? `${into}/${nameOf(from)}` : nameOf(from);
    if (to === from) return;
    const why = files.some((f) => f.path === from) ? moveFile(chatId!, from, to) : moveFolder(chatId!, from, to);
    if (why) toast.error(why);
    else if (now === from) onPick(to);
    else if (now?.startsWith(`${from}/`)) onPick(to + now.slice(from.length));
  };
  /** A row takes what is dropped on it: a file of the project, or files from the computer. */
  const target = (into: string) =>
    can
      ? {
          onDragOver: (e: React.DragEvent) => {
            if (!e.dataTransfer.types.some((t) => t === MOVE || t === "Files")) return;
            e.preventDefault();
            e.stopPropagation();
            if (over !== into) setOver(into);
          },
          onDrop: (e: React.DragEvent) => {
            e.preventDefault();
            e.stopPropagation();
            setOver(null);
            const from = e.dataTransfer.getData(MOVE);
            if (from) move(from, into);
            else void take([...e.dataTransfer.files], into);
          },
        }
      : {};
  const carried = (path: string) => (can ? { draggable: true, onDragStart: (e: React.DragEvent) => e.dataTransfer.setData(MOVE, path), onDragEnd: () => setOver(null) } : {});
  const pad = (deep: number) => ({ "--deep": deep }) as React.CSSProperties;

  const NewFile = ({ into, deep }: { into: string; deep: number }) =>
    naming === `+${into}` && (
      <li style={pad(deep)} className="cd-leaf-name">
        <Rename
          value=""
          label={into ? tr("Name of the new file in {0}", into) : tr("Name of the new file")}
          onDone={() => setNaming(null)}
          onSave={(name) => {
            const to = into ? `${into}/${name}` : name;
            if (files.some((f) => f.path === to)) return tr("There is a file with this name");
            if (!addFiles([{ path: to, text: "" }])) return tr("Use letters, numbers, dots and dashes");
            onPick(to);
            return null;
          }}
        />
      </li>
    );

  const leaf = (f: CodeFile, deep: number, whole?: boolean) =>
    naming === f.path ? (
      <li key={f.path} style={pad(deep)} className="cd-leaf-name">
        <Rename
          value={nameOf(f.path)}
          label={tr("Name of the file")}
          onDone={() => setNaming(null)}
          onSave={(name) => {
            const to = homeOf(f.path) ? `${homeOf(f.path)}/${name}` : name;
            const why = moveFile(chatId!, f.path, to);
            if (!why && now === f.path) onPick(to);
            return why;
          }}
        />
      </li>
    ) : (
      <li key={f.path} data-file={f.path}>
        <div className="cd-leaf" style={pad(deep)} data-on={f.path === now} data-now={writing === f.path || undefined} {...carried(f.path)}>
          <button type="button" data-row aria-current={f.path === now || undefined} title={f.path} onClick={() => onPick(f.path)} onDoubleClick={() => can && setNaming(f.path)}>
            <FileIcon path={f.path} /> <span>{whole ? f.path : nameOf(f.path)}</span>
          </button>
          {chatId && (
            <Menu label={tr("More for {0}", f.path)} className="cd-leaf-more" icon={<IconMore size={14} />}>
              {can && (
                <Item icon={<IconPencil size={16} strokeWidth={1.75} />} act={() => setNaming(f.path)}>
                  {tr("Rename")}
                </Item>
              )}
              <Item icon={<IconCopy size={16} strokeWidth={1.75} />} act={() => void navigator.clipboard.writeText(f.path).then(() => toast(tr("Path copied")), () => toast.error(tr("The browser didn’t allow copying")))}>
                {tr("Copy path")}
              </Item>
              <Item icon={<IconDownload size={16} strokeWidth={1.75} />} act={() => download(isPicture(f) ? f.text : new Blob([f.text]), nameOf(f.path))}>
                {tr("Download")}
              </Item>
              {can && (
                <Item icon={<BinMark />} danger act={() => drop([f.path], f.path)}>
                  {tr("Delete")}
                </Item>
              )}
            </Menu>
          )}
        </div>
      </li>
    );

  const branch = (d: Folder, deep: number): React.ReactNode => {
    const inside = files.filter((f) => f.path.startsWith(`${d.path}/`));
    // The file being written, or the one that is open, is never out of sight.
    const open = !shut.includes(d.path) || Boolean(writing?.startsWith(`${d.path}/`));
    const flip = () => setShut(open ? [...shut, d.path] : shut.filter((x) => x !== d.path));
    if (naming === `${d.path}/`)
      return (
        <li key={d.path} style={pad(deep)} className="cd-leaf-name">
          <Rename value={d.name} label={tr("Name of the folder")} onDone={() => setNaming(null)} onSave={(name) => {
              const to = homeOf(d.path) ? `${homeOf(d.path)}/${name}` : name;
              const why = moveFolder(chatId!, d.path, to);
              if (!why && now?.startsWith(`${d.path}/`)) onPick(to + now.slice(d.path.length));
              return why;
            }} />
        </li>
      );
    return (
      <li key={d.path} data-file={d.path}>
        <div className="cd-leaf" data-over={over === d.path || undefined} style={pad(deep)} {...carried(d.path)} {...target(d.path)}>
          <button type="button" data-row aria-expanded={open} title={d.path} onClick={flip}>
            <IconChevronRight className="cd-turn" size={13} strokeWidth={2} />
            {open ? <IconFolderOpen size={16} strokeWidth={1.75} /> : <IconFolder size={16} strokeWidth={1.75} />} <span>{d.name}</span>
          </button>
          {chatId && (
            <Menu label={tr("More for {0}", d.path)} className="cd-leaf-more" icon={<IconMore size={14} />}>
              {can && (
                <>
                  <Item icon={<IconFilePlus size={16} strokeWidth={1.75} />} act={() => {
                      setShut(shut.filter((x) => x !== d.path));
                      setNaming(`+${d.path}`);
                    }}>
                    {tr("New file here")}
                  </Item>
                  <Item icon={<IconPencil size={16} strokeWidth={1.75} />} act={() => setNaming(`${d.path}/`)}>
                    {tr("Rename")}
                  </Item>
                </>
              )}
              <Item icon={<IconDownload size={16} strokeWidth={1.75} />} act={() => download(zip(inside), `${d.name}.zip`)}>
                {tr("Download as ZIP")}
              </Item>
              {can && (
                <Item icon={<BinMark />} danger act={() => drop(inside.map((f) => f.path), d.path)}>
                  {tr("Delete")} {inside.length} {inside.length === 1 ? "file" : "files"}
                </Item>
              )}
            </Menu>
          )}
        </div>
        {open && (
          <ul>
            {d.folders.map((x) => branch(x, deep + 1))}
            {d.files.map((f) => leaf(f, deep + 1))}
            {NewFile({ into: d.path, deep: deep + 1 })}
          </ul>
        )}
      </li>
    );
  };

  return (
    <aside
      className="cd-tree"
      aria-label="Files"
      data-over={over === "" || undefined}
      {...target("")}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(null)}
      onKeyDown={(e) => {
        // Up and down walk the rows, right and left open and close a folder.
        const row = (e.target as HTMLElement).closest<HTMLElement>("[data-row]");
        if (!row) return;
        const rows = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-row]")];
        const by = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
        const is = row.getAttribute("aria-expanded");
        if (by) rows[rows.indexOf(row) + by]?.focus();
        else if ((e.key === "ArrowRight" && is === "false") || (e.key === "ArrowLeft" && is === "true")) row.click();
        else return;
        e.preventDefault();
      }}
    >
      <header>
        {find === null ? (
          <>
            {naming === "/" ? (
              <Rename value={folder} label={tr("Name of the project’s folder")} onDone={() => setNaming(null)} onSave={(name) => renameFolder(chatId!, name)} />
            ) : (
              <button type="button" className="cd-root" title={can ? tr("Rename {0}, {1}", folder, many(files.length, "file")) : `${folder}, ${many(files.length, "file")}`} disabled={!can} onClick={() => setNaming("/")}>
                <IconFolderOpen size={16} strokeWidth={1.75} />
                <b>{folder}</b>
              </button>
            )}
          </>
        ) : (
          <input autoFocus value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setFind(null)} placeholder={tr("Name or text")} aria-label={tr("Search in the files")} />
        )}
        <button type="button" className="icon-btn" aria-label={find === null ? tr("Search in the files") : tr("Close the search")} title={find === null ? tr("Search in the files") : tr("Close the search")} onClick={() => setFind(find === null ? "" : null)}>
          {find === null ? <IconSearch size={15} strokeWidth={1.75} /> : <IconX size={15} strokeWidth={1.75} />}
        </button>
        {can && find === null && naming !== "/" && (
          <>
            <label className="icon-btn" title={tr("Add files from your computer")}>
              <IconUpload size={15} strokeWidth={1.75} />
              <input
                type="file"
                multiple
                className="sr-only"
                aria-label={tr("Add files from your computer")}
                onChange={(e) => {
                  void take([...(e.target.files ?? [])]);
                  e.target.value = "";
                }}
              />
            </label>
            <button type="button" className="icon-btn" aria-label={tr("New file")} title={tr("New file")} onClick={() => setNaming("+")}>
              <IconFilePlus size={15} strokeWidth={1.75} />
            </button>
          </>
        )}
      </header>
      {found ? (
        found.length ? (
          <ul>{found.map((f) => leaf(f, 0, true))}</ul>
        ) : (
          <p>{tr("No file has this in its name or text.")}</p>
        )
      ) : (
        <ul>
          {NewFile({ into: "", deep: 0 })}
          {tree.folders.map((d) => branch(d, 0))}
          {tree.files.map((f) => leaf(f, 0))}
        </ul>
      )}
    </aside>
  );
}
