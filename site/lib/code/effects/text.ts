import { page } from "./page";

/** A dark page with one line of large text in the middle. */
const BIG = `
* { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  background: #000;
  color: #fff;
  font: 700 clamp(30px, 9vw, 104px)/1.02 system-ui, sans-serif;
  letter-spacing: -0.045em;
  text-align: center;
  overflow: hidden;
}
h1 { margin: 0; font: inherit; }
`;

export const SPLIT = page(
  "Letters rising",
  `${BIG}
/* Each word is a slot, and the letters come up out of it */
.word { display: inline-block; overflow: hidden; padding: 0.12em 0.05em 0.16em; margin: -0.12em -0.05em -0.16em; white-space: pre; vertical-align: bottom; }
.word i {
  display: inline-block;
  font-style: normal;
  animation: rise 0.9s cubic-bezier(0.2, 0.9, 0.2, 1) both;
  animation-delay: calc(var(--i) * 32ms);
}
@keyframes rise { from { transform: translateY(115%) rotate(9deg); } }
@media (prefers-reduced-motion: reduce) { .word i { animation: none; } }
`,
  `<h1>Every letter arrives on its own</h1>`,
  `
const h = document.querySelector("h1");
const words = h.textContent.split(" ");
h.setAttribute("aria-label", h.textContent); // read as one line, not letter by letter
function play() {
  let i = 0;
  h.replaceChildren(...words.flatMap((w) => {
    const word = Object.assign(document.createElement("span"), { className: "word", ariaHidden: "true" });
    for (const c of w) {
      const letter = Object.assign(document.createElement("i"), { textContent: c });
      letter.style.setProperty("--i", i++);
      word.append(letter);
    }
    return [word, " "];
  }));
}
play();
addEventListener("click", play); // press to see it again
`,
);

export const BLUR = page(
  "Into focus",
  `${BIG}
h1 span {
  display: inline-block;
  animation: focus 1.1s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  animation-delay: calc(var(--i) * 110ms);
}
@keyframes focus {
  from { opacity: 0; filter: blur(16px); transform: translateY(-0.4em); }
  60% { filter: blur(3px); }
}
@media (prefers-reduced-motion: reduce) { h1 span { animation: none; } }
`,
  `<h1>Words come into focus one by one</h1>`,
  `
const h = document.querySelector("h1");
const words = h.textContent.split(" ");
function play() {
  h.replaceChildren(...words.flatMap((w, i) => {
    const s = Object.assign(document.createElement("span"), { textContent: w });
    s.style.setProperty("--i", i);
    return [s, " "];
  }));
}
play();
addEventListener("click", play);
`,
);

export const DECODE = page(
  "Decoded",
  `${BIG}
body { font-family: ui-monospace, Menlo, monospace; font-size: clamp(22px, 6.4vw, 68px); letter-spacing: -0.03em; }
h1 { cursor: default; }
.off { opacity: 0.45; }
`,
  `<h1>THE SECRET IS OUT</h1>`,
  `
const h = document.querySelector("h1");
const text = h.textContent;
const SIGNS = "!<>-_\\\\/[]{}=+*^?#%&$01";
h.setAttribute("aria-label", text);
let run = 0;
function play() {
  const mine = ++run, start = performance.now();
  // Each letter settles at a time of its own, roughly from left to right
  const ends = [...text].map((_, i) => 250 + i * 55 + Math.random() * 380);
  let shown = 0;
  (function step(now) {
    if (mine !== run) return;
    const t = now - start;
    if (now - shown > 45 || t > 2600) { // new signs twenty times a second, not sixty
      shown = now;
      h.replaceChildren(...[...text].map((c, i) => {
        const done = c === " " || t > ends[i];
        return Object.assign(document.createElement("span"), { ariaHidden: "true", className: done ? "" : "off", textContent: done ? c : SIGNS[Math.floor(Math.random() * SIGNS.length)] });
      }));
    }
    if (t < 2600) requestAnimationFrame(step);
  })(start);
}
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  play();
  h.addEventListener("pointerenter", play);
}
`,
);

