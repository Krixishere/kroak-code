import { useState } from "react";
import { AiLogo } from "@/components/brand-logos";
import { Hold } from "@/components/ui/Buttons";
import { many, say, tr } from "@/lib/code/i18n";
import { native } from "@/lib/native";
import { google, googleIn, googleOut, googleWipe, sync } from "@/lib/sync";
import { toast } from "@/lib/toast";
import { when } from "./bits";

const words = (e: unknown) => say(e instanceof Error ? e.message : String(e));

/** Conversations in the person's own Google Drive (lib/sync). Not there in a build that Google doesn't know. */
export default function Google() {
  const { ready, user, busy, at, n, big, error: last } = google.use();
  const [waits, setWaits] = useState(false);
  const [error, setError] = useState("");
  if (!ready) return null;
  const go = async () => {
    setWaits(true);
    setError("");
    await googleIn().catch((e) => setError(words(e)));
    setWaits(false);
  };
  const problem = error || (last && say(last));
  const wrong = problem && (
    <p className="cd-error" role="alert">
      {problem}
    </p>
  );
  if (!user)
    return (
      <section data-google="out">
        <h3>
          <AiLogo brand="google" size={20} /> {tr("Keep your conversations with Google")}
        </h3>
        <p className="cd-hint">{tr("Your conversations and their projects are then saved in your own Google Drive, in a folder that only Kroak Code opens. Sign in on another computer, and they are there too.")}</p>
        <div className="cd-btns">
          <button type="button" className="btn ap-gpt" disabled={waits} onClick={() => void go()}>
            <AiLogo brand="google" size={18} /> {tr("Continue with Google")}
          </button>
        </div>
        {waits && (
          <p className="cd-hint" role="status">
            {tr("Your browser is open. Sign in there, then come back.")}{" "}
            <button type="button" className="ap-link" onClick={() => void native.googleStop()}>
              {tr("Cancel")}
            </button>
          </p>
        )}
        {wrong}
      </section>
    );
  return (
    <section data-google="in">
      <h3>
        <AiLogo brand="google" size={20} /> Google
      </h3>
      <div className="cd-set">
        <span>
          {user.name || user.email || tr("Signed in")}
          {user.name && user.email && <small>{user.email}</small>}
        </span>
        <Hold labels={{ label: tr("Sign out"), hint: tr("Keep holding"), doneLabel: tr("Signed out") }} onConfirm={() => googleOut().catch((e) => void toast.error(words(e)))} />
      </div>
      <div className="cd-set">
        <span>
          {tr("Saved in Google Drive")}
          <small role="status">{busy ? tr("Bringing both sides together") : at ? `${many(n, "conversation")}, ${when(at)}` : tr("Not yet")}</small>
          {big > 0 && <small>{tr("{0} too large for it, so it stays only here.", many(big, "conversation"))}</small>}
        </span>
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void sync()}>
          {tr("Sync now")}
        </button>
      </div>
      <div className="cd-set">
        <span>
          {tr("Delete the copies at Google")}
          <small>{tr("Signs out every computer. What is on this one stays.")}</small>
        </span>
        <Hold labels={{ label: tr("Delete"), hint: tr("Keep holding"), doneLabel: tr("Deleted") }} onConfirm={() => googleWipe().catch((e) => void toast.error(words(e)))} />
      </div>
      {wrong}
    </section>
  );
}

/** Beside the button that deletes everything: with Google it reaches further. */
export function GoogleHint() {
  const { user } = google.use();
  return user && <p className="cd-hint">{tr("You are signed in with Google. What you delete here is deleted in your Google Drive and on your other computers too.")}</p>;
}
