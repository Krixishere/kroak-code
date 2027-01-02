import { useEffect, useRef, useState } from "react";
import icon from "../../../src-tauri/icons/128x128@2x.png";
import { IconPhotoPlus, IconLoader2, IconUser } from "@/components/keyline";
import { Hold } from "@/components/ui/Buttons";
import { many, say, tr } from "@/lib/code/i18n";
import { makeState } from "@/lib/code/store";
import { native, type Member } from "@/lib/native";
import { changeMe, me, portrait } from "@/lib/profile";
import { hidePop, showPop } from "@/lib/pop";
import { account, accountIn, accountOut, accountWipe, sync } from "@/lib/sync";
import { toast } from "@/lib/toast";
import { when } from "./bits";

const words = (e: unknown) => say(e instanceof Error ? e.message : String(e));
const VIA: Record<Member["via"], string> = { google: "Google", github: "GitHub", discord: "Discord", claude: "Claude", clerk: "krixishere.dev" };

/** The sign-in that waits for the browser, wherever it was begun. */
const door = makeState({ waits: false, error: "" });
async function enter() {
  if (door.get().waits) return;
  door.set({ waits: true, error: "" });
  let error = "";
  await accountIn().catch((e) => (error = words(e)));
  door.set({ waits: false, error });
}

function Door({ children }: { children?: React.ReactNode }) {
  const { waits, error } = door.use();
  return (
    <>
      <div className="cd-btns">
        <button type="button" className="btn btn-light" disabled={waits} onClick={() => void enter()}>
          {waits && <IconLoader2 size={17} strokeWidth={1.75} className="spin" />} {waits ? tr("Waiting for the browser") : tr("Sign in")}
        </button>
        {children}
      </div>
      {waits && (
        <p className="cd-hint" role="status">
          {tr("Your browser is open. Sign in there, then come back.")}{" "}
          <button type="button" className="ap-link" onClick={() => void native.accountStop()}>
            {tr("Cancel")}
          </button>
        </p>
      )}
      {error && (
        <p className="cd-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

/** Their picture, or the first letter of the name until there is one. */
function Portrait({ name, size }: { name: string; size: number }) {
  const { picture } = me.use();
  return picture ? <img className="ap-face" src={picture} width={size} height={size} alt="" draggable={false} /> : <span className="ap-face" style={{ width: size, height: size, fontSize: size * 0.44 }} aria-hidden="true">{[...name.trim()][0]?.toUpperCase() ?? <IconUser size={size * 0.5} strokeWidth={1.75} />}</span>;
}

/** Name and picture, the same on every computer (lib/profile). Kept without a button to press for it. */
function Who({ user }: { user: Member }) {
  const mine = me.use();
  const name = mine.name || user.name;
  const file = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const take = async (f?: File | null) => {
    if (!f) return;
    const picture = await portrait(f);
    if (!picture) return void toast.error(tr("This file isn’t a picture that can be opened."));
    changeMe({ picture });
    void sync();
  };
  const rename = (to: string) => {
    const next = to.replace(/\s+/g, " ").trim().slice(0, 60);
    if (!next || next === name) return;
    changeMe({ name: next });
    void sync();
  };
  return (
    <div className="ap-me">
      <button
        type="button"
        aria-label={tr("Choose a picture")}
        data-over={over || undefined}
        onClick={() => file.current?.click()}
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOver(false);
          void take(e.dataTransfer.files[0]);
        }}
      >
        <Portrait name={name} size={76} />
        <IconPhotoPlus size={20} strokeWidth={1.75} />
      </button>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          void take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <div>
        <label>
          <span className="sr-only">{tr("Your name")}</span>
          <input
            key={name}
            className="field"
            defaultValue={name}
            maxLength={60}
            autoComplete="off"
            spellCheck={false}
            placeholder={tr("Your name")}
            onBlur={(e) => {
              rename(e.target.value);
              if (!e.target.value.trim()) e.target.value = name;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key !== "Escape") return;
              // Escape takes back what was typed; the window stays.
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.value = name;
              e.currentTarget.blur();
            }}
          />
        </label>
        <small>
          {tr("Signed in with {0}", VIA[user.via] ?? user.via)}
          {mine.picture && (
            <button type="button" className="ap-link" onClick={() => (changeMe({ picture: "" }), void sync())}>
              {tr("Remove the picture")}
            </button>
          )}
        </small>
      </div>
    </div>
  );
}

/** Conversations in an account at krixishere.dev (lib/sync). */
export default function Account() {
  const { user, busy, at, n, big, error } = account.use();
  if (!user)
    return (
      <section data-account="out">
        <h3>{tr("Keep your conversations")}</h3>
        <p className="cd-hint">{tr("Signed in, your conversations and their projects are also saved on krixishere.dev, with your name and picture. On another computer you sign in the same way and everything is there by itself.")}</p>
        {error && (
          <p className="cd-error" role="alert">
            {say(error)}
          </p>
        )}
        <Door />
      </section>
    );
  return (
    <section data-account="in">
      <h3>{tr("Your account")}</h3>
      <Who user={user} />
      <div className="cd-set">
        <span>
          {tr("The same on all your computers")}
          <small role="status">{busy ? tr("Bringing both sides together") : at ? `${many(n, "conversation")}, ${when(at)}` : tr("Not yet")}</small>
          {big > 0 && <small>{tr("{0} too large for it, so it stays only here.", many(big, "conversation"))}</small>}
        </span>
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void sync()}>
          {tr("Sync now")}
        </button>
      </div>
      <div className="cd-set">
        <span>
          {tr("Sign out here")}
          <small>{tr("The conversations stay on this computer and in your account.")}</small>
        </span>
        <Hold labels={{ label: tr("Sign out"), hint: tr("Keep holding"), doneLabel: tr("Signed out") }} onConfirm={() => accountOut().catch((e) => void toast.error(words(e)))} />
      </div>
      <div className="cd-set">
        <span>
          {tr("Delete the copies on krixishere.dev")}
          <small>{tr("Signs out every computer. What is on this one stays.")}</small>
        </span>
        <Hold labels={{ label: tr("Delete"), hint: tr("Keep holding"), doneLabel: tr("Deleted") }} onConfirm={() => accountWipe().catch((e) => void toast.error(words(e)))} />
      </div>
      {error && (
        <p className="cd-error" role="alert">
          {say(error)}
        </p>
      )}
    </section>
  );
}

