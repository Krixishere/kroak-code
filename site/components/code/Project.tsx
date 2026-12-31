"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { IconAppWindow, IconBot, IconCamera, IconCodeXml, IconDeviceGamepad2, IconDownload, IconFilePlus, IconFilm, IconHistory, IconMaximize, IconRefresh, IconTerminal, IconEye, type Icon } from "@/components/keyline";
import Seg from "@/components/kropla/Seg";
import { UndoMark } from "@/components/ui/Feedback";
import { addFiles, chats, folderOf, restore, send, settle, suggest, testAgain, writeFile, type Chat } from "@/lib/code/chats";
import { download, folderName, isFile, isPicture, readAnswer, zip } from "@/lib/code/project";
import { runsAs } from "@/lib/code/room";
import type { CodeFile, Film, Shot } from "@/lib/code/shared";
import { siteOf } from "@/lib/code/site";
import { prefs } from "@/lib/code/store";
import { toast } from "@/lib/toast";
import Address, { readWhere, START } from "./Address";
import { Menu, Rename, when } from "./bits";
import BotRoom from "./BotRoom";
import { Viewer } from "./Checks";
import Console, { useLines } from "./Console";
import Device, { DeviceMenu, Keys, type Aids } from "./Device";
import FileIcon from "./FileIcon";
import FileView from "./FileView";
import Hop from "./Hop";
import Preview, { useSettled, type Line, type Remote, type Told } from "./Preview";
import { many, say, tr } from "@/lib/code/i18n";

const NONE: CodeFile[] = [];
const FILM_MS = 5000;
type View = "page" | "bot" | "code";

