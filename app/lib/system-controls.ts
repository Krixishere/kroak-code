import { native, type SystemControl } from "./native";

/*
 * On macOS 26 the switches, the sliders, the rows of choices and the plain lists are the system's own ones
 * (src-tauri/src/controls.rs). The page goes on drawing its own and stays the one that knows: what the system's lies on
 * is read from the page, and what the person does with it is done to the page's. Whatever moves, scrolls or lies under
 * something else is the page's for that time, because a view of the system always lies on top.
 */
const WHICH = ".ak-sw, .ak-slider, .kp-seg:not(:is(.cd-bar, .cd-top) > *)";
/** So many pictures in a row at the same place, and it stands. */
const STILL = 3;

type Known = { id: number; at: string; still: number; within: HTMLElement[] };
const known = new WeakMap<HTMLElement, Known>();
const byId = new Map<number, HTMLElement>();
let count = 0;
let on = false;
/** The system's that is being moved right now. Nothing may take it away from under the finger. */
let held = 0;

const hostOf = (el: HTMLElement) => el.closest<HTMLElement>('[role="switch"]') ?? el;
function know(el: HTMLElement): Known {
  let k = known.get(el);
  if (!k) {
    const within: HTMLElement[] = [];
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX !== "visible" || s.overflowY !== "visible") within.push(p);
    }
    known.set(el, (k = { id: ++count, at: "", still: 0, within }));
    byId.set(k.id, el);
  }
  return k;
}

const words = (b: Element) => [...b.childNodes].map((n) => n.textContent?.trim()).filter(Boolean).join("  ");

/** What the system needs to know to put its own there, or null where the page's has to stay. */
function read(el: HTMLElement): SystemControl | null {
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const k = know(el);
  let [l, t, right, bottom] = [0, 0, innerWidth, innerHeight];
  for (const p of k.within) {
    const c = p.getBoundingClientRect();
    [l, t, right, bottom] = [Math.max(l, c.left), Math.max(t, c.top), Math.min(right, c.right), Math.min(bottom, c.bottom)];
  }
  // A held one of glass is larger than itself: it gets room around it, as far as the page shows anything there.
  const room = 14;
  const seen = { x: Math.max(l, r.left - room), y: Math.max(t, r.top - room), r: Math.min(right, r.right + room), b: Math.min(bottom, r.bottom + room) };
  if (seen.r - seen.x < 8 || seen.b - seen.y < 8 || r.bottom <= t || r.top >= bottom) return null;
  const host = hostOf(el);
  const y = Math.min(bottom - 1, Math.max(t, (r.top + r.bottom) / 2));
  for (const x of [r.left + 5, (r.left + r.right) / 2, r.right - 5]) {
    const top = document.elementFromPoint(Math.min(right - 1, Math.max(l, x)), y);
    if (!top || !host.contains(top)) return null;
  }
  const window_ = el.closest("dialog");
  if (window_ && (!window_.open || window_.getAnimations().some((a) => a.playState === "running"))) return null;
  const base = { id: k.id, x: r.left, y: r.top, w: r.width, h: r.height, min: 0, max: 1, parts: [], seen: [seen.x, seen.y, seen.r - seen.x, seen.b - seen.y] as SystemControl["seen"] };
  if (el.matches(".ak-sw")) return host.matches(":disabled, [aria-disabled=true]") ? null : { ...base, kind: "switch", value: host.ariaChecked === "true" ? 1 : 0 };
  const input = el.querySelector("input");
  if (input) return input.disabled ? null : { ...base, kind: "slider", value: Number(input.value), min: Number(input.min), max: Number(input.max) };
  // Words in one line only: pictures, and rows that had to break, are the page's.
  const all = [...el.querySelectorAll<HTMLButtonElement>(":scope > button")];
  const line = all[0]?.offsetTop;
  if (!all.length || el.scrollWidth > el.clientWidth + 1 || all.some((b) => b.disabled || b.dataset.alarm || b.offsetTop !== line || b.querySelector("svg, img") || !words(b))) return null;
  return { ...base, kind: "row", value: all.findIndex((b) => b.dataset.on === "true"), parts: all.map((b) => [words(b), Math.round(b.getBoundingClientRect().width)]) };
}

let shown = new Set<HTMLElement>();
let sent = "";
let next: { list: SystemControl[]; els: Set<HTMLElement> } | null = null;
let sending = false;
async function send() {
  if (sending) return;
  sending = true;
  while (next) {
    const { list, els } = next;
    next = null;
    const sizes = await native.controls(list).catch(() => null);
    if (!sizes) break;
    // Only once the system's is there does the page's step aside.
    if (!next) for (const el of els) el.dataset.system = "";
  }
  sending = false;
}

