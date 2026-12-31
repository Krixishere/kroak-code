import { useEffect } from "react";
import { IconRefresh, IconX } from "@/components/keyline";
import Kropla from "@/components/kropla/Kropla";
import Switch from "@/components/kropla/Switch";
import { Action } from "@/components/ui/Buttons";
import { native, type System } from "@/lib/native";
import { makeState } from "@/lib/code/store";
import { tr } from "@/lib/code/i18n";
import { toast } from "@/lib/toast";
import { about } from "./About";

/** Newer versions of the app: looked for by itself, fetched in the background, put in when the person is ready. */
const OFF = "kroak:updates-off";
const EVERY = 4 * 3600e3;
type News = { system: System | null; auto: boolean; ready: string | null; share: number | null; later: string | null };
const news = makeState<News>({ system: null, auto: localStorage.getItem(OFF) !== "1", ready: null, share: null, later: null });

async function look(): Promise<string | null> {
  const stop = await native.onProgress((share) => news.set({ share }));
  try {
    const found = await native.update();
    if (found) news.set({ ready: found.version });
    return found?.version ?? null;
  } finally {
    stop();
    news.set({ share: null });
  }
}
const restart = () => native.restart().catch(() => toast.error(tr("The new version couldn’t be put in. Download it from GitHub.")));

/** A small pane in the corner once a new version is here. */
export function UpdateNote() {
  const { auto, ready, later } = news.use();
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
    <div className="ap-news kp-seen" role="status">
      <Kropla blur={8} />
      <p>{tr("Version {0} is ready", ready)}</p>
      <button type="button" className="btn btn-light" onClick={restart}>
        {tr("Restart")}
      </button>
      <button type="button" className="icon-btn" aria-label={tr("Later")} title={tr("Later")} onClick={() => news.set({ later: ready })}>
        <IconX size={16} strokeWidth={1.75} />
      </button>
    </div>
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
            <IconRefresh size={16} strokeWidth={1.75} /> {tr("Restart")}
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
      <button
        type="button"
        role="switch"
        aria-checked={auto}
        className="cd-set"
        onClick={() => {
          localStorage.setItem(OFF, auto ? "1" : "0");
          news.set({ auto: !auto });
        }}
      >
        <span>
          {tr("Update by itself")}
          <small>{tr("It looks every few hours and fetches the new version. It is put in when you press Restart.")}</small>
        </span>
        <Switch on={auto} />
      </button>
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
