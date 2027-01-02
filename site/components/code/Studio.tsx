"use client";

import { useMenu } from "@/lib/menu";
import { useEffect, useEffectEvent, useState } from "react";
import { IconPanelLeft, IconPanelRight, IconPlus } from "@/components/keyline";
import Seg from "@/components/kropla/Seg";
import type { ModelInfo } from "@/lib/ai-models";
import { wakeAccount } from "@/lib/code/account";
import { chats, draft, loadChats, meet, newChat } from "@/lib/code/chats";
import { isFile, readAnswer } from "@/lib/code/project";
import { loadFlows } from "@/lib/code/flows";
import { kit } from "@/lib/code/kit-client";
import { wakeLater } from "@/lib/code/later";
import { loadPictures } from "@/lib/code/pictures-client";
import type { Kit as KitType } from "@/lib/code/shared";
import { loadPrefs, moveIn, prefs, setPrefs } from "@/lib/code/store";
import Chat from "./Chat";
import HopWindow from "./HopWindow";
import Project from "./Project";
import Settings, { type KeyViews, type Page } from "./Settings";
import Split from "./Split";
import Side, { isNarrow, TABS, type Tab } from "./Side";
import { keepLang, speak, tr, type Lang } from "@/lib/code/i18n";
import { Place, usePlace, type Guest } from "./place";
import { later } from "@/lib/later";

const Agents = later(() => import("./Agents"));
const Effects = later(() => import("./Effects"));
const Images = later(() => import("./Images"));
const Kit = later(() => import("./Kit"));
const Models = later(() => import("./Models"));

const isTab = (v: string): v is Tab => TABS.some((t) => t.id === v);

type StudioProps = KeyViews & { name: string; models: ModelInfo[]; siteModel: string; ready: boolean; mine: KitType; lang: Lang };

/** Kroak Code in the language picked for it. The words are looked up while it draws, so a change redraws all of it. */
export default function Studio({ lang: first, guest = null, ...rest }: StudioProps & { guest?: Guest | null }) {
  const [lang, setLang] = useState(first);
  speak(lang);
  const onLang = (l: Lang) => {
    keepLang(l);
    setLang(l);
  };
  return (
    <Place value={{ guest, lang, onLang }}>
      <Whole {...rest} />
    </Place>
  );
}

