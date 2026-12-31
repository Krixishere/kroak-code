"use client";

import { useEffect, useState } from "react";
import { Thinking } from "@/components/site/KroakSteps";
import type { Live } from "@/lib/code/chats";
import { isFile, readAnswer } from "@/lib/code/project";
import { prefs } from "@/lib/code/store";
import { creditsFor, sayTally, tokensIn } from "@/lib/tally";
import { many, say, tr } from "@/lib/code/i18n";

/** What it is at: in words. */
export function doing(live: Pick<Live, "text" | "thought" | "steps" | "again" | "views">, s: number, first: string, think = false): string {
  const asked = live.steps?.findLast((x) => x.is === "run");
  if (asked) return asked.at ? tr("Asking {0}", asked.server) : tr("On the computer");
  const part = live.text ? readAnswer(live.text).at(-1) : undefined;
  if (part?.kind === "folder") return tr("Making the folder");
  if (part?.kind === "plan" && part.open) return tr("Making a plan");
  if (part?.kind === "look") return live.views?.at(-1)?.is === "done" ? tr("Looking at the picture") : tr("Taking a picture");
  if (part && isFile(part) && part.kind !== "delete" && part.open) return part.kind === "file" ? tr("Writing {0}", part.path) : tr("Changing {0}", part.path);
  if (live.text) return tr("Writing");
  if (live.again) return tr("Turning thoughts into the answer");
  // Not every service passes the thoughts on. That it thinks is said all the same.
  if (live.thought || (think && s >= 3)) return tr("Thinking");
  return s < 8 ? first : s < 25 ? tr("Still on it") : tr("This one takes a while");
}

/** What it is at right now, with the numbers so far. */
export default function Busy({ first, thinks, ...live }: Live & { /** What it does before anything arrives. */ first: string; /** The model can. */ thinks?: boolean }) {
  const [s, setS] = useState(() => Math.max(0, Math.floor((Date.now() - live.since) / 1000)));
  useEffect(() => {
    const t = setInterval(() => setS(Math.floor((Date.now() - live.since) / 1000)), 500);
    return () => clearInterval(t);
  }, [live.since]);
  const text = doing(live, s, first, thinks && live.think);
  const { numbers } = prefs.use();
  // Of a file it writes whole, how far it has come.
  const part = live.text ? readAnswer(live.text).at(-1) : undefined;
  const rows = part?.kind === "file" && part.open ? part.text.split("\n").length : 0;
  const wrote = tokensIn(live.text.length + live.thought.length);
  return <Thinking text={text} thought={live.text ? "" : live.thought} facts={[`${s} s`, ...(rows ? [many(rows, "line")] : []), ...(numbers ? sayTally({ wrote, credits: creditsFor(live.cost, live.read ?? 0, wrote) }).map(say) : [])]} />;
}