/** At the foot of the sidebar: who is signed in, or the way there. */
export function AccountKey({ onOpen }: { onOpen: () => void }) {
  const { awake, user } = account.use();
  const { name, picture } = me.use();
  if (!awake) return <span />;
  return (
    <button type="button" className="ap-who" onClick={onOpen}>
      {user && picture ? <Portrait name={name} size={26} /> : <IconUser size={17} strokeWidth={1.75} />} <span>{user ? name || user.name || tr("Your account") : tr("Sign in")}</span>
    </button>
  );
}

/** Beside the button that deletes everything: signed in, it reaches further. */
export function AccountHint() {
  const { user } = account.use();
  return user && <p className="cd-hint">{tr("You are signed in. What you delete here is deleted from your account and on your other computers too.")}</p>;
}

/** The first thing somebody sees, once: sign in, or not now. */
const MET = "kroak:met";
export const met = makeState({ yes: localStorage.getItem(MET) === "1" });
export function Welcome() {
  const { awake, user } = account.use();
  const { yes } = met.use();
  const box = useRef<HTMLDialogElement>(null);
  const due = awake && !yes;
  const leave = () => {
    localStorage.setItem(MET, "1");
    met.set({ yes: true });
  };
  useEffect(() => {
    if (user) leave();
  }, [user]);
  useEffect(() => {
    if (!box.current) return;
    if (due && !user) {
      showPop(box.current);
      box.current.querySelector<HTMLElement>(".btn-light")?.focus();
    } else hidePop(box.current);
  }, [due, user]);
  const skip = () => {
    if (door.get().waits) void native.accountStop();
    leave();
  };
  return (
    <dialog ref={box} className="cd-prefs ap-welcome ap-hello" aria-labelledby="ap-hello-title" onClose={() => due && !user && skip()}>
      <div>
        <img src={icon} width={96} height={96} alt="" draggable={false} />
        <h2 id="ap-hello-title">{tr("Welcome to Kroak Code")}</h2>
        <p>{tr("Sign in to keep your conversations and projects on krixishere.dev, under your account. You find them again on every computer.")}</p>
        <Door>
          <button type="button" className="ap-link ap-skip" onClick={skip}>
            {tr("Skip for now")}
          </button>
        </Door>
        <small>{tr("Without an account everything stays on this computer. You can sign in later under Settings, Accounts.")}</small>
      </div>
    </dialog>
  );
}
