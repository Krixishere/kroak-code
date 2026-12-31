import { useEffect, useRef, useState } from "react";
import { IconAlertCircle, IconFolder, IconLaptop, IconSettings } from "@/components/keyline";
import { Tick } from "@/components/ui/Feedback";
import { chooseMode, computer, forget, pickFolder, reply, setMode, type Act, type Mode, type Question } from "@/lib/computer";
import { say, tr } from "@/lib/code/i18n";
import { hidePop, showPop } from "@/lib/pop";
import { toast } from "@/lib/toast";
import { Menu } from "./bits";

const MODES: { value: Mode; label: string; note: string }[] = [
  { value: "off", label: "No access", note: "The AI stays inside the app." },
  { value: "ask", label: "Asks first", note: "It looks around in the work folder. Before it runs a command or changes a file, it asks." },
  { value: "edit", label: "Changes files", note: "It also changes files in the work folder by itself. It asks before commands and before everything outside." },
  { value: "free", label: "Works on its own", note: "It asks for nothing except places with passwords and keys. Ends when you close the app." },
];
const words = (e: unknown) => say(e instanceof Error ? e.message : String(e));
const tell = (e: unknown) => void toast.error(words(e));

/** Beside the box: how much it may do here. White once it may do anything at all. */
export function ComputerPick({ onMore }: { onMore: () => void }) {
  const { now } = computer.use();
  if (!now) return null;
  const at = tr(MODES.find((m) => m.value === now.mode)!.label);
  return (
    <Menu label={`${tr("Access to the computer")}: ${at}`} className={`icon-btn ap-hands${now.mode === "off" ? "" : " ap-on"}`} icon={<IconLaptop size={17} strokeWidth={1.75} />}>
      <div className="cd-kit-list">
        <p>{tr("Access to the computer")}</p>
        {MODES.map((m) => (
          <button key={m.value} type="button" role="menuitemradio" aria-checked={now.mode === m.value} title={tr(m.note)} onClick={() => chooseMode(m.value)}>
            <Tick size={15} /> <span>{tr(m.label)}</span>
          </button>
        ))}
      </div>
      <button type="button" role="menuitem" onClick={onMore}>
        <IconSettings size={16} strokeWidth={1.75} /> <span>{tr("Folder and permissions")}</span>
      </button>
    </Menu>
  );
}

const DID: Record<Act, string> = { run: "Commands", look: "Reading in {0}", change: "Changing files in {0}", open: "Opening things" };

export function ComputerPage() {
  const { now } = computer.use();
  if (!now) return null;
  return (
    <>
      <section>
        <h3>{tr("What the AI may do on this computer")}</h3>
        <div className="ap-modes" role="radiogroup" aria-label={tr("Access to the computer")}>
          {MODES.map((m) => (
            <button key={m.value} type="button" role="radio" aria-checked={now.mode === m.value} className="cd-set" onClick={() => chooseMode(m.value)}>
              <span>
                {tr(m.label)}
                <small>{tr(m.note)}</small>
              </span>
              {now.mode === m.value && <Tick size={18} />}
            </button>
          ))}
        </div>
      </section>
      <section>
        <h3>{tr("Work folder")}</h3>
        <div className="cd-set">
          <span className="ap-path">
            {now.folder}
            <small>{tr("Here it reads without asking. Paths and commands begin here.")}</small>
          </span>
          <button type="button" className="btn btn-outline" onClick={() => void pickFolder().catch(tell)}>
            <IconFolder size={16} strokeWidth={1.75} /> {tr("Choose")}
          </button>
        </div>
        {now.allowed.length > 0 && (
          <div className="cd-set">
            <span className="ap-path">
              {tr("Allowed until you close the app")}
              {now.allowed.map((a, i) => (
                <small key={i}>{tr(DID[a.act], a.at ?? "")}</small>
              ))}
            </span>
            <button type="button" className="btn btn-outline" onClick={() => void forget()}>
              {tr("Take back")}
            </button>
          </div>
        )}
        <p className="cd-hint">{tr("What it reads and what commands answer goes to the service of the model you picked. A command can do whatever you can do here, so read it before you allow it.")}</p>
      </section>
    </>
  );
}

