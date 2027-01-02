"use client";

import { useEffect, useRef, useState } from "react";
import { AiLogo } from "@/components/brand-logos";
import { IconDownload, IconExternalLink, IconRefresh, IconUpload, IconX } from "@/components/keyline";
import Seg from "@/components/kropla/Seg";
import { Action, Hold } from "@/components/ui/Buttons";
import { BinMark } from "@/components/ui/Feedback";
import { isClaude, isOneProvider, type ModelInfo } from "@/lib/ai-models";
import { chats, exportChats, importChats, removeAllChats, site } from "@/lib/code/chats";
import { account } from "@/lib/code/account";
import { flows, removeAllFlows } from "@/lib/code/flows";
import { pictures, removeAllPictures } from "@/lib/code/pictures-client";
import { download } from "@/lib/code/project";
import { LIMIT, type SavedEntry } from "@/lib/code/shared";
import { ding } from "@/lib/code/ding";
import { chooseCodeModel, chooseThink, prefs, resetPrefs, setPrefs, type Prefs } from "@/lib/code/store";
import { hidePop, showPop } from "@/lib/pop";
import { withPasskey, type StepUpResult } from "@/lib/stepup-client";
import { toast } from "@/lib/toast";
import { vanish } from "@/lib/vanish";
import { ModelPick, ThinkPick, when } from "./bits";
import { Flip as Switch, Slider } from "./controls";
import { many, said, say, tr } from "@/lib/code/i18n";
import { AccountHint } from "./Account";
import { usePlace } from "./place";
import Accounts from "./Accounts";
import { ComputerPage } from "./Computer";
import { AppPage } from "./Updates";

export type Page = "accounts" | "computer" | "answers" | "chat" | "editor" | "storage" | "app";
const PAGES = [
  { value: "accounts", label: "Accounts" },
  { value: "computer", label: "Computer" },
  { value: "answers", label: "Answers" },
  { value: "chat", label: "Chat" },
  { value: "editor", label: "Project" },
  { value: "storage", label: "Storage" },
  { value: "app", label: "App" },
] as const;
/** What the page may know about the owner's Claude key: how it starts and ends, and what it can use. */
type ClaudeView = { hint: string; models: string[]; at: number };

export type KeyViews = { claude: ClaudeView | null; oneprovider: { hint: string; at: number } | null };
type Props = KeyViews & { models: ModelInfo[]; siteModel: string };

/** The settings, in a window over whatever is open. */
export default function Settings({ page, onPage, ...rest }: Props & { page: Page | null; onPage: (p: Page | null) => void }) {
  const box = useRef<HTMLDialogElement>(null);
  // While it closes, its last page stays in it.
  const [last, setLast] = useState<Page | null>(page);
  if (page && page !== last) setLast(page);
  const open = page !== null;
  useEffect(() => {
    if (!box.current) return;
    if (open) showPop(box.current);
    else hidePop(box.current);
  }, [open]);
  const at = page ?? last;
  return (
    <dialog
      ref={box}
      className="cd-prefs"
      aria-labelledby="cd-prefs-title"
      onClose={(e) => {
        if (e.target !== e.currentTarget) return;
        setLast(null);
        onPage(null);
      }}
      onPointerDown={(e) => e.target === e.currentTarget && onPage(null)}
    >
      <div className="cd-prefs-in">
        <header>
          <h2 id="cd-prefs-title">{tr("Settings")}</h2>
          <button type="button" className="icon-btn" aria-label={tr("Close")} onClick={() => onPage(null)}>
            <IconX size={18} strokeWidth={1.75} />
          </button>
        </header>
        <nav className="cd-prefs-nav" aria-label={tr("Settings")}>
          {said(PAGES).map((x) => (
            <button key={x.value} type="button" aria-current={x.value === at ? "page" : undefined} onClick={() => onPage(x.value)}>
              {x.label}
            </button>
          ))}
        </nav>
        <div className="cd-settings" key={at}>
          {at === "answers" && <Answers {...rest} />}
          {at === "chat" && <ChatPage />}
          {at === "accounts" && <Accounts />}
          {at === "computer" && <ComputerPage />}
          {at === "app" && <AppPage />}
          {at === "editor" && <EditorPage />}
          {at === "storage" && <Storage />}
        </div>
      </div>
    </dialog>
  );
}

/** Which of the settings are on or off. */
type OnOff = { [K in keyof Prefs]: Prefs[K] extends boolean ? K : never }[keyof Prefs];

function Flip({ of, name, note, onFlip }: { of: OnOff; name: string; note?: string; onFlip?: (on: boolean) => void }) {
  const on = prefs.use()[of];
  return (
    <Switch
      on={on}
      onFlip={() => {
        setPrefs({ [of]: !on });
        onFlip?.(!on);
      }}
    >
      <span>
        {name}
        {note && <small>{note}</small>}
      </span>
    </Switch>
  );
}