/** The project: its page running, its bot in a test channel, its files to read and change, what it prints. */
export default function Project({ chat, siteModel, want, full, onFull }: { chat: Chat | null; siteModel: string; /** A file somebody pressed in the conversation. */ want: { path: string; line?: number; n: number }; /** It has the whole page, the conversation is put away. */ full: boolean; onFull: (on: boolean) => void }) {
  const p = prefs.use();
  const { live: all, testing } = chats.use();
  const live = chat ? all[chat.id] : undefined;
  const tested = Boolean(chat && testing[chat.id]);
  const saved = chat?.files ?? NONE;

  // While an answer is written its files are shown growing, on top of the project.
  const words = live?.text;
  const growing = useMemo(() => {
    if (!words) return null;
    const parts = readAnswer(words);
    const now = parts.at(-1);
    return { folder: parts.findLast((x) => x.kind === "folder")?.name, files: (chat ? settle(chat, saved, parts.filter((x) => x.kind !== "edit" || !x.open)) : { files: saved }).files, path: now && isFile(now) && now.kind !== "delete" && now.open ? now.path : null };
  }, [words, saved, chat]);
  const files = growing?.files ?? saved;

  const folder = !chat ? "" : growing ? growing.folder || chat.folder || folderName(saved, chat.title && saved.length ? chat.title : "") || folderName(files) || tr("New folder") : folderOf(chat);

  /** null: nobody chose yet, so what runs if there is something, else the code. */
  const [view, setView] = useState<View | null>(null);
  const [picked, setPicked] = useState("");
  const [seen, setSeen] = useState(want.n);
  if (seen !== want.n) {
    setSeen(want.n);
    setPicked(want.path);
    setView("code");
  }
  const [turned, setTurned] = useState(false);
  const [aids, setAids] = useState<Aids>({ keys: false, fps: false, pick: false });
  const [fps, setFps] = useState("");
  const remote = useRef<Remote>(null);
  const [again, setAgain] = useState(0);
  const page = useRef<HTMLDivElement>(null);
  const [naming, setNaming] = useState(false);
  const [plays, setPlays] = useState(false);
  /** What was taken of the page by hand, and whether a film is being made. */
  const [taken, setTaken] = useState<Shot | Film | null>(null);
  const [filming, setFilming] = useState(false);
  const take = async (what: "picture" | "film") => {
    const from = remote.current;
    if (!from || filming) return;
    setFilming(what === "film");
    try {
      setTaken(await (what === "film" ? from.film(FILM_MS) : from.shoot()));
    } catch {
      toast.error(tr("The page didn’t hold still for a picture. Run it again and try once more."));
    } finally {
      setFilming(false);
    }
  };

  const path = growing?.path ?? picked;
  const file = files.find((f) => f.path === path) ?? files.find((f) => /^readme\.md$/i.test(f.path)) ?? files[0];
  const site = useMemo(() => siteOf(saved), [saved]);
  /** Known, but not something a browser can run by itself. */
  const foreign = site?.kind === "other";
  const canShow = Boolean(site) || saved.some((f) => /\.(html|svg)$/.test(f.path));
  const runs = useMemo(() => runsAs(saved), [saved]);
  const can: Record<View, boolean> = { page: canShow, bot: Boolean(runs), code: true };
  // Writing: the code; once it is whole, what it makes, or the code if that is asked for.
  const first: View = p.after === "code" ? "code" : (site ? !foreign : saved.some((f) => /\.(html|svg)$/.test(f.path) && f.text.trim())) ? "page" : runs === "bot" || runs === "script" ? "bot" : "code";
  const shown: View = growing?.path ? "code" : view && can[view] ? view : first;

  // The files looked at stand open side by side, the last eight of them.
  const [opened, setOpened] = useState<string[]>([]);
  if (shown === "code" && file && !opened.includes(file.path)) setOpened([...opened, file.path].slice(-8));
  const tabs = p.tabs ? opened.filter((t) => files.some((f) => f.path === t)) : undefined;
  const close = (t: string) => {
    if (!tabs || tabs.length < 2) return;
    const i = tabs.indexOf(t);
    setOpened(opened.filter((x) => x !== t));
    if (file?.path === t) setPicked(tabs[i + 1] ?? tabs[i - 1]);
  };
  const [caret, setCaret] = useState({ path: "", row: 1, col: 1 });
  const nowAt = file?.path ?? "";
  const onCaret = useCallback((row: number, col: number) => setCaret({ path: nowAt, row, col }), [nowAt]);

  // What runs: an answer that has just landed at once, typing once it has been still for a moment.
  const settled = useSettled(saved, 700);
  const key = `${chat?.id}:${chat?.messages.at(-1)?.id}:${chat?.versions[0]?.id}:${again}`;
  const [run, setRun] = useState({ files: saved, from: saved, key });
  if (run.key !== key || (p.auto && settled === saved && run.from !== saved)) setRun({ files: [...saved], from: saved, key });

  const onPage = useLines();
  const inRoom = useLines();
  const out = shown === "bot" ? inRoom : onPage;
  const [printed, setPrinted] = useState(false);
  const fix = (errors: Line[]) => send(`${shown === "bot" ? (runs === "bot" ? "In the test room the bot" : "The script") : "The page"} prints ${errors.length === 1 ? "this error" : "these errors"}. Find the cause and fix it:\n\n${errors.slice(-6).map((e) => `- ${e.text}`).join("\n")}`, siteModel);

  const change = (next: Aids) => {
    setAids(next);
    if (next.fps !== aids.fps) {
      setFps("");
      remote.current?.tell({ fps: next.fps });
    }
    if (next.pick !== aids.pick) remote.current?.tell({ pick: next.pick });
  };
  const [at, setAt] = useState({ of: "", ...START });
  const hear = (what: Told, text: string) => {
    if (what === "path") {
      const to = readWhere(text);
      if (to && chat) setAt({ of: chat.id, ...to });
    } else if (what === "ready") {
      if (aids.fps) remote.current?.tell({ fps: true });
      if (aids.pick) remote.current?.tell({ pick: true });
    } else if (what === "fps") {
      if (aids.fps && /^\d{1,3}$/.test(text)) setFps(text);
    } else if (aids.pick) {
      setAids({ ...aids, pick: false });
      try {
        const [spot, words] = JSON.parse(text) as unknown[];
        suggest(`The part \`${String(spot).replace(/`/g, "").slice(0, 80)}\`${words ? ` (“${String(words).replace(/\s+/g, " ").slice(0, 60)}”)` : ""}: `);
      } catch {
        /* not something the page's own listener sent */
      }
    }
  };

  if (!chat || !files.length)
    return (
      <section className="cd-pane cd-project cd-nothing" aria-label={tr("Project")}>
        {plays ? (
          <Hop onClose={() => setPlays(false)} />
        ) : (
          <>
            <div className="cd-nothing-dots" aria-hidden="true" />
            <p>{tr("The files and what they make appear here.")}</p>
            <div className="cd-nothing-row">
              {naming ? (
                <Rename
                  value=""
                  label={tr("Name of the new file")}
                  onDone={() => setNaming(false)}
                  onSave={(to) => {
                    // Starts a project if none is open.
                    if (!addFiles([{ path: to, text: "" }])) return tr("Use letters, numbers, dots and dashes");
                    setPicked(to);
                    return null;
                  }}
                />
              ) : (
                <button type="button" className="btn btn-outline" onClick={() => setNaming(true)}>
                  <IconFilePlus size={16} strokeWidth={1.75} /> {tr("New file")}
                </button>
              )}
              <button type="button" className="btn btn-outline" onClick={() => setPlays(true)}>
                <IconDeviceGamepad2 size={16} strokeWidth={1.75} /> {tr("Frog hop")}
              </button>
            </div>
          </>
        )}
      </section>
    );

  return (
    <section className="cd-pane cd-project" aria-label={tr("Project")}>
      {taken && <Viewer list={[taken]} name={folder} onClose={() => setTaken(null)} />}
      <header className="cd-bar">
        <Seg
          label={tr("View")}
          value={shown}
          onChange={setView}
          options={[
            ...(canShow || !runs ? [{ value: "page" as const, label: <Face icon={IconAppWindow} name={tr("Page")} />, disabled: !canShow }] : []),
            ...(runs ? [{ value: "bot" as const, label: runs === "script" ? <Face icon={IconTerminal} name={tr("Run it")} /> : <Face icon={IconBot} name={tr("Test the bot")} /> }] : []),
            { value: "code" as const, label: <Face icon={IconCodeXml} name={tr("Code")} /> },
          ]}
        />
        <span className="cd-bar-end">
          <button type="button" className="icon-btn cd-full" aria-pressed={full} aria-label={tr("Only the project")} title={full ? tr("Show the conversation again") : tr("Only the project")} onClick={() => onFull(!full)}>
            <IconMaximize size={16} strokeWidth={1.75} />
          </button>
          {shown === "page" && aids.fps && <output className="cd-fps" aria-label={tr("Frames a second")}>{fps || "–"}</output>}
          {shown === "page" && <DeviceMenu turned={turned} onTurn={setTurned} aids={aids} onAids={change} onFull={() => void page.current?.requestFullscreen().catch(() => {})} />}
          {shown === "page" && canShow && !foreign && (
            <Menu label={filming ? tr("Recording") : tr("Picture, film, test")} className={filming ? "icon-btn cd-filming" : "icon-btn"} icon={<IconCamera size={16} strokeWidth={1.75} />}>
              <button type="button" role="menuitem" disabled={filming} onClick={() => void take("picture")}>
                <IconCamera size={16} strokeWidth={1.75} /> <span>{tr("Take a picture")}</span>
              </button>
              <button type="button" role="menuitem" disabled={filming} onClick={() => void take("film")}>
                <IconFilm size={16} strokeWidth={1.75} /> <span>{tr("Record five seconds")}</span>
              </button>
              <button type="button" role="menuitem" disabled={Boolean(live) || tested} onClick={() => void testAgain(chat.id)}>
                <IconEye size={16} strokeWidth={1.75} />
                <span>
                  {tr("Test it now")}
                  <small>{tr("The result stands under the newest answer")}</small>
                </span>
              </button>
            </Menu>
          )}
          {(shown === "page" || (shown === "bot" && runs !== "python")) && (
            <>
              <button type="button" className="icon-btn" aria-label={tr("Run again")} title={tr("Run again")} onClick={() => setAgain(again + 1)}>
                <IconRefresh size={16} strokeWidth={1.75} />
              </button>
              {!(shown === "bot" && runs === "script") && (
                <button type="button" className="icon-btn cd-print" data-errors={out.errors.length || undefined} aria-pressed={printed} aria-label={tr("Console, {0}", many(out.errors.length, "error"))} title={tr("Console")} onClick={() => setPrinted(!printed)}>
                  <IconTerminal size={16} strokeWidth={1.75} />
                </button>
              )}
            </>
          )}
          <Menu label={tr("Earlier versions")} icon={<IconHistory size={16} strokeWidth={1.75} />}>
            {
              chat.versions.length ? (
                chat.versions.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      restore(chat.id, v);
                      toast(Date.now() - v.at < 60_000 ? tr("Back to a moment ago") : tr("Back to the version: {0}", when(v.at)));
                    }}
                  >
                    <UndoMark />
                    <span>
                      {say(v.label)}
                      <small>
                        {when(v.at)}, {many(v.files.length, "file")}
                      </small>
                    </span>
                  </button>
                ))
              ) : (
                <p>{tr("Every answer that changes files leaves a version to go back to.")}</p>
              )
            }
          </Menu>
          <Menu label={tr("Download")} icon={<IconDownload size={16} strokeWidth={1.75} />}>
            {(
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    download(zip(files, folder), `${folder}.zip`);
                  }}
                >
                  <IconDownload size={16} strokeWidth={1.75} />
                  <span>
                    {tr("The whole folder")}
                    <small>{many(files.length, "file")}{tr(", ZIP")}</small>
                  </span>
                </button>
                {file && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      download(isPicture(file) ? file.text : new Blob([file.text]), file.path.split("/").pop()!);
                    }}
                  >
                    <FileIcon path={file.path} />
                    <span>
                      {tr("Only this file")}
                      <small>{file.path}</small>
                    </span>
                  </button>
                )}
              </>
            )}
          </Menu>
        </span>
      </header>

      <div className="cd-stage" data-view={shown}>
        {/* Kept running behind the code, so going back and forth doesn't start it over */}
        <div ref={page} className="cd-page" data-away={shown !== "page"} inert={shown !== "page"}>
          {site && !foreign && <Address files={saved} site={site} where={at.of === chat.id ? at : START} remote={remote} />}
          {canShow && !foreign && (
            <Device turned={turned}>
              <Preview key={chat.id} ref={remote} files={run.files} title={tr("{0}, running", chat.title || tr("The project"))} onLine={onPage.say} onTell={hear} onStart={onPage.clear} />
            </Device>
          )}
        </div>
        {(runs === "bot" || runs === "script") && (
          <div className="cd-bot-place" data-away={shown !== "bot"} inert={shown !== "bot"}>
            <BotRoom kind={runs} files={run.files} onLine={inRoom.say} onStart={inRoom.clear} />
          </div>
        )}
        {shown === "bot" && runs === "python" && (
          <div className="cd-bot-python">
            <p>{tr("This bot is written in Python. The test room runs bots in JavaScript and TypeScript, in the browser; this one runs once you download it and start it with Python.")}</p>
            <button type="button" className="btn btn-light" disabled={Boolean(live) || tested} onClick={() => send("Rewrite the bot in JavaScript with discord.js v14, with the same commands and the same behaviour, and delete the Python files.", siteModel)}>
              {tr("Rewrite it in JavaScript")}
            </button>
          </div>
        )}
        {shown === "page" && foreign && (
          <div className="cd-bot-python">
            <p>{tr("{0} needs a computer to build it, so it doesn’t run here. Next.js, React, Vue, Nuxt, Svelte, SvelteKit, Preact, Hono and Express do.", site.name)}</p>
            <button type="button" className="btn btn-light" disabled={Boolean(live) || tested} onClick={() => send(`Rewrite this ${site.name} project in Next.js (App Router, TypeScript), with the same pages, the same look and the same behaviour, and delete the files that are no longer needed.`, siteModel)}>
              {tr("Rewrite it in Next.js")}
            </button>
          </div>
        )}
        {shown === "page" && aids.keys && <Keys remote={remote} />}
        {shown !== "code" && runs !== "python" && !(shown === "page" && foreign) && (printed || out.errors.length > 0 || (shown === "bot" && runs === "script")) && <Console lines={out.lines} onFix={live || tested ? undefined : fix} />}
        {shown === "code" && (
          <FileView
            folder={folder}
            files={files}
            file={file}
            writing={growing?.path}
            chatId={chat.id}
            locked={Boolean(live)}
            tabs={tabs}
            want={want}
            onClose={close}
            onCaret={onCaret}
            onPick={(to) => {
              setPicked(to);
              setView("code");
            }}
            onChange={(to, text) => {
              setView("code");
              writeFile(chat.id, to, text);
            }}
          />
        )}
      </div>
      <Foot
        files={files}
        file={shown === "code" ? file : undefined}
        writing={growing?.path ?? null}
        busy={Boolean(live)}
        caret={shown === "code" && caret.path === file?.path ? caret : null}
        errors={shown === "code" ? 0 : out.errors.length}
        runs={shown !== "code" && !(shown === "bot" && runs === "python") && !(shown === "page" && foreign)}
        onErrors={() => setPrinted(!printed)}
      />
    </section>
  );
}

