"use client";

import { useState } from "react";
import { IconArrowUp, IconClock, IconPencil, IconX } from "@/components/keyline";
import { chats, pin, pinned, suggest } from "@/lib/code/chats";
import { atTime, dropLater, holds, later, sendNow, soonTimes, waitingIn, type Later } from "@/lib/code/later";
import { tr } from "@/lib/code/i18n";
import { Item } from "./bits";

/** The questions that wait, over the box: when each goes, and what can still be done about it. */
export default function Waiting({ chat, busy }: { chat: string; busy: boolean }) {
  const mine = waitingIn(later.use().list, chat);
  chats.use();
  if (!mine.length) return null;
  const held = !busy && holds(chat);
  const when = (x: Later) => (x.at ? tr("Planned for {0}", atTime(x.at)) : held ? tr("Waits for you") : tr("Goes after this answer"));
  const back = (x: Later) => {
    if (x.shots?.length) pin(x.shots);
    if (x.docs?.length) pinned.set((s) => ({ docs: [...s.docs, ...x.docs!] }));
    suggest(x.text);
    dropLater(x.id);
  };
  return (
    <ul className="cd-waiting" aria-label={tr("Questions that wait")}>
      {mine.map((x) => (
        <li key={x.id}>
          <IconClock size={15} strokeWidth={1.75} />
          <span>
            <b>{x.again ? tr("The last question once more") : x.text || x.docs?.[0]?.name || tr("Pictures")}</b>
            <small>{when(x)}</small>
          </span>
          <button type="button" className="icon-btn" disabled={busy} aria-label={tr("Send it now")} title={tr("Send it now")} onClick={() => void sendNow(x)}>
            <IconArrowUp size={15} strokeWidth={1.75} />
          </button>
          {!x.again && (
            <button type="button" className="icon-btn" aria-label={tr("Put it back in the box")} title={tr("Put it back in the box")} onClick={() => back(x)}>
              <IconPencil size={14} strokeWidth={1.75} />
            </button>
          )}
          <button type="button" className="icon-btn" aria-label={tr("Don’t send it")} title={tr("Don’t send it")} onClick={() => dropLater(x.id)}>
            <IconX size={14} strokeWidth={2} />
          </button>
        </li>
      ))}
    </ul>
  );
}

const two = (n: number) => String(n).padStart(2, "0");
/** What the field for a time reads and writes: the time here, without a zone. */
const local = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
};

/** The times to pick from, in the menu of the plus. */
export function Times({ resets, onPick }: { /** When a used-up plan goes on. */ resets?: number; onPick: (at: number) => void }) {
  const [times] = useState(() => [...(resets && resets > Date.now() ? [{ label: "When the plan goes on", at: resets }] : []), ...soonTimes()]);
  const [own, setOwn] = useState(() => local(Date.now() + 2 * 3600e3));
  const at = new Date(own).getTime();
  const [late, setLate] = useState(false);
  return (
    <>
      {times.map((t) => (
        <Item key={t.label} icon={<IconClock size={16} strokeWidth={1.75} />} act={() => onPick(t.at)}>
          {tr(t.label)} <small>{atTime(t.at)}</small>
        </Item>
      ))}
      <form
        className="cd-when"
        onSubmit={(e) => {
          e.preventDefault();
          if (!(at > Date.now())) return setLate(true);
          onPick(at);
          (e.currentTarget.closest("[popover]") as HTMLElement | null)?.hidePopover();
        }}
      >
        <input className="field" type="datetime-local" value={own} aria-label={tr("Day and time")} aria-invalid={late} onChange={(e) => (setOwn(e.target.value), setLate(false))} />
        <button type="submit" className="btn btn-light">
          {tr("Set")}
        </button>
      </form>
      <p>{late ? tr("That time is over already.") : tr("Kroak Code has to be open then. If it isn’t, the question goes when you open it.")}</p>
    </>
  );
}
