"use client";

import { IconBrain, IconChevronDown, IconDownload, IconFileDownload, IconRefresh, IconX } from "@/components/keyline";
import Kropla from "@/components/kropla/Kropla";
import { chats, exportChats } from "@/lib/code/chats";
import { tr } from "@/lib/code/i18n";
import { download } from "@/lib/code/project";
import { Menu } from "./bits";

const MEANS = [
  { icon: IconRefresh, name: "It keeps changing", note: "Buttons and settings can move after an update." },
  { icon: IconFileDownload, name: "Keep a copy", note: "Conversations stay on this device. Save the ones that matter to a file." },
  { icon: IconBrain, name: "The AI makes mistakes", note: "Look through the code before you use it for real." },
];

/** That this is a beta, and on a click what that means. Long: with a few words, for the empty start. */
export default function Beta({ long }: { long?: boolean }) {
  const kept = chats.use().list.filter((c) => c.messages.length || c.files.length);
  return (
    <Menu
      role="dialog"
      wide
      label={tr("About the beta")}
      className={long ? "cd-beta cd-beta-long" : "cd-beta"}
      icon={long && <Kropla rim={9} bend={12} blur={2} />}
      text={
        <>
          <b>{tr("Beta")}</b>
          {long && (
            <>
              <span>{tr("Some things may still change")}</span>
              <IconChevronDown size={15} strokeWidth={1.75} aria-hidden="true" />
            </>
          )}
        </>
      }
    >
      <div className="cd-about">
        <header>
          <h3>{tr("Kroak Code is in beta")}</h3>
          <button type="button" className="icon-btn" aria-label={tr("Close")} data-close>
            <IconX size={17} strokeWidth={1.75} />
          </button>
        </header>
        <ul className="cd-good">
          {MEANS.map(({ icon: Icon, name, note }) => (
            <li key={name}>
              <Icon size={19} strokeWidth={1.75} aria-hidden="true" />
              <span>
                {tr(name)}
                <small>{tr(note)}</small>
              </span>
            </li>
          ))}
        </ul>
        {kept.length > 0 && (
          <button type="button" className="btn btn-light" data-close onClick={() => download(exportChats(kept), "kroak-code.json")}>
            <IconDownload size={16} strokeWidth={1.75} /> {tr("Export conversations")}
          </button>
        )}
      </div>
    </Menu>
  );
}
