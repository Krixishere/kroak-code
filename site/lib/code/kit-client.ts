import { tokensIn } from "../tally";
import type { Kit } from "./shared";
import { makeState, prefs, setPrefs } from "./store";

// The skills and MCP servers as the page knows them. The site keeps them; which are switched on, this browser does.

export const kit = makeState<Kit>({ skills: [], servers: [] });

const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
export const flipSkill = (id: string) => setPrefs({ skills: flip(prefs.get().skills, id) });
export const flipServer = (id: string) => setPrefs({ servers: flip(prefs.get().servers, id) });

/** What goes along with the next question: what is on and still there, and the skills called for by name. */
export function along(extra: string[] = []) {
  const { skills, servers } = kit.get();
  const p = prefs.get();
  return {
    skills: skills.filter((s) => p.skills.includes(s.id) || extra.includes(s.id)).map((s) => s.id),
    servers: servers.filter((s) => p.servers.includes(s.id)).map((s) => s.id),
  };
}

/** How many tokens all that adds to a question. */
export function weigh(now: Kit, on: { skills: string[]; servers: string[] }): number {
  return now.skills.reduce((n, s) => (on.skills.includes(s.id) ? n + tokensIn(s.text.length) : n), 0) + now.servers.reduce((n, s) => (on.servers.includes(s.id) ? n + s.size : n), 0);
}
