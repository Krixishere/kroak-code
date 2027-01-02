"use client";

import { useDeferredValue, useState } from "react";
import { IconAppWindow, IconBranch, IconClock, IconCloudUp, IconCopy, IconFileCode, IconFileDownload, IconMessage, IconMore, IconPencil, IconPin, IconPinOff, IconSearch, IconShapes } from "@/components/keyline";
import { BinMark } from "@/components/ui/Feedback";
import { chats, copyChat, exportChats, openChat, pinChat, removeChat, rename, site, type Chat, type Live } from "@/lib/code/chats";
import { account } from "@/lib/code/account";
import { later } from "@/lib/code/later";
import { download, fileName } from "@/lib/code/project";
import { toast } from "@/lib/toast";
import { appearSoon, vanish } from "@/lib/vanish";
import { Item, Menu, Rename, when, Working } from "./bits";
import { many, say, tr } from "@/lib/code/i18n";
import { siteOf } from "@/lib/code/site";

/** What came of it, as an icon: a page, drawings, other code, or only words so far. */
function Mark({ chat: c, live }: { chat: Chat; live?: Live }) {
  const waits = later.use().list.some((x) => x.chat === c.id && x.at);
  if (live) return <Working />;
  if (waits) return <IconClock size={17} strokeWidth={1.75} aria-label={tr("A question waits for its time")} />;
  const has = (r: RegExp) => c.files.some((f) => r.test(f.path));
  const Kind = !c.files.length ? IconMessage : has(/\.html?$/) || siteOf(c.files) ? IconAppWindow : c.files.every((f) => /\.(svg|png|jpe?g|webp|gif)$/.test(f.path)) ? IconShapes : IconFileCode;
  return <Kind size={17} strokeWidth={1.75} />;
}

/** The conversations kept in this browser. */
export default function ChatList({ here, onPick }: { /** The open one is on screen. */ here: boolean; onPick: () => void }) {
  const { list, open, live, ready } = chats.use();
  const synced = Boolean(account.use().user);
  const [q, setQ] = useState("");
  const [naming, setNaming] = useState<string | null>(null);
  const find = useDeferredValue(q.trim().toLowerCase());
  const shown = list.filter((c) => !find || c.title.toLowerCase().includes(find) || c.messages.some((m) => m.content.toLowerCase().includes(find)));

  const drop = (c: Chat) => {
    const where = () => document.querySelector(`[data-chat="${c.id}"]`);
    let back = () => {};
    void vanish(where(), () => (back = removeChat(c.id)));
    toast.info(tr("Conversation deleted"), {
      undo: () => {
        back();
        appearSoon(where);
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

  const row = (c: Chat) => (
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
              {c.messages.length + c.files.length > 0 && (
                <Item
                  icon={<IconBranch size={16} strokeWidth={1.75} />}
                  act={() => {
                    copyChat(c.id);
                    onPick();
                  }}
                >
                  {tr("Duplicate")}
                </Item>
              )}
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
  );
  const pinned = shown.filter((c) => c.pinned);
  const rest = shown.filter((c) => !c.pinned);

  return (
    <section className="cd-list" aria-label={tr("Conversations")}>
      {list.length > 4 && (
        <label className="cd-find">
          <IconSearch size={15} strokeWidth={1.75} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Search")} aria-label={tr("Search the conversations")} />
        </label>
      )}
      <div className="cd-lists">
        {pinned.length > 0 && (
          <>
            <h2>{tr("Pinned")}</h2>
            <ul>{pinned.map(row)}</ul>
          </>
        )}
        {rest.length > 0 && (
          <>
            <h2>{tr("Recent")}</h2>
            <ul>{rest.map(row)}</ul>
          </>
        )}
      </div>
      {ready && !shown.length && find && <p className="cd-none">{tr("Nothing matches.")}</p>}
    </section>
  );
}
