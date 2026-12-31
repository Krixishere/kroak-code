import { useEffect, useRef, useState } from "react";
import icon from "../../../src-tauri/icons/128x128@2x.png";
import { IconBrandGithub, IconSparkles, IconWorld, IconX } from "@/components/keyline";
import { CopyButton } from "@/components/ui/Feedback";
import { locale, tr } from "@/lib/code/i18n";
import { makeState } from "@/lib/code/store";
import { native, type System } from "@/lib/native";
import { hidePop, showPop } from "@/lib/pop";
import { whatsNew } from "@/lib/whats-new";

/** What this app is, which build of it, what it runs on, and where its people are. */
const REPO = "https://github.com/Krixishere/kroak-code";
export const about = makeState({ open: false });

const NAMES = { macos: "macOS", windows: "Windows", linux: "Linux" };
const ENGINES = { macos: "WebKit", windows: "WebView2", linux: "WebKitGTK" };
const chip = ({ os, arch }: System) => (arch === "aarch64" ? (os === "macos" ? "Apple silicon" : "ARM64") : os === "macos" ? "Intel" : "64-bit");
const day = (s: string) => new Date(`${s}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });

export default function About() {
  const { open } = about.use();
  const box = useRef<HTMLDialogElement>(null);
  const [s, setS] = useState<System | null>(null);
  useEffect(() => void native.system().then(setS), []);
  useEffect(() => {
    if (!box.current) return;
    if (open) {
      showPop(box.current);
      box.current.querySelector("h2")?.focus();
    } else hidePop(box.current);
  }, [open]);
  const close = () => about.set({ open: false });
  const facts = s && {
    Version: `${s.version} beta`,
    Build: [s.commit, s.built && day(s.built)].filter(Boolean).join(", "),
    System: [`${NAMES[s.os]} ${s.on}`.trim(), chip(s)].join(", "),
    Engine: [`${ENGINES[s.os]} ${s.engine}`.trim(), `Tauri ${s.tauri}`].join(", "),
    License: tr("MIT, open source"),
  };
  return (
    <dialog ref={box} className="cd-prefs ap-welcome ap-about" aria-labelledby="ap-about-title" onClose={close} onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div>
        <button type="button" className="icon-btn" aria-label={tr("Close")} onClick={close}>
          <IconX size={18} strokeWidth={1.75} />
        </button>
        <img src={icon} width={104} height={104} alt="" draggable={false} />
        <h2 id="ap-about-title" tabIndex={-1}>Kroak Code</h2>
        <p>{tr("Build pages, apps and bots by talking to an AI.")}</p>
        {facts && s && (
          <dl>
            {Object.entries(facts).map(([name, value]) => (
              <div key={name}>
                <dt>{tr(name)}</dt>
                <dd>
                  {name === "Build" && s.commit ? (
                    <a href={`${REPO}/commit/${s.commit}`} target="_blank" rel="noreferrer">
                      {value}
                    </a>
                  ) : (
                    value || tr("Unknown")
                  )}
                </dd>
              </div>
            ))}
            <div>
              <dt>{tr("Safety")}</dt>
              <dd>
                <a href={`${REPO}/blob/main/SAFETY.md`} target="_blank" rel="noreferrer">
                  {tr("How to check that it is safe")}
                </a>
              </dd>
            </div>
            <div>
              <dt>{tr("Made by")}</dt>
              <dd>
                <a href="https://github.com/Krixishere" target="_blank" rel="noreferrer">
                  krix
                </a>
              </dd>
            </div>
          </dl>
        )}
        <nav aria-label={tr("Links")}>
          <a className="btn btn-outline" href="https://krixishere.org" target="_blank" rel="noreferrer">
            <IconWorld size={16} strokeWidth={1.75} /> {tr("Website")}
          </a>
          <a className="btn btn-outline" href={REPO} target="_blank" rel="noreferrer">
            <IconBrandGithub size={16} stroke={1.75} /> GitHub
          </a>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              close();
              whatsNew.set({ open: true });
            }}
          >
            <IconSparkles size={16} strokeWidth={1.75} /> {tr("What’s new")}
          </button>
        </nav>
        <footer>
          <span>© {s?.built?.slice(0, 4) || 2026} krix</span>
          {/* For a report: in English, whatever the app speaks */}
          <CopyButton text={() => `Kroak Code\n${Object.entries(facts ?? {}).map(([k, v]) => `${k}: ${v}`).join("\n")}`} className="ap-link" copied={tr("Copied")} size={14}>
            {tr("Copy details")}
          </CopyButton>
        </footer>
      </div>
    </dialog>
  );
}
