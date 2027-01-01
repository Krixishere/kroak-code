import "@/app/globals.css";
import "@/app/dither.css";
import "@/app/mono.css";
import "@/app/kropla.css";
import "@/app/feedback.css";
import "@/app/kroak.css";
import "@/app/settings.css";
import "@/app/admin/admin.css";
import "@/app/admin/(dashboard)/shell.css";
import "@/app/admin/(dashboard)/pages.css";
import "@/app/admin/(dashboard)/glass.css";
import "@/app/admin/(dashboard)/code/code.css";
import "@/app/admin/(dashboard)/code/project.css";
import "@fontsource-variable/mona-sans/wdth.css";
import "@fontsource-variable/geist-mono/wght.css";
import "./app.css";
import "./glass.css";

import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import Yield from "@/components/kropla/Yield";
import GlobalToast from "@/components/ui/GlobalToast";
import TooltipLayer from "@/components/ui/TooltipLayer";
import Studio from "@/components/code/Studio";
import About from "@/components/code/About";
import { UpdateNote, WhatsNew } from "@/components/code/Updates";
import { Welcome } from "@/components/code/Account";
import { PlanWelcome } from "@/components/code/Accounts";
import { ComputerAsk } from "@/components/code/Computer";
import { accounts, wakeChatGpt } from "@/lib/accounts";
import { wakeComputer } from "@/lib/computer";
import { wakeAccount } from "@/lib/sync";
import { studioProps } from "@/lib/code/studio-props";
import { native } from "@/lib/native";
import { patchFetch } from "@/lib/net";
import { patchLinks } from "@/lib/links";
import { getSettings, NATURAL, onSettings, putSaved } from "@/lib/settings";

type Props = Awaited<ReturnType<typeof studioProps>>;

function App({ first }: { first: Props }) {
  const [props, setProps] = useState(first);
  const { now } = accounts.use();
  useEffect(() => {
    let on = true;
    void studioProps().then((p) => on && setProps(p));
    return () => void (on = false);
  }, [now]);
  return (
    <>
      <div className="ap-bar" data-tauri-drag-region />
      <div className="min-h-screen bg-bg">
        <div className="sh-page">
          <main className="sh-main">
            <Studio {...props} />
          </main>
        </div>
      </div>
      <Welcome />
      <WhatsNew />
      <PlanWelcome />
      <About />
      <ComputerAsk />
      <UpdateNote />
      <GlobalToast />
      <TooltipLayer />
      <Yield />
    </>
  );
}

putSaved();
patchFetch();
patchLinks();
if (navigator.vendor.startsWith("Apple")) document.documentElement.dataset.webkit = "";
void native.system().then((s) => (document.documentElement.dataset.os = s.os));
if ("mac" in document.documentElement.dataset) {
  let clear = true; // as the window starts (system.rs)
  const fit = () => {
    const now = getSettings().ice <= NATURAL;
    if (now !== clear) void native.pane((clear = now));
  };
  fit();
  onSettings(fit);
}
void wakeChatGpt();
void wakeComputer();
void wakeAccount();
void studioProps().then((first) =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App first={first} />
    </StrictMode>,
  ),
);
