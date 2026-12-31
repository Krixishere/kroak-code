import { useEffect, useEffectEvent } from "react";
import { about } from "@/components/code/About";
import { lookNow } from "@/components/code/Updates";
import type { Page } from "@/components/code/Settings";
import type { Tab } from "@/components/code/Side";
import { lang } from "./code/i18n";
import { native } from "./native";
import { whatsNew } from "./whats-new";

/** The page answers some keys itself. Those must not count again when the menu hears them too. */
let answered = 0;
addEventListener("keydown", (e) => {
  if (e.isTrusted && e.metaKey) setTimeout(() => e.defaultPrevented && (answered = performance.now()));
});

/** What is picked in the bar at the top of a Mac (src-tauri/src/menu.rs). */
export function useMenu({ fresh, go, settings }: { fresh: () => void; go: (tab: Tab) => void; settings: (page: Page) => void }) {
  const polish = lang() === "pl";
  useEffect(() => void native.menu(polish).catch(() => {}), [polish]);
  const on = useEffectEvent((what: string) => {
    if (performance.now() - answered < 200) return;
    // A question about this computer waits for its answer.
    if (document.querySelector(".ap-ask[open]:not(.ap-new)")) return;
    if (what === "about") return about.set({ open: true });
    about.set({ open: false });
    if (what === "new-in") return whatsNew.set({ open: true });
    whatsNew.set({ open: false });
    if (what === "settings") return settings("answers");
    if (what === "updates") {
      settings("app");
      return void lookNow();
    }
    if (document.querySelector("dialog[open]:not(.ap-about)")) return;
    if (what === "new") fresh();
    else if (what.startsWith("tab:")) go(what.slice(4) as Tab);
    else if (what === "side" || what === "project") dispatchEvent(new KeyboardEvent("keydown", { key: what === "side" ? "b" : "j", metaKey: true, cancelable: true }));
  });
  useEffect(() => {
    const off = native.onMenu((what) => on(what));
    return () => void off.then((f) => f());
  }, []);
}
