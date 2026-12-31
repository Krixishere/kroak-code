"use client";

import { useEffect, useState } from "react";
import { Thinking } from "@/components/site/KroakSteps";
import type { Pattern } from "@/components/site/Matrix";
import type { Live } from "@/lib/code/chats";
import { isFile, readAnswer } from "@/lib/code/project";
import { prefs } from "@/lib/code/store";
import { creditsFor, sayTally, tokensIn } from "@/lib/tally";
import { many, say, tr } from "@/lib/code/i18n";
import { openHop } from "./HopWindow";
import { atIt } from "./Steps";

/** What it is at: the words, and the lights that go with them. */
export function doing(live: Pick<Live, "text" | "thought" | "steps" | "again" | "views">, s: number, first: string, think = false): [text: string, pattern: Pattern] {
  // On the computer they take turns, so the first is the one at work.
  const asked = live.steps?.find((x) => x.is === "run" && x.does) ?? live.steps?.findLast((x) => x.is === "run");
  if (asked) return [atIt(asked), "roam"];
  const part = live.text ? readAnswer(live.text).at(-1) : undefined;
  if (part?.kind === "folder") return [tr("Making the folder"), "wave"];
  if (part?.kind === "plan" && part.open) return [tr("Making a plan"), "scan"];
  if (part?.kind === "look") return [live.views?.at(-1)?.is === "done" ? tr("Looking at the picture") : tr("Taking a picture"), "ripple"];
  if (part && isFile(part) && part.kind !== "delete" && part.open) return part.kind === "file" ? [tr("Writing {0}", part.path), "wave"] : [tr("Changing {0}", part.path), "scan"];
  if (live.text) return [tr("Writing"), "wave"];
  if (live.again) return [tr("Turning thoughts into the answer"), "spiral"];
  // Not every service passes the thoughts on. That it thinks is said all the same. Who watches for long sees a frog among the lights.
  if (live.thought || (think && s >= 3)) return [tr("Thinking"), s % 24 >= 18 ? "frog" : s % 24 >= 9 ? "swing" : "embers"];
  return s < 8 ? [first, "ripple"] : s < 25 ? [tr("Still on it"), "orbit"] : [tr("This one takes a while"), s % 16 >= 8 ? "roam" : "frog"];
}

/** What it is at right now, next to its lights, with the numbers so far. */
export default function Busy({ first, thinks, ...live }: Live & { /** What it does before anything arrives. */ first: string; /** The model can. */ thinks?: boolean }) {
  const [s, setS] = useState(() => Math.max(0, Math.floor((Date.now() - live.since) / 1000)));
  useEffect(() => {
    const t = setInterval(() => setS(Math.floor((Date.now() - live.since) / 1000)), 500);
    return () => clearInterval(t);
  }, [live.since]);
  const [text, pattern] = doing(live, s, first, thinks && live.think);
  const { numbers } = prefs.use();
  // Of a file it writes whole, how far it has come.
  const part = live.text ? readAnswer(live.text).at(-1) : undefined;
  const rows = part?.kind === "file" && part.open ? part.text.split("\n").length : 0;
  const wrote = tokensIn(live.text.length + live.thought.length);
  return <Thinking text={text} pattern={pattern} onFrog={openHop} thought={live.text ? "" : live.thought} facts={[`${s} s`, ...(rows ? [many(rows, "line")] : []), ...(numbers ? sayTally({ wrote, credits: creditsFor(live.cost, live.read ?? 0, wrote) }).map(say) : [])]} />;
}