let frame = 0;
let quiet = 0;
function look() {
  frame = 0;
  if (held) return;
  const list: SystemControl[] = [];
  const els = new Set<HTMLElement>();
  let moving = false;
  for (const el of document.querySelectorAll<HTMLElement>(WHICH)) {
    const c = read(el);
    const k = know(el);
    const at = c ? [c.x, c.y, c.w, c.h].map((n) => Math.round(n * 2)).join() : "";
    k.still = at === k.at ? k.still + 1 : 0;
    k.at = at;
    if (k.still < STILL) moving = true;
    else if (c) {
      list.push(c);
      els.add(el);
    }
  }
  for (const el of shown) if (!els.has(el)) delete el.dataset.system;
  for (const [id, el] of byId) if (!el.isConnected) byId.delete(id);
  shown = els;
  const now = JSON.stringify(list);
  if (now !== sent) {
    sent = now;
    next = { list, els };
    void send();
  }
  quiet = moving ? 0 : quiet + 1;
  if (quiet < STILL * 2) frame = requestAnimationFrame(look);
}
const wake = () => {
  quiet = 0;
  if (on && !frame) frame = requestAnimationFrame(look);
};

function heard({ id, value, done }: { id: number; value: number; done: boolean }) {
  const el = byId.get(id);
  held = done ? 0 : id;
  if (done) {
    // However it was let go of, the system's ends where the page says.
    sent = "";
    wake();
  }
  if (!el?.isConnected) return;
  const input = el.querySelector("input");
  if (input) {
    const [min, max, step] = [input.min, input.max, input.step || "1"].map(Number);
    const to = String(Math.min(max, Math.max(min, min + Math.round((value - min) / step) * step)));
    if (to === input.value) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, to);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  } else if (el.matches(".ak-sw")) {
    const host = hostOf(el);
    if ((host.ariaChecked === "true") !== (value === 1)) host.click();
  } else {
    const b = el.querySelectorAll<HTMLButtonElement>(":scope > button")[value];
    if (b && b.dataset.on !== "true") b.click();
  }
}

/** A plain list opens as a menu of the system. One with pictures, groups and tabs stays the page's. */
let asking = false;
function openMenu(button: HTMLElement): boolean {
  const list = document.getElementById(button.getAttribute("aria-controls") ?? "");
  const options = [...(list?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
  const face = button.querySelector(":scope > span");
  if (!options.length || !face || list!.querySelector('[role="group"]') || new Set(options.map((o) => o.querySelector(":scope > svg:first-child, :scope > img")?.outerHTML)).size > 1) return false;
  if (asking) return true;
  asking = true;
  const r = button.getBoundingClientRect();
  const choices = options.map((o) => {
    const note = o.querySelector("small")?.textContent ?? undefined;
    return { label: [...o.querySelector(":scope > span")!.childNodes].filter((n) => n.nodeName !== "SMALL").map((n) => n.textContent).join(""), note };
  });
  void native
    .choose(choices, options.findIndex((o) => o.ariaSelected === "true"), { x: face.getBoundingClientRect().left, y: r.top, w: r.width, h: r.height })
    .then((i) => i !== null && options[i]?.click())
    .catch(() => {})
    .finally(() => (asking = false));
  return true;
}
function press(e: MouseEvent | KeyboardEvent) {
  if (!on || (e instanceof KeyboardEvent && !["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key))) return;
  const button = (e.target as Element | null)?.closest?.<HTMLElement>("button.kp-select");
  if (!button || button.ariaExpanded === "true" || !openMenu(button)) return;
  e.preventDefault();
  e.stopImmediatePropagation();
}

/** Asks the system once; without glass controls of its own (Windows, macOS 15) the page's stay. */
export async function systemControls() {
  const sizes = await native.controls([]).catch(() => null);
  if (!sizes) return;
  on = true;
  const root = document.documentElement;
  // The page's own are drawn as large as the system's, so that one can take the place of the other unseen.
  root.style.setProperty("--sys-sw-w", `${sizes.switch[0]}px`);
  root.style.setProperty("--sys-sw-h", `${sizes.switch[1]}px`);
  root.dataset.controls = "";
  await native.onControl(heard);
  for (const name of ["scroll", "transitionrun", "transitionend", "transitioncancel", "animationstart", "animationend", "toggle", "load"]) addEventListener(name, wake, { capture: true, passive: true });
  addEventListener("resize", wake);
  // A press on the page while one was held: it was let go of without a word.
  addEventListener("pointermove", (e) => held && !e.buttons && heard({ id: 0, value: 0, done: true }), { passive: true });
  addEventListener("click", press, true);
  addEventListener("keydown", press, true);
  new MutationObserver(wake).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "open", "hidden", "disabled", "aria-checked", "data-on", "data-open", "data-folded", "value"] });
  wake();
}