export const SHINE = page(
  "Shine",
  `${BIG}
h1 {
  /* A strip of light runs over dark letters */
  background: linear-gradient(105deg, #5a5a5a 40%, #fff 50%, #5a5a5a 60%) 100% 0 / 260% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  padding: 0.1em 0.06em;
  animation: shine 3.4s cubic-bezier(0.5, 0, 0.3, 1) infinite;
}
@keyframes shine { 0%, 12% { background-position: 100% 0; } 88%, 100% { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) { h1 { animation: none; background-position: 50% 0; } }
`,
  `<h1>Light runs over it</h1>`,
);

export const GLITCH = page(
  "Bad signal",
  `${BIG}
h1 { position: relative; font-weight: 800; }
/* Two copies on top. Each shows only a strip, and the strip jumps. */
h1::before, h1::after {
  content: attr(data-text);
  position: absolute;
  inset: 0;
  background: #000;
  animation: tear 3.2s steps(1) infinite;
}
h1::before { --x: -0.09em; }
h1::after { --x: 0.11em; animation-duration: 2.3s; animation-direction: reverse; color: #b5b5b5; }
@keyframes tear {
  0%, 62%, 100% { clip-path: inset(50% 0 50% 0); translate: 0; }
  64% { clip-path: inset(8% 0 78% 0); translate: var(--x); }
  67% { clip-path: inset(61% 0 22% 0); translate: calc(var(--x) * -1.4); }
  70% { clip-path: inset(34% 0 52% 0); translate: calc(var(--x) * 0.7); }
  73% { clip-path: inset(80% 0 4% 0); translate: calc(var(--x) * -0.8); }
  76% { clip-path: inset(20% 0 66% 0); translate: var(--x); }
  79% { clip-path: inset(50% 0 50% 0); translate: 0; }
  90% { clip-path: inset(44% 0 41% 0); translate: calc(var(--x) * 1.6); }
  92% { clip-path: inset(50% 0 50% 0); translate: 0; }
}
@media (prefers-reduced-motion: reduce) { h1::before, h1::after { display: none; } }
`,
  `<h1 data-text="NO SIGNAL">NO SIGNAL</h1>`,
);

export const ROUND = page(
  "Round text",
  `${BIG}
.ring { position: relative; width: min(74vmin, 320px); aspect-ratio: 1; border-radius: 50%; }
.ring span {
  position: absolute;
  inset: 0;
  font-size: min(8.4vmin, 36px);
  letter-spacing: 0;
  transform: rotate(var(--a));
}
`,
  `<div class="ring" role="img"></div>`,
  `
const TEXT = "round and round and round it goes · ";
const ring = document.querySelector(".ring");
ring.ariaLabel = TEXT;
[...TEXT].forEach((c, i) => {
  const s = Object.assign(document.createElement("span"), { textContent: c });
  s.style.setProperty("--a", (i / TEXT.length) * 360 + "deg");
  ring.append(s);
});
// It picks up speed under the pointer and loses it slowly
let speed = 0.25, goal = 0.25, angle = 0;
ring.onpointerenter = () => { goal = 2.6; };
ring.onpointerleave = () => { goal = 0.25; };
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) requestAnimationFrame(function turn() {
  speed += (goal - speed) * 0.035;
  angle += speed;
  ring.style.transform = "rotate(" + angle + "deg) scale(" + (1 + speed * 0.025) + ")";
  requestAnimationFrame(turn);
});
`,
);

