"use client";

import { AccountKey } from "./Account";
import { useRef } from "react";
import { IconArrowLeft, IconBrush, IconCodeXml, IconCpu, IconLogout, IconPanelLeft, IconPlus, IconPuzzle, IconSettings, IconSparkles, IconWorkflow, type Icon } from "@/components/keyline";
import Beta from "./Beta";
import ChatList from "./ChatList";
import { tr } from "@/lib/code/i18n";
import { useGuest } from "./place";
import type { Page } from "./Settings";

export const TABS = [
  { id: "code", label: "Code", icon: IconCodeXml },
  { id: "agents", label: "Agents", icon: IconWorkflow },
  { id: "images", label: "Images", icon: IconBrush },
  { id: "effects", label: "Effects", icon: IconSparkles },
  { id: "kit", label: "Skills and servers", icon: IconPuzzle },
  { id: "models", label: "Models", icon: IconCpu },
] as const satisfies readonly { id: string; label: string; icon: Icon }[];
export type Tab = (typeof TABS)[number]["id"];

/** Below this the sidebar lies over the page (code.css). */
export const isNarrow = () => innerWidth <= 900;

/**
 * The sidebar: a new project, the other sections and the conversations, all by name. Closed it is gone; the pointer at the window's edge slides
 * it out over the page for as long as it stays there.
 */
export default function Side({
  name,
  tab,
  onTab,
  folded,
  out,
  onOut,
  onToggle,
  onNew,
  onSettings,
  settings,
}: {
  name: string;
  tab: Tab;
  onTab: (t: Tab) => void;
  folded: boolean;
  /** Slid out over the page: on a phone, or while closed. */
  out: boolean;
  onOut: (v: boolean) => void;
  onToggle: () => void;
  onNew: () => void;
  onSettings: (page?: Page) => void;
  /** The settings are open. */
  settings: boolean;
}) {
  const guest = useGuest();
  const box = useRef<HTMLElement>(null);
  const drag = useRef<{ id: number; x: number; t: number; by: number } | null>(null);
  const drop = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || !box.current) return;
    box.current.style.cssText = "";
    // Far enough, or a flick.
    if (d.by < -90 || (d.by < -20 && d.by / (performance.now() - d.t) < -0.4)) onOut(false);
  };
  const key = (t: (typeof TABS)[number]) => (
    <button key={t.id} type="button" aria-current={t.id === tab ? "page" : undefined} onClick={() => onTab(t.id)}>
      <t.icon size={17} strokeWidth={1.75} /> {tr(t.id === "kit" && guest ? "Skills" : t.label)}
    </button>
  );
  return (
    <>
      <div className="cd-scrim" data-open={out} onClick={() => onOut(false)} aria-hidden="true" />
      <div className="cd-edge" aria-hidden="true" onPointerEnter={(e) => e.pointerType === "mouse" && onOut(true)} />
      <div className="cd-slot">
        <aside
          ref={box}
          className="cd-left"
          data-open={out}
          aria-label={name}
          onKeyDown={(e) => e.key === "Escape" && onOut(false)}
          onPointerLeave={(e) => e.pointerType === "mouse" && folded && !isNarrow() && onOut(false)}
          onPointerDown={(e) => {
            if (e.pointerType !== "mouse" && out) drag.current = { id: e.pointerId, x: e.clientX, t: performance.now(), by: 0 };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            d.by = Math.min(0, e.clientX - d.x);
            if (d.by < -8) e.currentTarget.style.cssText = `transform: translateX(${d.by}px); transition: none`;
          }}
          onPointerUp={drop}
          onPointerCancel={drop}
        >
          <h1 className="sr-only">{name}</h1>
          <header>
            <button type="button" className="cd-key" aria-label={folded ? tr("Keep it open, Ctrl B") : tr("Close the sidebar, Ctrl B")} aria-expanded={!folded} onClick={onToggle}>
              <IconPanelLeft size={19} strokeWidth={1.75} />
            </button>
            <Beta />
          </header>
          <nav aria-label={tr("Sections")}>
            <button type="button" onClick={onNew}>
              <IconPlus size={17} strokeWidth={1.75} /> {tr("New project")}
            </button>
            {/* The code itself is behind every conversation below. */}
            {TABS.filter((t) => t.id !== "code").map(key)}
          </nav>
          <ChatList here={tab === "code"} onPick={() => onTab("code")} />
          <footer>
            {guest ? (
              <button type="button" className="cd-key" aria-label={tr("Sign out, {0}", guest.email)} onClick={() => void guest.signOut()}>
                <IconLogout size={19} strokeWidth={1.75} />
              </button>
            ) : (
              <AccountKey onOpen={() => onSettings("accounts")} />
            )}
            <button type="button" className="cd-key" aria-label={tr("Settings, Ctrl comma")} aria-haspopup="dialog" aria-expanded={settings} onClick={() => onSettings()}>
              <IconSettings size={19} strokeWidth={1.75} />
            </button>
          </footer>
        </aside>
      </div>
    </>
  );
}