function Pick<T extends string | number>({ name, note, value, options, onChange, wrap }: { name: string; note?: string; wrap?: boolean; value: T; options: readonly { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="cd-set">
      <span>
        {name}
        {note && <small>{note}</small>}
      </span>
      <Seg label={name} value={value} options={options} onChange={onChange} wrap={wrap} />
    </div>
  );
}

const CHECKS: Record<Prefs["check"], string> = {
  auto: "The model decides: it tests what could be broken and leaves out small changes. A test it looks at is one more request.",
  always: "The project is run and tested, and the model sees pictures of it and mends what is wrong. That is one more request, sometimes two.",
  test: "The project is run and tested in your browser. It costs nothing.",
  off: "You look at it yourself.",
};
function Answers({ models, siteModel }: Props) {
  const p = prefs.use();
  const { lang, onLang } = usePlace();
  return (
    <section>
      <Pick name={tr("Language")} value={lang} onChange={onLang} options={[{ value: "en", label: "English" }, { value: "pl", label: "Polski" }]} />
      <div className="cd-set">
        <span>{tr("Model")}</span>
        <ModelPick models={models} value={p.model || siteModel} onChange={(id) => chooseCodeModel(id, siteModel)} />
      </div>
      <div className="cd-set">
        <span>
          {tr("Thinking")}
          <small>{tr("For models that can. It takes longer and costs more.")}</small>
        </span>
        <ThinkPick value={p.think} model={models.find((m) => m.id === (p.model || siteModel))} onChange={chooseThink} />
      </div>
      <Pick name={tr("Answers in")} note={tr("Auto answers in the one you write in.")} value={p.speak} onChange={(speak) => setPrefs({ speak })} options={[{ value: "auto", label: tr("Auto") }, { value: "pl", label: "Polski" }, { value: "en", label: "English" }]} />
      <Pick wrap name={tr("Build with")} note={tr("New projects. Auto takes what fits.")} value={p.stack} onChange={(stack) => setPrefs({ stack })} options={[{ value: "any", label: tr("Auto") }, { value: "html", label: "HTML" }, { value: "next", label: "Next.js" }, { value: "react", label: "React" }, { value: "vue", label: "Vue" }, { value: "svelte", label: "Svelte" }]} />
      <Flip of="plan" name={tr("Plan first")} note={tr("A list of steps above the files, ticked off as they are done.")} />
      <Flip of="brief" name={tr("Sum up long conversations")} note={tr("Before one gets too long for the model, its older part goes along as a summary. Nothing disappears from the page.")} />
      <Pick wrap name={tr("When it is done")} note={tr(CHECKS[p.check])} value={p.check} onChange={(check) => setPrefs({ check })} options={[{ value: "auto", label: tr("Up to the AI") }, { value: "always", label: tr("Test and look") }, { value: "test", label: tr("Only test") }, { value: "off", label: tr("Nothing") }]} />
      <Pick name={tr("Words around the files")} value={p.long} onChange={(long) => setPrefs({ long })} options={[{ value: "short", label: tr("Few") }, { value: "normal", label: tr("Normal") }, { value: "full", label: tr("Explain") }]} />
      <Pick name={tr("Comments in the code")} value={p.notes} onChange={(notes) => setPrefs({ notes })} options={[{ value: "few", label: tr("Few") }, { value: "some", label: tr("Some") }, { value: "many", label: tr("Many") }]} />
      <label>
        {tr("Standing instructions")}
        <textarea className="field" rows={6} maxLength={LIMIT.own} value={p.own} onChange={(e) => setPrefs({ own: e.target.value })} placeholder={tr("Always TypeScript. Black and white. Comments in Polish.")} />
      </label>
    </section>
  );
}

/** How the conversation looks and behaves. The first lines show the size as it is set. */
const TIDY: Record<Prefs["tidy"], string> = {
  off: "They stay as the browser heard them. No AI, no credits.",
  clean: "Your own words, without mistakes and filler words.",
  pro: "Without mistakes, and put clearly and professionally.",
};

function ChatPage() {
  const p = prefs.use();
  return (
    <section>
      <div className="cd-say" aria-hidden="true" style={{ fontSize: p.say }}>
        <p>{tr("Make the button bigger")}</p>
        <span>{tr("Done. It is now 56 pixels high.")}</span>
      </div>
      <div className="cd-slide">
        <span>
          {tr("Letter size")} <b>{p.say}</b>
        </span>
        <Slider label={tr("Letter size")} min={13} max={20} value={p.say} onChange={(say) => setPrefs({ say })} text={many(p.say, "pixel")} />
      </div>
      <Flip of="wide" name={tr("Wide column")} note={tr("The words use the whole width of the conversation.")} />
      <Flip of="flow" name={tr("Even pace")} note={tr("Words flow in instead of arriving in clumps.")} />
      <Flip of="thoughts" name={tr("Show the thoughts")} note={tr("They stand open above an answer. Off: one press opens them.")} />
      <Flip of="next" name={tr("What to do next")} note={tr("Quick requests under the newest answer.")} />
      <Flip of="numbers" name={tr("Tokens and credits")} />
      <Flip of="enter" name={tr("Enter sends")} note={tr("Off: Enter starts a new line, and Ctrl or ⌘ with Enter sends.")} />
      <Pick name={tr("I dictate in")} value={p.talk} onChange={(talk) => setPrefs({ talk })} options={[{ value: "", label: tr("Auto") }, { value: "pl-PL", label: "Polski" }, { value: "en-US", label: "English" }]} />
      <Pick name={tr("What I dictate")} note={tr(TIDY[p.tidy])} value={p.tidy} onChange={(tidy) => setPrefs({ tidy })} options={[{ value: "off", label: tr("As heard") }, { value: "clean", label: tr("Clean") }, { value: "pro", label: tr("Polished") }]} />
      <Flip of="ding" name={tr("Sound when an answer is done")} onFlip={(on) => on && ding()} />
      <Flip of="waves" name={tr("Moving background")} note={tr("The waves behind the conversation. They follow the motion and scene settings of the site.")} />
    </section>
  );
}

function EditorPage() {
  const p = prefs.use();
  return (
    <>
      <section>
        <Pick name={tr("After an answer, show")} value={p.after} onChange={(after) => setPrefs({ after })} options={[{ value: "makes", label: tr("What it makes") }, { value: "code", label: tr("The code") }]} />
        <Flip of="auto" name={tr("Run the page as I type")} note={tr("Off: it runs after an answer, and when you press Run again.")} />
        <div className="cd-slide">
          <span>
            {tr("Earlier versions to keep")} <b>{p.keep}</b>
          </span>
          <Slider label={tr("Earlier versions to keep")} min={5} max={40} step={5} value={p.keep} onChange={(keep) => setPrefs({ keep })} text={many(p.keep, "version")} />
        </div>
      </section>
      <section>
        <h3>{tr("Code")}</h3>
        <div className="cd-slide">
          <span>
            {tr("Letter size")} <b>{p.font}</b>
          </span>
          <Slider label={tr("Letter size")} min={11} max={20} value={p.font} onChange={(font) => setPrefs({ font })} text={many(p.font, "pixel")} />
        </div>
        <Pick name={tr("A step in is")} note={tr("For Tab, and for new files the AI writes.")} value={p.indent} onChange={(indent) => setPrefs({ indent })} options={[{ value: 2, label: tr("2 spaces") }, { value: 4, label: tr("4 spaces") }]} />
        <Flip of="tabs" name={tr("Tabs for open files")} />
        <Flip of="wrap" name={tr("Break long lines")} note={tr("Line numbers rest while this is on.")} />
        <Flip of="rows" name={tr("Line numbers")} />
        <Flip of="line" name={tr("Light up the line I write in")} />
      </section>
    </>
  );
}

function Storage() {
  const { list } = chats.use();
  const { list: teams } = flows.use();
  const { list: art } = pictures.use();
  const pick = useRef<HTMLInputElement>(null);
  const kept = list.filter((c) => c.messages.length || c.files.length);
  return (
    <>
      <section>
        <h3>{tr("In this browser")}</h3>
        <p className="cd-hint">
          {many(kept.length, "conversation")}, {many(teams.length, "team")}, {many(art.length, "picture")}{account.use().user ? tr(". Your conversations are in your account too.") : tr(". They stay on this device and go when you clear the browser’s data.")}
        </p>
        <AccountHint />
        <div className="cd-btns">
          <button type="button" className="btn btn-outline" disabled={!kept.length} onClick={() => download(exportChats(kept), "kroak-code.json")}>
            <IconDownload size={16} strokeWidth={1.75} /> {tr("Export conversations")}
          </button>
          <button type="button" className="btn btn-outline" onClick={() => pick.current?.click()}>
            <IconUpload size={16} strokeWidth={1.75} /> {tr("Import")}
          </button>
          <input
            ref={pick}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                const n = importChats(JSON.parse(await f.text()));
                if (n) toast(tr("{0} added", many(n, "conversation")));
                else toast.error(tr("There are no conversations in this file"));
              } catch {
                toast.error(tr("This file isn’t an export of Kroak Code"));
              }
            }}
          />
          <Hold
            labels={{ label: tr("Delete everything here"), hint: tr("Keep holding"), doneLabel: tr("Deleted") }}
            onConfirm={async () => {
              await Promise.all([removeAllChats(), removeAllFlows(), removeAllPictures()]).catch(() => toast.error(tr("Some of it couldn’t be deleted")));
            }}
          />
        </div>
      </section>
      <section>
        <h3>{tr("Settings")}</h3>
        <p className="cd-hint">{tr("Everything on the Chat and Project pages, and the language, length and comments of answers. Your model, thinking and standing instructions stay.")}</p>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => {
            const undo = resetPrefs();
            toast(tr("Settings are as they were at first"), { undo });
          }}
        >
          <IconRefresh size={16} strokeWidth={1.75} /> {tr("Back to the first settings")}
        </button>
      </section>
    </>
  );
}