export const FALL = page(
  "Words that fall",
  `${BIG}
body { display: block; padding: 0; height: 100vh; touch-action: none; user-select: none; }
b {
  position: absolute;
  left: 0;
  top: 0;
  padding: 0.1em 0.34em 0.16em;
  border: 1.5px solid #fff;
  border-radius: 99px;
  font: 650 clamp(20px, 5vw, 34px)/1.2 system-ui, sans-serif;
  letter-spacing: -0.03em;
  white-space: nowrap;
  cursor: grab;
}
b:nth-child(3n + 1) { background: #fff; color: #000; }
`,
  `<b>Throw</b><b>these</b><b>words</b><b>around</b><b>and</b><b>watch</b><b>them</b><b>pile</b><b>up</b><b>again</b>`,
  `
const boxes = [...document.querySelectorAll("b")].map((el, i) => ({
  el, w: el.offsetWidth, h: el.offsetHeight,
  x: Math.random() * Math.max(1, innerWidth - el.offsetWidth), y: -60 - i * 70, vx: (Math.random() - 0.5) * 240, vy: 0,
}));
let held = null;

for (const b of boxes) {
  b.el.onpointerdown = (e) => {
    b.el.setPointerCapture(e.pointerId);
    held = { b, dx: e.clientX - b.x, dy: e.clientY - b.y, x: b.x, y: b.y };
  };
  b.el.onpointermove = (e) => { if (held?.b === b) { held.x = e.clientX - held.dx; held.y = e.clientY - held.dy; } };
  b.el.onpointerup = b.el.onpointercancel = () => { held = null; };
}

function step(dt) {
  for (const b of boxes) {
    if (held?.b === b) {
      // The one in the hand goes where the hand goes, and keeps that speed when let go
      b.vx = (held.x - b.x) / dt * 0.35;
      b.vy = (held.y - b.y) / dt * 0.35;
    } else b.vy += 2400 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }
  // Boxes push each other apart along the shorter way, a few times over
  for (let n = 0; n < 6; n++) {
    boxes.forEach((a, i) => {
      for (const b of boxes.slice(i + 1)) {
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox <= 0 || oy <= 0) continue;
        const [p, v, s, o] = ox < oy ? ["x", "vx", "w", ox] : ["y", "vy", "h", oy];
        const way = a[p] + a[s] / 2 < b[p] + b[s] / 2 ? -1 : 1;
        const fast = (a[v] - b[v]) * way < 0 ? (a[v] - b[v]) * 0.62 : 0;
        a[p] += (way * o) / 2; b[p] -= (way * o) / 2;
        a[v] -= fast; b[v] += fast;
        if (p === "y") { a.vx *= 0.985; b.vx *= 0.985; }
      }
    });
    for (const b of boxes) {
      if (b.x < 0 || b.x > innerWidth - b.w) { b.vx *= -0.5; b.x = Math.min(Math.max(0, b.x), innerWidth - b.w); }
      if (b.y > innerHeight - b.h) { b.y = innerHeight - b.h; b.vy *= b.vy > 90 ? -0.34 : 0; b.vx *= 0.96; }
    }
  }
}
let last = performance.now();
(function frame(now) {
  const dt = Math.min(0.03, Math.max(0.004, (now - last) / 1000));
  last = now;
  step(dt);
  for (const b of boxes) b.el.style.transform = "translate(" + b.x + "px, " + b.y + "px)";
  requestAnimationFrame(frame);
})(last);
`,
);