const sizeOf = (files: CodeFile[]) => {
  const n = files.reduce((sum, f) => sum + (isPicture(f) ? Math.round((f.text.length * 3) / 4) : f.text.length), 0);
  return n < 1000 ? `${n} B` : n < 1e6 ? tr("{0} KB", (n / 1000).toFixed(1)) : tr("{0} MB", (n / 1e6).toFixed(1));
};

/** One quiet line under it: how it goes on the left, how much there is on the right. */
function Foot({ files, file, writing, busy, caret, errors, runs, onErrors }: { files: CodeFile[]; file?: CodeFile; writing: string | null; busy: boolean; caret: { row: number; col: number } | null; errors: number; runs: boolean; onErrors: () => void }) {
  return (
    <footer className="cd-foot">
      {errors && !busy ? (
        <button type="button" data-is="bad" onClick={onErrors}>
          <i aria-hidden="true" /> {many(errors, "error")}
        </button>
      ) : (
        <span data-is={busy ? "busy" : undefined}>
          <i aria-hidden="true" /> {writing ? tr("Writing {0}", writing.split("/").pop()!) : busy ? tr("Kroak is at work") : runs ? tr("Running") : tr("Saved in this browser")}
        </span>
      )}
      <span>
        {file ? (
          <>
            {caret && <span>{tr("Line {0}, column {1}", caret.row, caret.col)}</span>}
            {!isPicture(file) && <span>{many(file.text.split("\n").length, "line")}</span>}
            <span>{sizeOf([file])}</span>
          </>
        ) : (
          <>
            <span>{many(files.length, "file")}</span>
            <span>{sizeOf(files)}</span>
          </>
        )}
      </span>
    </footer>
  );
}

/** An icon in a switch, with its name for the tooltip and for those who listen. */
export const Face = ({ icon: Kind, name }: { icon: Icon; name: string }) => (
  <span className="cd-face" data-tip={name}>
    <Kind size={17} strokeWidth={1.75} />
    <span className="sr-only">{name}</span>
  </span>
);
