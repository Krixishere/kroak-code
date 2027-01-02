"use client";

import { useState } from "react";
import { IconChevronDown, IconLayers } from "@/components/keyline";
import type { ModelInfo } from "@/lib/ai-models";
import { canSum, sumUpNow, taken, type Brief, type Chat, type Live, type Taken } from "@/lib/code/chats";
import { locale, tr } from "@/lib/code/i18n";
import { kit } from "@/lib/code/kit-client";
import { prefs } from "@/lib/code/store";
import { limitsOf, tokens } from "@/lib/model-limits";
import Md from "./Md";
import { Menu } from "./bits";

/** How full something is: a line that fills up. */
export const Bar = ({ part }: { part: number }) => (
  <i className="cd-fill" data-full={part >= 0.9 || undefined} aria-hidden="true">
    <i style={{ transform: `scaleX(${Math.min(1, part)})` }} />
  </i>
);
/** Above nothing it is never said to be 0%. */
export const percent = (part: number) => (part > 0 && part < 0.01 ? "<1%" : `${Math.min(100, Math.round(part * 100))}%`);

const count = (n: number) => (n < 1000 ? n.toLocaleString(locale()) : tokens(n));
const AROUND = 2 * Math.PI * 7;
const NAMES: Record<Taken["parts"][number]["id"], string> = { rules: "Instructions", kit: "Skills and servers", files: "Project files", docs: "Attached files", talk: "Conversation", found: "Looked up on the way" };

/**
 * A ring beside the model: how much of what it can read at once goes along with a question. Inside, what fills it, and a
 * button that sums up the older part of the conversation. What else can run out goes in as `children`.
 */
export default function Room({ chat, live, busy, siteModel, model, children, onOpen }: { chat: Chat | null; live?: Live; busy: boolean; siteModel: string; model?: ModelInfo; children?: React.ReactNode; onOpen?: () => void }) {
  prefs.use();
  kit.use();
  const begun = Boolean(chat && (chat.messages.length || chat.files.length));
  if (!begun && !children) return null;
  const { parts, all: used, guess } = taken(chat, live);
  const all = model && limitsOf(model).context;
  const part = all ? used / all : 0;
  const about = guess ? "≈ " : "";
  return (
    <Menu
      label={all ? tr("Context: {0} full", percent(part)) : tr("Context")}
      role="dialog"
      className="icon-btn cd-room"
      onOpen={onOpen}
      icon={
        <svg viewBox="0 0 18 18" width={18} height={18} data-full={part >= 0.9 || undefined} aria-hidden="true">
          <circle cx={9} cy={9} r={7} />
          {part > 0 && <circle cx={9} cy={9} r={7} strokeDasharray={`${Math.max(0.03, Math.min(1, part)) * AROUND} ${AROUND}`} />}
        </svg>
      }
    >
      <div className="cd-room-in">
        <section>
          <h4>
            {tr("Context")} {all && <b>{about + percent(part)}</b>}
          </h4>
          <i className="cd-parts" aria-hidden="true">
            {parts.map((x) => (
              <i key={x.id} data-of={x.id} style={{ flexGrow: x.n }} />
            ))}
            {all && all > used && <i style={{ flexGrow: all - used }} />}
          </i>
          <p>{all ? tr("{0} of {1} tokens", about + count(used), count(all)) : tr("{0} tokens. This model doesn’t say how many it can read at once.", about + count(used))}</p>
          <dl>
            {parts.map((x) => (
              <div key={x.id}>
                <dt data-of={x.id}>{tr(NAMES[x.id])}</dt>
                <dd>{count(x.n)}</dd>
              </div>
            ))}
            {all && all > used && (
              <div>
                <dt>{tr("Still free")}</dt>
                <dd>{count(all - used)}</dd>
              </div>
            )}
          </dl>
        </section>
        {chat && chat.messages.length > 0 && (
          <section>
            <button type="button" className="btn btn-outline" data-close disabled={busy || !canSum(chat)} onClick={() => void sumUpNow(chat.id, siteModel)}>
              <IconLayers size={16} strokeWidth={1.75} /> {tr("Sum up the conversation")}
            </button>
            <p>{canSum(chat) ? tr("The model then reads a summary of the older messages. You still see all of them here.") : tr("There is nothing older to sum up yet.")}</p>
          </section>
        )}
        {children}
      </div>
    </Menu>
  );
}

/** Where the summary ends, in the conversation: the messages above it go along only as these words. */
export function Summary({ brief }: { brief: Brief }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="cd-brief" data-open={open}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{tr("Summed up to here for the model")}</span>
        <IconChevronDown size={14} />
      </button>
      <div className="collapse-y" data-open={open} inert={!open}>
        <div>{open && <Md text={brief.text} className="kroak-reply" />}</div>
      </div>
    </li>
  );
}