export const SWELL = page(
  "Letters that swell",
  `${BIG}
h1 { display: flex; align-items: flex-end; height: 1.9em; cursor: default; touch-action: none; }
h1 span { display: block; transform-origin: 50% 88%; will-change: transform; }
`,
  `<h1 aria-label="Come closer"></h1>`,
  `
const h = document.querySelector("h1");
const letters = [...h.ariaLabel].map((c) => {
  const el = Object.assign(document.createElement("span"), { textContent: c === " " ? "\\u00a0" : c, ariaHidden: "true" });
  h.append(el);
  return { el, now: 0, v: 0, to: 0 };
});
// Many letters: smaller ones, so that all of them fit
const wide = h.scrollWidth, room = innerWidth - 40;
if (wide > room) h.style.fontSize = (parseFloat(getComputedStyle(h).fontSize) * room) / wide + "px";
let x = null;
addEventListener("pointermove", (e) => { x = e.clientX; });
document.documentElement.addEventListener("pointerleave", () => { x = null; });
(function frame() {
  const reach = innerWidth * 0.2;
  for (const l of letters) {
    const mid = l.el.offsetLeft + l.el.offsetWidth / 2; // where it stands, whatever it looks like now
    l.to = x === null ? 0 : Math.max(0, 1 - Math.abs(x - mid) / reach) ** 1.5;
    l.v = (l.v + (l.to - l.now) * 0.12) * 0.76;
    l.now += l.v;
    l.el.style.transform = "scale(" + (1 + l.now * 0.22) + ", " + (1 + l.now * 0.95) + ")";
    l.el.style.opacity = 0.5 + 0.5 * Math.min(1, l.now * 1.6);
  }
  requestAnimationFrame(frame);
})();
`,
);

export const CURVE = page(
  "Text on a curve",
  `
body { margin: 0; height: 100vh; display: grid; place-items: center; background: #000; overflow: hidden; touch-action: none; cursor: grab; user-select: none; }
body:active { cursor: grabbing; }
svg { width: 100vw; min-width: 760px; height: 100vh; max-height: 60vw; min-height: 0; overflow: visible; }
text { fill: #fff; font: 750 92px system-ui, sans-serif; letter-spacing: -0.04em; }
`,
  `
<svg viewBox="0 -100 1200 620" aria-label="Drag it either way">
  <path id="way" d="M-900 210 C-500 -60 -200 480 200 210 S 900 -60 1200 210 S 1900 480 2300 210" fill="none" />
  <text aria-hidden="true"><textPath href="#way"></textPath></text>
</svg>
`,
  `
const WORDS = "drag it either way ✦ ";
const path = document.querySelector("textPath");
const text = document.querySelector("text");
path.textContent = WORDS;
const one = text.getComputedTextLength() || 800; // how long one round is
path.textContent = WORDS.repeat(Math.ceil(3400 / one) + 1);

let at = 0, speed = -1.5, drift = -1.5, grab = null;
addEventListener("pointerdown", (e) => { grab = e.clientX; });
addEventListener("pointermove", (e) => {
  if (grab === null) return;
  speed = (e.clientX - grab) * 1.2;
  grab = e.clientX;
  if (Math.abs(speed) > 1) drift = Math.sign(speed) * 1.5; // it goes on the way it was thrown
});
for (const e of ["pointerup", "pointercancel"]) addEventListener(e, () => { grab = null; });
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
(function frame() {
  at += speed;
  speed += ((grab !== null || still ? 0 : drift) - speed) * (grab === null ? 0.05 : 0.3);
  path.setAttribute("startOffset", ((at % one) - one) % one);
  requestAnimationFrame(frame);
})();
`,
);

export const READ = page(
  "Lit by scrolling",
  `
body { margin: 0; background: #000; color: #fff; font: 650 clamp(24px, 5.4vw, 60px)/1.14 system-ui, sans-serif; letter-spacing: -0.035em; }
section { height: 320vh; }
p { position: sticky; top: 0; box-sizing: border-box; min-height: 100vh; max-width: 18em; margin: 0 auto; padding: 24px; display: flex; flex-wrap: wrap; align-content: center; gap: 0 0.25em; }
span { opacity: calc(0.16 + 0.84 * var(--lit, 0)); }
`,
  `<section><p>Scroll down and the words light up, one after another, as fast as you read them and no faster.</p></section>`,
  `
const p = document.querySelector("p");
const words = p.textContent.split(" ").map((w) => Object.assign(document.createElement("span"), { textContent: w }));
p.replaceChildren(...words);
function light() {
  const far = scrollY / (document.documentElement.scrollHeight - innerHeight); // 0 at the top, 1 at the end
  words.forEach((w, i) => w.style.setProperty("--lit", Math.min(1, Math.max(0, far * 1.15 * words.length - i))));
}
if (matchMedia("(prefers-reduced-motion: reduce)").matches) words.forEach((w) => w.style.setProperty("--lit", 1));
else {
  addEventListener("scroll", light, { passive: true });
  light();
}
`,
);

