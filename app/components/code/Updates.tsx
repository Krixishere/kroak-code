import { useEffect, useRef } from "react";
import { IconRefresh } from "@/components/keyline";
import Kropla from "@/components/kropla/Kropla";
import { Flip } from "./controls";
import { Action } from "@/components/ui/Buttons";
import { native, type System } from "@/lib/native";
import { makeState } from "@/lib/code/store";
import { tr } from "@/lib/code/i18n";
import { toast } from "@/lib/toast";
import { hidePop, showPop } from "@/lib/pop";
import { linesOf, partOf } from "@/lib/notes";
import { whatsNew } from "@/lib/whats-new";
import { about } from "./About";
import { met } from "./Account";

/** Newer versions of the app: looked for by itself, fetched in the background, put in when the person is ready. */
const OFF = "kroak:updates-off";
const EVERY = 4 * 3600e3;
type News = { system: System | null; auto: boolean; ready: string | null; notes: string; share: number | null; later: string | null };
const news = makeState<News>({ system: null, auto: localStorage.getItem(OFF) !== "1", ready: null, notes: "", share: null, later: null });

async function look(): Promise<string | null> {
  const stop = await native.onProgress((share) => news.set({ share }));
  try {
    const found = await native.update();
    if (found) news.set({ ready: found.version, notes: found.notes });
    return found?.version ?? null;
  } finally {
    stop();
    news.set({ share: null });
  }
}
const restart = () => native.restart().catch(() => toast.error(tr("The new version couldn’t be put in. Download it from GitHub.")));

/** A small window in the corner once a new version is here. It takes nothing away from whoever is writing. */
export function UpdateNote() {
  const { auto, ready, notes, later } = news.use();
  useEffect(() => void native.system().then((system) => news.set({ system })), []);
  useEffect(() => {
    if (!auto) return;
    // Quiet when it fails: without a connection the app works on, and the next look comes by itself.
    const quiet = () => void look().catch(() => {});
    const first = setTimeout(quiet, 4000);
    const again = setInterval(quiet, EVERY);
    return () => {
      clearTimeout(first);
      clearInterval(again);
    };
  }, [auto]);
  if (!ready || later === ready) return null;
  return (
    <section className="ap-news kp-seen" role="dialog" aria-labelledby="ap-news-title">
      <Kropla blur={8} />
      <h2 id="ap-news-title" role="status">
        {tr("Version {0} is ready", ready)}
      </h2>
      <Lines of={linesOf(notes)} />
      <div className="cd-btns">
        <button type="button" className="btn btn-outline" onClick={() => news.set({ later: ready })}>
          {tr("Later")}
        </button>
        <button type="button" className="btn btn-light" onClick={restart}>
          {tr("Restart and update")}
        </button>
      </div>
    </section>
  );
}
const Lines = ({ of }: { of: string[] }) =>
  of.length > 0 && (
    <ul>
      {of.map((l) => (
        <li key={l}>{l}</li>
      ))}
    </ul>
  );

/** What the version brought: by itself once after an update, and whenever somebody asks for it. */
const LAST = "kroak:version";
export function WhatsNew() {
  const { open } = whatsNew.use();
  const { yes } = met.use();
  const { system } = news.use();
  const box = useRef<HTMLDialogElement>(null);
  const version = system?.version;
  useEffect(() => {
    // One window at a time: whoever is greeted first hears of it the next time.
    if (!version || !yes) return;
    const last = localStorage.getItem(LAST);
    localStorage.setItem(LAST, version);
    if (last && last !== version && partOf(version)) whatsNew.set({ open: true });
  }, [version, yes]);
  useEffect(() => {
    if (!box.current) return;
    if (open && version) {
      showPop(box.current);
      box.current.querySelector("h2")?.focus();
    } else hidePop(box.current);
  }, [open, version]);
  const close = () => whatsNew.set({ open: false });
  return (
    <dialog ref={box} className="cd-prefs ap-ask ap-new" aria-labelledby="ap-new-title" onClose={() => open && close()} onPointerDown={(e) => e.target === e.currentTarget && close()}>
      {version && (
        <div>
          <h2 id="ap-new-title" tabIndex={-1}>
            {tr("New in version {0}", version)}
          </h2>
          <Lines of={linesOf(partOf(version))} />
          <footer>
            <a className="btn btn-outline" href="https://github.com/Krixishere/kroak-code/releases" target="_blank" rel="noreferrer">
              {tr("All versions")}
            </a>
            <button type="button" className="btn btn-light" onClick={close}>
              {tr("Got it")}
            </button>
          </footer>
        </div>
      )}
    </dialog>
  );
}

/** Asked for in the menu of a Mac. */
export async function lookNow() {
  try {
    if (!(await look())) toast(tr("This is the newest version"));
  } catch {
    toast.error(tr("GitHub didn’t answer"));
  }
}

export function AppPage() {
  const { system, auto, ready, share } = news.use();
  return (
    <section>
      <div className="cd-set">
        <span>
          Kroak Code {system?.version}
          <small>{ready ? tr("Version {0} is ready", ready) : share !== null ? tr("Fetching the new version, {0}%", share) : tr("New versions come from GitHub, and only signed ones are taken.")}</small>
        </span>
        {ready ? (
          <button type="button" className="btn btn-light" onClick={restart}>
            <IconRefresh size={16} strokeWidth={1.75} /> {tr("Restart and update")}
          </button>
        ) : (
          <Action
            className="btn-outline"
            action={async () => {
              if (!(await look())) toast(tr("This is the newest version"));
            }}
            labels={{ label: tr("Look for a new version"), busyLabel: tr("Looking"), doneLabel: tr("Looked"), failLabel: tr("GitHub didn’t answer") }}
          />
        )}
      </div>
      <Flip
        on={auto}
        onFlip={() => {
          localStorage.setItem(OFF, auto ? "1" : "0");
          news.set({ auto: !auto });
        }}
      >
        <span>
          {tr("Update by itself")}
          <small>{tr("It looks every few hours and fetches the new version. It is put in when you press Restart.")}</small>
        </span>
      </Flip>
      <div className="cd-set">
        <span>
          {tr("About Kroak Code")}
          <small>{tr("The build, this computer, and where to find us")}</small>
        </span>
        <button type="button" className="btn btn-outline" onClick={() => about.set({ open: true })}>
          {tr("Show")}
        </button>
      </div>
      <p className="cd-hint">
        {tr("The code of the app is open:")}{" "}
        <a href="https://github.com/Krixishere/kroak-code" target="_blank" rel="noreferrer">
          github.com/Krixishere/kroak-code
        </a>
      </p>
    </section>
  );
}
