/**
 * Windows that come from the button that opened them, and leave towards it when they close.
 * Works on a native <dialog>; `box` is the part you see, when that is not the dialog itself.
 */
import { bendable, calm } from "./kropla";

type Pop = { box: HTMLElement; from: HTMLElement | null; closing: boolean; runs: Animation[] };
const pops = new WeakMap<HTMLDialogElement, Pop>();

// What was pressed last. Opened from the keyboard, there is nothing to pour out of, and no time to wait for it.
let pressed: HTMLElement | null = null;
let keyed = false;
if (typeof document !== "undefined") {
  document.addEventListener(
    "pointerdown",
    (e) => {
      keyed = false;
      pressed = e.target instanceof Element ? e.target.closest<HTMLElement>("button, a, [role='button'], label") : null;
    },
    { capture: true, passive: true },
  );
  document.addEventListener(
    "keydown",
    () => {
      keyed = true;
      pressed = null;
    },
    { capture: true, passive: true },
  );
}

const curve = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "ease-out";

/** How far a window goes towards its button, and how small it gets on the way: a nod to where it came from, no more. */
const REACH = 0.16;
const SMALL = 0.9;

/** The window a little smaller, a little towards the button that opened it. */
function squeezed({ box, from }: Pop): string {
  const r = from?.isConnected ? from.getBoundingClientRect() : null;
  const b = box.getBoundingClientRect();
  if (!r?.width || !b.width) return `translate(0px, 18px) scale(${SMALL}, ${SMALL})`;
  const near = (d: number) => Math.max(-90, Math.min(90, d * REACH));
  return `translate(${near(r.left + r.width / 2 - b.left - b.width / 2)}px, ${near(r.top + r.height / 2 - b.top - b.height / 2)}px) scale(${SMALL}, ${SMALL})`;
}

/** Where it is right now, so a change of mind starts from there. */
const now = (el: HTMLElement) => {
  const { transform, opacity } = getComputedStyle(el);
  return { transform: transform === "none" ? "translate(0px, 0px) scale(1, 1)" : transform, opacity };
};

export function showPop(d: HTMLDialogElement, box: HTMLElement = d) {
  const was = pops.get(d);
  if (d.open && !was?.closing) return;
  const pop: Pop = was?.closing ? { ...was, closing: false, runs: [] } : { box, from: pressed, closing: false, runs: [] };
  const start = was?.closing ? now(box) : null;
  was?.runs.forEach((a) => a.cancel());
  pops.set(d, pop);
  delete d.dataset.closing;
  if (!d.open) d.showModal();
  if (!was)
    // Escape closes it the same way; a window with its own answer to Escape has already said so.
    d.addEventListener("cancel", (e) => {
      if (e.defaultPrevented || e.target !== d) return;
      e.preventDefault();
      hidePop(d);
    });
  if (calm() || keyed) {
    pop.runs = [box.animate({ opacity: [start?.opacity ?? "0", "1"] }, { duration: 120 })];
    return;
  }
  const from = start?.transform ?? squeezed(pop);
  pop.runs = [
    box.animate({ transform: [from, "translate(0px, 0px) scale(1, 1)"] }, { duration: 540, easing: curve("--pour") }),
    box.animate({ opacity: [start?.opacity ?? "0", "1"] }, { duration: 180, easing: "ease-out" }),
  ];
  // What's written comes into focus once the glass has its shape. Safari can't blur that much for every frame: there it fades.
  if (!start)
    for (const part of box.children)
      pop.runs.push(part.animate({ opacity: [0, 1], ...(bendable() && { filter: ["blur(10px)", "blur(0px)"] }) }, { duration: 260, delay: 90, easing: "ease-out", fill: "backwards" }));
}

export function hidePop(d: HTMLDialogElement) {
  const pop = pops.get(d);
  if (!d.open || pop?.closing) return;
  if (!pop) return d.close();
  const { box } = pop;
  const start = now(box);
  pop.runs.forEach((a) => a.cancel());
  pop.closing = true;
  d.dataset.closing = "";
  const quick = calm() || keyed;
  const end = quick ? start.transform : squeezed(pop);
  pop.runs = [
    box.animate({ transform: [start.transform, end] }, { duration: quick ? 100 : 380, easing: curve("--glide"), fill: "forwards" }),
    box.animate({ opacity: [start.opacity, "0"] }, { duration: quick ? 100 : 260, easing: "ease-out", fill: "both" }),
  ];
  if (!quick) for (const part of box.children) pop.runs.push(part.animate({ opacity: 0, ...(bendable() && { filter: "blur(6px)" }) }, { duration: 200, fill: "forwards" }));
  const done = () => {
    if (!pop.closing || pops.get(d) !== pop) return; // opened again meanwhile
    pop.closing = false;
    d.close();
    delete d.dataset.closing;
    pop.runs.forEach((a) => a.cancel());
    pop.runs = [];
  };
  // A timer, not the animation's promise: in a tab nobody looks at, animations may never end.
  setTimeout(done, quick ? 100 : 260);
}