export const RUSH = page(
  "Rows that rush",
  `
body { margin: 0; height: 100vh; display: grid; align-content: center; gap: 0.06em; background: #000; color: #fff; overflow: hidden; font: 800 clamp(34px, min(13vw, 27vh), 120px)/1 system-ui, sans-serif; letter-spacing: -0.05em; }
div { white-space: pre; width: max-content; will-change: transform; }
div:nth-child(2) { color: transparent; -webkit-text-stroke: 1.5px #fff; }
`,
  `<div>keep moving — </div>\n<div>turn the wheel — </div>\n<div>keep moving — </div>`,
  `
const rows = [...document.querySelectorAll("div")].map((el, i) => {
  const text = el.textContent, one = el.offsetWidth;
  el.textContent = text.repeat(Math.ceil((innerWidth * 1.4) / one) + 2);
  return { el, one: el.offsetWidth / (Math.ceil((innerWidth * 1.4) / one) + 2), at: 0, way: i % 2 ? 1 : -1 };
});
// The wheel or a finger pushes them; they lean into it
let push = 0, y = null;
addEventListener("wheel", (e) => { push += e.deltaY * 0.05; }, { passive: true });
addEventListener("touchstart", (e) => { y = e.touches[0].clientY; }, { passive: true });
addEventListener("touchmove", (e) => { push += (y - e.touches[0].clientY) * 0.25; y = e.touches[0].clientY; }, { passive: true });
const base = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1.1;
(function frame() {
  push = Math.max(-46, Math.min(46, push * 0.94));
  for (const r of rows) {
    r.at = (r.at + r.way * (base + push)) % r.one;
    r.el.style.transform = "translateX(" + (((r.at % r.one) + r.one) % r.one - r.one) + "px) skewX(" + push * -r.way * -0.45 + "deg)";
  }
  requestAnimationFrame(frame);
})();
`,
);

export const WHEEL = page(
  "Word wheel",
  `${BIG}
h1 { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 0.24em; }
.wheel { position: relative; display: inline-grid; justify-content: center; overflow: hidden; border-radius: 0.16em; padding: 0.02em 0.16em 0.08em; background: #fff; color: #000; transition: width 0.5s cubic-bezier(0.3, 1.3, 0.5, 1); white-space: nowrap; }
.wheel span { grid-area: 1 / 1; justify-self: center; transition: transform 0.55s cubic-bezier(0.3, 1.25, 0.5, 1), opacity 0.3s; transform: translateY(-105%); opacity: 0; }
.wheel .on { transform: none; opacity: 1; }
.wheel .next { transform: translateY(105%); transition: none; }
@media (prefers-reduced-motion: reduce) { .wheel, .wheel span { transition: none; } }
`,
  `<h1>We make <span class="wheel"><span>sites</span><span>shaders</span><span>tools</span><span>odd things</span></span></h1>`,
  `
const wheel = document.querySelector(".wheel");
const words = [...wheel.children];
const pad = parseFloat(getComputedStyle(wheel).paddingLeft) * 2;
const widths = words.map((w) => w.getBoundingClientRect().width + pad);
wheel.style.boxSizing = "border-box";
let i = 0;
function show(next) {
  words[i].classList.remove("on"); // goes out at the top
  words[next].classList.add("next"); // waits below
  words[next].offsetWidth; // the browser takes note of that place first
  words[next].classList.remove("next");
  words[next].classList.add("on");
  wheel.style.width = widths[next] + "px";
  i = next;
}
show(0);
setInterval(() => show((i + 1) % words.length), 1900);
`,
);
