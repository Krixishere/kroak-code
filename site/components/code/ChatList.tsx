"use client";

import { useDeferredValue, useState } from "react";
import { IconAppWindow, IconCloudUp, IconCopy, IconFileCode, IconFileDownload, IconMessage, IconMore, IconPencil, IconPin, IconPinOff, IconSearch, IconShapes } from "@/components/keyline";
import { BinMark } from "@/components/ui/Feedback";
import { chats, exportChats, openChat, pinChat, removeChat, rename, site, type Chat, type Live } from "@/lib/code/chats";
import { download, fileName } from "@/lib/code/project";
import { toast } from "@/lib/toast";
import { appearSoon, vanish } from "@/lib/vanish";
import { tint } from "@/components/site/Matrix";
import { doing } from "./Busy";
import { Item, Menu, Rename, when, Working } from "./bits";
import { many, say, tr } from "@/lib/code/i18n";
import { siteOf } from "@/lib/code/site";

/** What came of it, as an icon: a page, drawings, other code, or only words so far. */
function Mark({ chat: c, live }: { chat: Chat; live?: Live }) {
  if (live) return <Working colour={tint(doing(live, 0, "")[1])} />;
  const has = (r: RegExp) => c.files.some((f) => r.test(f.path));
  const Kind = !c.files.length ? IconMessage : has(/\.html?$/) || siteOf(c.files) ? IconAppWindow : c.files.every((f) => /\.(svg|png|jpe?g|webp|gif)$/.test(f.path)) ? IconShapes : IconFileCode;
  return <Kind size={17} strokeWidth={1.75} />;
}

/** The conversations kept in this browser. */
export default function ChatList({ here, onPick }: { /** The open one is on screen. */ here: boolean; onPick: () => void }) {
  const { list, open, live, ready } = chats.use();
  const [q, setQ] = useState("");
  const [naming, setNaming] = useState<string | null>(null);
  const find = useDeferredValue(q.trim().toLowerCase());
  const shown = list.filter((c) => !find || c.title.toLowerCase().includes(find) || c.messages.some((m) => m.content.toLowerCase().includes(find)));

  const drop = (c: Chat) => {
    const row = () => document.querySelector(`[data-chat="${c.id}"]`);
    let back = () => {};
    void vanish(row(), () => (back = removeChat(c.id)));
    toast.info(tr("Conversation deleted"), {
      undo: () => {
        back();
        appearSoon(row);
      },
    });
  };
  const copyId = async (c: Chat) => {
    try {
      await navigator.clipboard.writeText(c.id);
      toast(tr("ID copied"));
    } catch {
      toast.error(tr("The browser didn’t let me copy it."));
    }
  };
  const keep = async (c: Chat) => {
    try {
      await site.keep(c);
      toast(tr("A copy is on the site now. Settings lists them"));
    } catch (e) {
      toast.error(say((e as Error).message));
    }
  };

  return (
    <section className="cd-list" aria-label={tr("Conversations")}>
      {list.length > 4 && (
        <label className="cd-find">
          <IconSearch size={15} strokeWidth={1.75} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Search")} aria-label={tr("Search the conversations")} />
        </label>
      )}
      <ul>
        {shown.map((c) => (
            <li key={c.id} data-chat={c.id} data-on={here && c.id === open}>
              {naming === c.id ? (
                <Rename value={c.title} label={tr("Name of the conversation")} onSave={(v) => rename(c.id, v)} onDone={() => setNaming(null)} />
              ) : (
                <div className="cd-row">
                  <button
                    type="button"
                    aria-current={(here && c.id === open) || undefined}
                    onClick={() => {
                      openChat(c.id);
                      onPick();
                    }}
                  >
                    <span className="cd-mark">
                      <Mark chat={c} live={live[c.id]} />
                    </span>
                    <b>{c.title || tr("New project")}</b>
                    {c.pinned && <IconPin size={13} strokeWidth={1.75} aria-label={tr("Pinned")} />}
                  </button>
                  <Menu label={tr("More for {0}", c.title || tr("New project"))} icon={<IconMore size={16} />}>
                    <>
                      <p>
                        {when(c.at)}
                        {c.files.length > 0 && `, ${many(c.files.length, "file")}`}
                      </p>
                      <Item icon={<IconPencil size={16} strokeWidth={1.75} />} act={() => setNaming(c.id)}>
                        {tr("Rename")}
                      </Item>
                      <Item icon={c.pinned ? <IconPinOff size={16} strokeWidth={1.75} /> : <IconPin size={16} strokeWidth={1.75} />} act={() => pinChat(c.id)}>
                        {c.pinned ? tr("Unpin") : tr("Pin")}
                      </Item>
                      <Item icon={<IconCopy size={16} strokeWidth={1.75} />} act={() => void copyId(c)}>
                        {tr("Copy its ID")}
                      </Item>
                      <Item icon={<IconFileDownload size={16} strokeWidth={1.75} />} act={() => download(exportChats([c]), `${fileName(c.title)}.json`)}>
                        {tr("Export")}
                      </Item>
                      <Item icon={<BinMark />} act={() => drop(c)} danger>
                        {tr("Delete")}
                      </Item>
                    </>
                  </Menu>
                </div>
              )}
            </li>
        ))}
      </ul>
      {ready && !shown.length && find && <p className="cd-none">{tr("Nothing matches.")}</p>}
    </section>
  );
}
