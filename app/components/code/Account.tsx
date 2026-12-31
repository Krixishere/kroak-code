import { useEffect, useRef, useState } from "react";
import icon from "../../../src-tauri/icons/128x128@2x.png";
import { IconLoader2, IconUser } from "@/components/keyline";
import { Hold } from "@/components/ui/Buttons";
import { many, say, tr } from "@/lib/code/i18n";
import { makeState } from "@/lib/code/store";
import { native, type Member } from "@/lib/native";
import { hidePop, showPop } from "@/lib/pop";
import { account, accountIn, accountOut, accountWipe, sync } from "@/lib/sync";
import { toast } from "@/lib/toast";
import { when } from "./bits";

const words = (e: unknown) => say(e instanceof Error ? e.message : String(e));
const VIA: Record<Member["via"], string> = { google: "Google", github: "GitHub", discord: "Discord", claude: "Claude" };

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

/** Conversations in an account at krixishere.org (lib/sync). */
export default function Account() {
  const { user, busy, at, n, big, error } = account.use();
  if (!user)
    return (
      <section data-account="out">
        <h3>{tr("Keep your conversations")}</h3>
        <p className="cd-hint">{tr("Signed in, your conversations and their projects are also saved on krixishere.org, under your account. On another computer you sign in the same way and they are there.")}</p>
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
      <div className="cd-set">
        <span>
          {user.name || tr("Signed in")}
          <small>{tr("Signed in with {0}", VIA[user.via] ?? user.via)}</small>
        </span>
        <Hold labels={{ label: tr("Sign out"), hint: tr("Keep holding"), doneLabel: tr("Signed out") }} onConfirm={() => accountOut().catch((e) => void toast.error(words(e)))} />
      </div>
      <div className="cd-set">
        <span>
          {tr("Saved on krixishere.org")}
          <small role="status">{busy ? tr("Bringing both sides together") : at ? `${many(n, "conversation")}, ${when(at)}` : tr("Not yet")}</small>
          {big > 0 && <small>{tr("{0} too large for it, so it stays only here.", many(big, "conversation"))}</small>}
        </span>
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void sync()}>
          {tr("Sync now")}
        </button>
      </div>
      <div className="cd-set">
        <span>
          {tr("Delete the copies on krixishere.org")}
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
  if (!awake) return <span />;
  return (
    <button type="button" className="ap-who" onClick={onOpen}>
      <IconUser size={17} strokeWidth={1.75} /> <span>{user ? user.name || tr("Your account") : tr("Sign in")}</span>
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
        <p>{tr("Sign in to keep your conversations and projects on krixishere.org, under your account. You find them again on every computer.")}</p>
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