function Whole({ name, models, siteModel, ready, claude, oneprovider, mine }: Omit<StudioProps, "lang">) {
  const { guest, lang } = usePlace();
  const [tab, setTab] = useState<Tab>("code");
  /** The settings window, and the page of it that is open. */
  const [settings, setSettings] = useState<Page | null>(null);
  // Once opened, a page stays: its canvas, its preview and what was typed are there on the way back.
  const [been, setBeen] = useState<Tab[]>(["code"]);
  const go = (t: Tab) => {
    setTab(t);
    setBeen((b) => (b.includes(t) ? b : [...b, t]));
    history.replaceState(history.state, "", t === "code" ? location.pathname : `#${t}`);
  };
  const space = guest?.id;
  useEffect(() => {
    moveIn(space);
    loadPrefs();
    void loadChats().then(() => wakeLater(siteModel));
    void wakeAccount();
    void loadFlows();
    void loadPictures();
    const at = location.hash.slice(1);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only known in the browser
    if (isTab(at)) go(at);
    else if (at === "settings") setSettings("answers");
  }, [space, siteModel]);
  useEffect(() => kit.set(mine), [mine]);
  useEffect(() => meet(models), [models]);
  const toCode = () => {
    go("code");
    reveal(true);
    setPart("project");
  };

  const { list, open, live } = chats.use();
  const chat = list.find((c) => c.id === open) ?? null;
  /** On a phone, one of the two at a time. */
  const [part, setPart] = useState<"chat" | "project">("chat");
  /** The project alone, over the whole page. */
  const [wide, setWide] = useState(false);
  // Words put into the box to write in: on a phone, that side comes to the front.
  const given = draft.use().n;
  const [taken, setTaken] = useState(given);
  if (taken !== given) {
    setTaken(given);
    setPart("chat");
    setWide(false);
  }
  const { folded, split, panel } = prefs.use();
  /** An empty project has nothing to show, so its side opens only when asked for. */
  const [bare, setBare] = useState(false);
  const words = open ? live[open]?.text : undefined;
  const any = Boolean(chat?.files.length || (words && readAnswer(words).some(isFile)));
  const shown = any ? panel : bare;
  const full = wide && shown && any;
  const reveal = (on: boolean) => {
    setBare(on);
    setWide(false);
    if (any || on) setPrefs({ panel: on });
  };
  /** The sidebar lies over the page: on a phone, or when closed and the pointer is at the edge. */
  const [side, setSide] = useState(false);
  // Closed last time, it is closed from the first picture on, instead of sliding away.
  const [still, setStill] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setStill(false), 200);
    return () => clearTimeout(t);
  }, []);
  const toggle = () => {
    if (isNarrow()) return setSide(!side);
    setPrefs({ folded: !folded });
    setSide(false);
  };
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
    if (key === ",") {
      e.preventDefault();
      return setSettings(settings ? null : "answers");
    }
    if (settings || !(key === "b" || (key === "j" && tab === "code"))) return;
    e.preventDefault();
    if (key === "b") toggle();
    else if (isNarrow()) setPart(part === "chat" ? "project" : "chat");
    else reveal(!shown);
  });
  useEffect(() => {
    const f = (e: KeyboardEvent) => onKey(e);
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
  const fresh = () => {
    newChat();
    setBare(false);
    go("code");
    setPart("chat");
    if (isNarrow()) setSide(false);
  };
  useMenu({ fresh, go, settings: setSettings });
  const [want, setWant] = useState<{ path: string; line?: number; n: number }>({ path: "", n: 0 });

  const pages: Record<Tab, () => React.ReactNode> = {
    code: () => (
      <div className="cd-two" data-part={part} data-panel={shown} data-full={full || undefined} style={{ "--chat": `${split}%` } as React.CSSProperties}>
        <Chat
          onComputer={() => setSettings("computer")}
          onAccounts={() => setSettings("accounts")}
          chat={chat}
          models={models}
          siteModel={siteModel}
          onKit={() => go("kit")}
          onOpenFile={(path, line) => {
            setWant({ path, line, n: want.n + 1 });
            setPart("project");
            reveal(true);
          }}
        />
        <Split />
        <Project key={open} chat={chat} siteModel={siteModel} want={want} full={full} onFull={setWide} />
        <button type="button" className="cd-key cd-reveal" aria-label={shown ? tr("Hide the project, Ctrl J") : tr("Show the project, Ctrl J")} aria-expanded={shown} onClick={() => reveal(!shown)}>
          <IconPanelRight size={19} strokeWidth={1.75} />
        </button>
      </div>
    ),
    agents: () => <Agents models={models} siteModel={siteModel} onCode={toCode} />,
    images: () => <Images models={models} siteModel={siteModel} onCode={toCode} />,
    effects: () => <Effects onCode={toCode} />,
    kit: () => <Kit />,
    models: () => <Models models={models} siteModel={siteModel} claude={Boolean(claude)} oneprovider={Boolean(oneprovider)} onConnect={setSettings} />,
  };

  return (
    <div className="studio" lang={lang} data-folded={folded} data-still={still}>
      <Side
        name={name}
        tab={tab}
        folded={folded}
        out={side}
        onOut={setSide}
        onToggle={toggle}
        onNew={fresh}
        settings={settings !== null}
        onSettings={(page = "answers") => {
          setSettings(page);
          if (isNarrow()) setSide(false);
        }}
        onTab={(t) => {
          go(t);
          if (isNarrow()) setSide(false);
          if (t === "code") setPart("chat");
        }}
      />
      <div className="cd-main">
        <div className="cd-open" inert={!folded}>
          <button type="button" className="cd-key" aria-label={tr("Open the sidebar, Ctrl B")} aria-expanded={false} onClick={toggle}>
            <IconPanelLeft size={19} strokeWidth={1.75} />
          </button>
          <button type="button" className="cd-key" aria-label={tr("New project")} onClick={fresh}>
            <IconPlus size={20} strokeWidth={1.75} />
          </button>
        </div>
        <header className="cd-top">
          <button type="button" className="icon-btn" aria-label={tr("Menu")} aria-expanded={side} onClick={() => setSide(true)}>
            <IconPanelLeft size={19} strokeWidth={1.75} />
          </button>
          {tab === "code" ? (
            <Seg
              label={tr("Show")}
              value={part}
              onChange={setPart}
              options={[
                { value: "chat", label: tr("Chat") },
                { value: "project", label: tr("Result") },
              ]}
            />
          ) : (
            <b>{tr(TABS.find((t) => t.id === tab)!.label)}</b>
          )}
          <button
            type="button"
            className="icon-btn"
            aria-label={tr("New project")}
            onClick={fresh}
          >
            <IconPlus size={20} strokeWidth={1.75} />
          </button>
        </header>
        {!ready && (
          <p className="cd-keyless">
            {guest ? (
              tr("No model answers here yet. Ask the owner of the site.")
            ) : (
              <>
                {tr("Nothing is connected yet, so nothing answers here.")}{" "}
                <button type="button" onClick={() => setSettings("accounts")}>
                  {tr("Continue with ChatGPT")}
                </button>{" "}
                <button type="button" onClick={() => setSettings("accounts")}>
                  {tr("Use your Claude account")}
                </button>{" "}
                <button type="button" onClick={() => setSettings("accounts")}>
                  {tr("Use a key of your own")}
                </button>
              </>
            )}
          </p>
        )}
        {TABS.filter((t) => been.includes(t.id)).map(({ id: t, label }) => (
          <section key={t} className="cd-page-of" data-tab={t} aria-label={tr(label)} hidden={t !== tab}>
            {pages[t]()}
          </section>
        ))}
      </div>
      <HopWindow />
      <Settings page={settings} onPage={setSettings} models={models} siteModel={siteModel} claude={claude} oneprovider={oneprovider} />
    </div>
  );
}