const TITLES: Record<Act, string> = { run: "Run this command?", look: "Read this?", change: "Change this?", open: "Open this?" };
/** A question comes when it wants to: a click that was meant for something else doesn't answer it. */
const SOON = 450;

export function ComputerAsk() {
  const { question, sure } = computer.use();
  const box = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const since = useRef(0);
  const due = Boolean(question) || sure;
  // What was asked stays while the window leaves.
  const [last, setLast] = useState<Question | "sure" | null>(null);
  const now = question ?? (sure ? "sure" : null);
  if (now && now !== last) setLast(now);
  useEffect(() => {
    if (!box.current) return;
    if (due) {
      since.current = performance.now();
      showPop(box.current);
      // No button has the focus: Enter, still being typed elsewhere, must not say yes.
      title.current?.focus();
    } else hidePop(box.current);
  }, [due, question]);
  const no = () => (computer.get().question ? reply("no") : computer.set({ sure: false }));
  const press = (f: () => void) => () => performance.now() - since.current > SOON && f();
  // The word of a window that closed comes a moment later. When the next question is up by then, it isn't meant for that one.
  return (
    <dialog ref={box} className="cd-prefs ap-ask" aria-labelledby="ap-ask-title" onClose={(e) => due && !e.currentTarget.open && no()}>
      {last === "sure" ? (
        <div>
          <h2 id="ap-ask-title" ref={title} tabIndex={-1}>
            {tr("Let it work without asking?")}
          </h2>
          <p>{tr("It then runs commands and changes or deletes files anywhere on this computer, as you could. A model makes mistakes, and a page or file it reads can mislead it. Use this only while you watch, and keep a copy of what matters.")}</p>
          <footer>
            <button type="button" className="btn btn-outline" onClick={press(no)}>
              {tr("Keep asking")}
            </button>
            <button
              type="button"
              className="btn btn-light"
              onClick={press(() => {
                computer.set({ sure: false });
                void setMode("free").catch(tell);
              })}
            >
              {tr("Let it work")}
            </button>
          </footer>
        </div>
      ) : last ? (
        <div>
          <h2 id="ap-ask-title" ref={title} tabIndex={-1}>
            {tr(TITLES[last.act])}
          </h2>
          <pre className="ap-what">{last.what}</pre>
          {last.folder && <p className="ap-path">{tr("In {0}", last.folder)}</p>}
          {last.before !== null && <Part name={tr("Now")} text={last.before} />}
          {last.after !== null && <Part name={tr("Afterwards")} text={last.after} />}
          {last.private && (
            <p className="ap-warn">
              <IconAlertCircle size={17} strokeWidth={1.75} /> {tr("Passwords or keys may lie here. What it reads goes to the service of the model.")}
            </p>
          )}
          <footer>
            <button type="button" className="btn btn-outline" onClick={press(no)}>
              {tr("Don’t allow")}
            </button>
            {last.covers !== null && (
              <button type="button" className="btn btn-outline" title={last.covers ? tr(DID[last.act], last.covers) : undefined} onClick={press(() => reply("on"))}>
                {tr(last.act === "run" ? "Allow all commands until I close the app" : "Allow in this folder until I close the app")}
              </button>
            )}
            <button type="button" className="btn btn-light" onClick={press(() => reply("once"))}>
              {tr("Allow once")}
            </button>
          </footer>
        </div>
      ) : null}
    </dialog>
  );
}
const Part = ({ name, text }: { name: string; text: string }) => (
  <section>
    <h3>{name}</h3>
    <pre tabIndex={0}>{text || " "}</pre>
  </section>
);
