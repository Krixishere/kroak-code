import * as back from "./backgrounds";
import { EFFECT_LIST, type EffectInfo } from "./list";
import * as first from "./pages";
import * as parts from "./parts";
import * as pointer from "./pointer";
import * as text from "./text";

/** Effects to look at, copy and build on. Each is one page without anything from outside. */
export type Effect = EffectInfo & { page: string };

const PAGES: Record<string, string> = {
  silk: back.SILK,
  dither: first.DITHER,
  aurora: back.AURORA,
  galaxy: back.GALAXY,
  beams: back.BEAMS,
  chrome: back.CHROME,
  blobs: back.BLOBS,
  rays: back.RAYS,
  threads: back.THREADS,
  orb: back.ORB,
  speed: back.SPEED,
  bolt: back.BOLT,
  contours: back.CONTOURS,
  net: back.NET,
  squares: back.SQUARES,
  dots: first.DOTS,
  grain: first.GRAIN,
  ribs: first.RIBS,
  letters: first.LETTERS,
  split: text.SPLIT,
  blur: text.BLUR,
  fall: text.FALL,
  decode: text.DECODE,
  glitch: text.GLITCH,
  shine: text.SHINE,
  curve: text.CURVE,
  swell: text.SWELL,
  rush: text.RUSH,
  round: text.ROUND,
  read: text.READ,
  wheel: text.WHEEL,
  blob: pointer.BLOB,
  sparks: pointer.SPARKS,
  pixels: pointer.PIXELS,
  ribbon: pointer.RIBBON,
  aim: pointer.AIM,
  magnet: first.MAGNET,
  spot: first.SPOT,
  glass: first.GLASS,
  tilt: parts.TILT,
  goo: first.GOO,
  roundabout: parts.ROUNDABOUT,
  stack: parts.STACK,
  tile: parts.TILE,
  dock: parts.DOCK,
  electric: parts.ELECTRIC,
  flow: parts.FLOW,
  stretch: parts.STRETCH,
  folder: parts.FOLDER,
  digits: parts.DIGITS,
  steps: parts.STEPS,
};

export const EFFECTS: Effect[] = EFFECT_LIST.map((e) => ({ ...e, page: PAGES[e.id] }));

/** The page of an effect for a frame inside another page: with other words in it, standing still where less motion is
 *  asked for, and never in the way of a finger that scrolls the page around it. */
export function framed(id: string, words: string, still: boolean) {
  const e = EFFECTS.find((x) => x.id === id);
  if (!e) return null;
  let page = e.page;
  // The words end up in markup, in attributes and in scripts: no sign goes in that means anything in one of them.
  const safe = words.replace(/(^|[\s(])["“]/g, "$1“").replace(/"/g, "”").replace(/['`]/g, "’").replace(/[<>&\\$\u0000-\u001f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim();
  if (e.say && safe) for (const was of id === "rush" ? [e.say, "turn the wheel"] : [e.say]) page = page.replaceAll(was, () => safe);
  page = page.replace(/(\nbody \{[^}]*?touch-action: )none/g, "$1pan-y");
  if (still) page = page.replaceAll('matchMedia("(prefers-reduced-motion: reduce)").matches', "true").replaceAll("@media (prefers-reduced-motion: reduce)", "@media all");
  return page;
}
