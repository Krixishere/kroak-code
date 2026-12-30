import { page } from "./page";

const ROOM = `
* { box-sizing: border-box; }
body {
  margin: 0;
  height: 100vh;
  display: grid;
  place-items: center;
  background: #000;
  color: #fff;
  font: 15px/1.5 system-ui, sans-serif;
  overflow: hidden;
  user-select: none;
}
button { font: inherit; color: inherit; }
`;

export const TILT = page(
  "Leaning card",
  `${ROOM}
body { perspective: 900px; }
.card {
  --x: 50%; --y: 30%;
  position: relative;
  display: grid;
  align-content: end;
  width: min(72vw, 62vh, 250px);
  aspect-ratio: 5 / 6;
  padding: 22px;
  border-radius: 26px;
  background: radial-gradient(circle at var(--x) var(--y), #6a6a6a, #1c1c1c 58%);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.16);
  transform-style: preserve-3d;
  touch-action: none;
}
.card > * { margin: 0; }
/* What stands further out moves more */
.card i { position: absolute; inset: 24px 24px auto auto; width: 74px; height: 74px; border-radius: 50%; background: #fff; transform: translateZ(70px); }
.card b { font-size: 27px; line-height: 1.05; letter-spacing: -0.035em; transform: translateZ(46px); }
.card span { margin-top: 8px; color: #bdbdbd; transform: translateZ(28px); }
`,
  `<div class="card"><i></i><b>Lean on me</b><span>Move over the card</span></div>`,
  `
const card = document.querySelector(".card");
const s = { x: 0, y: 0, vx: 0, vy: 0 };
let to = { x: 0, y: 0 }, inside = false, t = 0;
card.onpointermove = (e) => {
  const r = document.body.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight;
  to = { x: (e.clientX - r.width / 2) / (w / 2), y: (e.clientY - r.height / 2) / (h / 2) };
  inside = true;
};
card.onpointerleave = () => { inside = false; };
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
(function frame() {
  t += 0.016;
  if (!inside) to = still ? { x: 0, y: 0 } : { x: Math.sin(t * 0.9) * 0.45, y: Math.cos(t * 1.2) * 0.35 };
  s.vx = (s.vx + (to.x - s.x) * 0.09) * 0.8; s.x += s.vx;
  s.vy = (s.vy + (to.y - s.y) * 0.09) * 0.8; s.y += s.vy;
  card.style.transform = "rotateX(" + -s.y * 17 + "deg) rotateY(" + s.x * 19 + "deg)";
  card.style.setProperty("--x", 50 + s.x * 42 + "%");
  card.style.setProperty("--y", 50 + s.y * 42 + "%");
  requestAnimationFrame(frame);
})();
`,
);

export const TILE = page(
  "Pixel card",
  `${ROOM}
main { display: flex; gap: 14px; width: 100%; padding: 0 16px; justify-content: center; }
button { position: relative; flex: 1; max-width: 190px; aspect-ratio: 4 / 5; padding: 0; border: 1px solid #2e2e2e; border-radius: 22px; background: none; overflow: hidden; cursor: pointer; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
span { position: relative; padding: 3px 11px; border-radius: 99px; background: #000; font-size: 17px; font-weight: 650; }
`,
  `<main>\n<button><canvas></canvas><span>Design</span></button>\n<button><canvas></canvas><span>Code</span></button>\n<button><canvas></canvas><span>Sound</span></button>\n</main>`,
  `
const GAP = 7;
document.querySelectorAll("button").forEach((card, n) => {
  const canvas = card.querySelector("canvas"), g = canvas.getContext("2d");
  const w = (canvas.width = card.clientWidth), h = (canvas.height = card.clientHeight);
  const dots = [];
  for (let y = GAP / 2; y < h; y += GAP) for (let x = GAP / 2; x < w; x += GAP)
    dots.push({ x, y, far: Math.hypot(x - w / 2, y - h / 2), big: 1.4 + Math.random() * 4, phase: Math.random() * 6.28 });
  const most = Math.hypot(w, h) / 2;
  let open = 0, on = false, asleep = true, t = 0;
  function draw() {
    t += 0.05;
    open += ((on ? 1 : 0) - open) * 0.07;
    g.clearRect(0, 0, w, h);
    g.fillStyle = "#fff";
    for (const d of dots) {
      // They come from the middle outwards, and then go on breathing
      const k = Math.min(1, Math.max(0, open * 1.5 - (d.far / most) * 0.5));
      const side = d.big * k * (0.72 + 0.28 * Math.sin(t + d.phase));
      if (side > 0.2) g.fillRect(d.x - side / 2, d.y - side / 2, side, side);
    }
    asleep = !on && open < 0.004;
    if (!asleep) requestAnimationFrame(draw);
  }
  const set = (v) => { on = v; if (asleep) { asleep = false; requestAnimationFrame(draw); } };
  card.onpointerenter = card.onfocus = () => set(true);
  card.onpointerleave = card.onblur = () => set(false);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  // Each shows itself once
  setTimeout(() => set(true), 300 + n * 260);
  setTimeout(() => card.matches(":hover") || set(false), 1700 + n * 260);
});
`,
);

export const DOCK = page(
  "Dock",
  `${ROOM}
body { place-items: end center; padding-bottom: 34px; }
nav { display: flex; align-items: flex-end; gap: 9px; height: 66px; padding: 9px; border-radius: 22px; background: rgb(255 255 255 / 0.1); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.14); }
button { position: relative; flex: none; width: 48px; height: 48px; border: 0; border-radius: 30%; background: #fff; color: #000; font-size: 21px; font-weight: 700; cursor: pointer; }
button:nth-child(even) { background: #2b2b2b; color: #fff; }
button::after { content: attr(aria-label); position: absolute; left: 50%; bottom: calc(100% + 9px); translate: -50% 4px; padding: 3px 9px; border-radius: 8px; background: #fff; color: #000; font-size: 13px; font-weight: 550; white-space: nowrap; opacity: 0; transition: opacity 0.15s, translate 0.15s; pointer-events: none; }
button:is(:hover, :focus-visible)::after { opacity: 1; translate: -50% 0; }
`,
  `<nav><button aria-label="Home">⌂</button><button aria-label="Notes">✎</button><button aria-label="Music">♫</button><button aria-label="Stars">✦</button><button aria-label="Mail">@</button><button aria-label="Bin">×</button></nav>`,
  `
const nav = document.querySelector("nav");
const SMALL = 48, BIG = 84, REACH = 150;
if (innerWidth < 420) nav.style.zoom = innerWidth / 420;
const items = [...nav.children].map((el) => ({ el, now: SMALL, v: 0 }));
let x = null;
nav.onpointermove = (e) => { x = e.clientX; };
nav.onpointerleave = () => { x = null; };
(function frame() {
  for (const i of items) {
    const r = i.el.getBoundingClientRect();
    const d = x === null ? REACH : Math.min(REACH, Math.abs(x - (r.x + r.width / 2)));
    const to = SMALL + (BIG - SMALL) * Math.cos((d / REACH) * (Math.PI / 2)) ** 2;
    i.v = (i.v + (to - i.now) * 0.2) * 0.66;
    i.now += i.v;
    i.el.style.width = i.el.style.height = i.now + "px";
    i.el.style.fontSize = i.now * 0.44 + "px";
  }
  requestAnimationFrame(frame);
})();
`,
);

export const STACK = page(
  "Pile of cards",
  `${ROOM}
.pile { position: relative; width: min(60vw, 58vh, 210px); aspect-ratio: 4 / 5; touch-action: none; }
.pile div { position: absolute; inset: 0; display: grid; place-items: center; border-radius: 24px; box-shadow: 0 12px 34px -14px #000, inset 0 0 0 1px rgb(255 255 255 / 0.2); font-size: 72px; font-weight: 800; letter-spacing: -0.05em; cursor: grab; }
.pile div:nth-child(1) { background: #1d1d1d; }
.pile div:nth-child(2) { background: #555; }
.pile div:nth-child(3) { background: #b9b9b9; color: #000; }
.pile div:nth-child(4) { background: #fff; color: #000; }
`,
  `<div class="pile"><div>4</div><div>3</div><div>2</div><div>1</div></div>`,
  `
const pile = document.querySelector(".pile");
let order = [...pile.children]; // the last one lies on top
const s = new Map(order.map((el) => [el, { x: 0, y: 0, a: 0, k: 1, vx: 0, vy: 0 }]));
let drag = null;

for (const el of order) {
  el.onpointerdown = (e) => {
    if (el !== order.at(-1)) return;
    el.setPointerCapture(e.pointerId);
    drag = { el, x: e.clientX, y: e.clientY, at: { ...s.get(el) }, px: e.clientX, py: e.clientY, vx: 0, vy: 0 };
  };
  el.onpointermove = (e) => {
    if (drag?.el !== el) return;
    drag.vx = drag.vx * 0.6 + (e.clientX - drag.px) * 0.4; drag.px = e.clientX;
    drag.vy = drag.vy * 0.6 + (e.clientY - drag.py) * 0.4; drag.py = e.clientY;
    const c = s.get(el);
    c.x = drag.at.x + e.clientX - drag.x;
    c.y = drag.at.y + e.clientY - drag.y;
  };
  el.onpointerup = el.onpointercancel = () => {
    if (drag?.el !== el) return;
    const c = s.get(el);
    c.vx = drag.vx; c.vy = drag.vy;
    // Where it would come to rest decides, not where it was let go
    if (Math.hypot(c.x + drag.vx * 9, c.y + drag.vy * 9) > pile.offsetWidth * 0.55) order = [el, ...order.slice(0, -1)];
    drag = null;
  };
}
(function frame() {
  order.forEach((el, i) => {
    const c = s.get(el), up = order.length - 1 - i;
    if (drag?.el !== el) {
      c.vx = (c.vx + (0 - c.x) * 0.075) * 0.8; c.x += c.vx;
      c.vy = (c.vy + (-up * 13 - c.y) * 0.075) * 0.8; c.y += c.vy;
    }
    c.a += ((drag?.el === el ? c.x * 0.07 : (up % 2 ? 1 : -1) * up * 3.2) - c.a) * 0.16;
    c.k += (1 - up * 0.055 - c.k) * 0.14;
    // A card on its way back goes under the others once it is out of their way
    el.style.zIndex = i;
    el.style.transform = "translate(" + c.x + "px, " + c.y + "px) rotate(" + c.a + "deg) scale(" + c.k + ")";
  });
  requestAnimationFrame(frame);
})();
`,
);

export const ROUNDABOUT = page(
  "Round gallery",
  `${ROOM}
body { perspective: 1100px; touch-action: pan-y; cursor: grab; }
body:active { cursor: grabbing; }
.ring { position: relative; width: min(38vw, 190px); aspect-ratio: 3 / 4; transform-style: preserve-3d; }
.ring div { position: absolute; inset: 0; display: grid; place-items: end start; padding: 14px 16px; border-radius: 20px; font-size: 40px; font-weight: 800; letter-spacing: -0.05em; backface-visibility: hidden; }
`,
  `<div class="ring"></div>`,
  `
const ring = document.querySelector(".ring");
const N = 9;
const far = (ring.offsetWidth * 1.12) / 2 / Math.tan(Math.PI / N);
const cards = Array.from({ length: N }, (_, i) => {
  const el = document.createElement("div");
  el.textContent = i + 1;
  // In place of pictures: a pattern of its own for each
  const bright = i % 3 === 0;
  el.style.background = (bright ? "#fff" : i % 3 === 1 ? "#3a3a3a" : "#8d8d8d") + " radial-gradient(" + (bright ? "#000" : "#fff") + " " + (0.6 + (i % 4) * 0.5) + "px, transparent " + (1.1 + (i % 4) * 0.5) + "px) 0 0 / " + (8 + i) + "px " + (8 + i) + "px";
  el.style.color = "#000";
  el.style.textShadow = "0 0 6px #fff, 0 0 6px #fff, 0 0 6px #fff";
  ring.append(el);
  return el;
});
let angle = 0, speed = 0.25, x = null;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
addEventListener("pointerdown", (e) => { x = e.clientX; });
addEventListener("pointermove", (e) => { if (x !== null) { speed = (e.clientX - x) * 0.2; angle += speed; x = e.clientX; } });
for (const e of ["pointerup", "pointercancel"]) addEventListener(e, () => { x = null; });
(function frame() {
  if (x === null) {
    angle += speed;
    speed += ((still ? 0 : Math.sign(speed || 1) * 0.25) - speed) * 0.03; // thrown, it runs out slowly
  }
  cards.forEach((el, i) => {
    const a = angle + (i / N) * 360;
    el.style.transform = "translateZ(" + -far + "px) rotateY(" + a + "deg) translateZ(" + far + "px)";
    el.style.filter = "brightness(" + (0.35 + 0.65 * Math.max(0, Math.cos((a * Math.PI) / 180))) + ")";
  });
  requestAnimationFrame(frame);
})();
`,
);

export const STRETCH = page(
  "Slider that stretches",
  `${ROOM}
label { display: grid; justify-items: center; gap: 16px; width: min(76vw, 320px); }
output { font-size: 54px; font-weight: 750; letter-spacing: -0.05em; line-height: 1; }
.track { position: relative; width: 100%; height: 14px; border-radius: 99px; background: #2c2c2c; overflow: hidden; cursor: grab; touch-action: none; }
.track:active { cursor: grabbing; }
.track i { position: absolute; inset: 0 auto 0 0; background: #fff; }
.hit { position: relative; width: 100%; padding: 20px 0; margin: -20px 0; touch-action: none; }
.hit:focus-visible { outline: 2px solid #fff; outline-offset: 4px; border-radius: 12px; }
`,
  `<label><output>40</output><div class="hit" role="slider" tabindex="0" aria-label="Volume" aria-valuemin="0" aria-valuemax="100"><div class="track"><i></i></div></div></label>`,
  `
const hit = document.querySelector(".hit"), track = document.querySelector(".track");
const bar = track.querySelector("i"), out = document.querySelector("output");
let value = 40, over = 0, pull = 0, v = 0, fat = 0, held = false;
const soft = (d) => (d * 90 * 0.55) / (90 + 0.55 * d); // the further, the harder it pulls back
function at(x) {
  const r = hit.getBoundingClientRect();
  value = Math.round(Math.min(1, Math.max(0, (x - r.x) / r.width)) * 100);
  over = x < r.x ? -soft(r.x - x) : x > r.right ? soft(x - r.right) : 0;
}
hit.onpointerdown = (e) => { hit.setPointerCapture(e.pointerId); held = true; at(e.clientX); };
hit.onpointermove = (e) => { if (held) at(e.clientX); };
hit.onpointerup = hit.onpointercancel = () => { held = false; over = 0; };
hit.onkeydown = (e) => {
  const by = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
  if (by) { e.preventDefault(); value = Math.min(100, Math.max(0, value + by)); }
};
(function frame() {
  if (held) { pull += (over - pull) * 0.4; v = 0; }
  else { v = (v - pull * 0.16) * 0.78; pull += v; }
  fat += ((held || hit.matches(":hover") ? 1 : 0) - fat) * 0.2;
  const w = hit.offsetWidth, long = 1 + Math.abs(pull) / w;
  // Longer one way means thinner the other
  track.style.transformOrigin = pull < 0 ? "right" : "left";
  track.style.transform = "scale(" + long + ", " + ((1 + fat * 0.75) / (1 + Math.abs(pull) / 70)) + ")";
  bar.style.width = value + "%";
  out.textContent = value;
  hit.setAttribute("aria-valuenow", value);
  requestAnimationFrame(frame);
})();
`,
);

export const FOLDER = page(
  "Folder",
  `${ROOM}
body { perspective: 900px; }
button { position: relative; width: 168px; height: 122px; margin-top: 70px; padding: 0; border: 0; background: none; cursor: pointer; transform-style: preserve-3d; transition: transform 0.5s cubic-bezier(0.3, 1.5, 0.5, 1); }
button:hover { transform: translateY(-5px); }
button::before { content: ""; position: absolute; inset: 0; border-radius: 4px 16px 16px 16px; background: #6d6d6d; }
button::after { content: ""; position: absolute; left: 0; bottom: 100%; width: 62px; height: 15px; border-radius: 10px 10px 0 0; background: #6d6d6d; }
i { position: absolute; z-index: 1; left: 50%; bottom: 12px; width: 118px; height: 92px; margin-left: -59px; border-radius: 10px; background: #fff; transition: transform 0.55s cubic-bezier(0.3, 1.45, 0.5, 1); transform: translateY(var(--up)) rotate(0); }
i:nth-of-type(1) { --up: -4px; background: #c9c9c9; }
i:nth-of-type(2) { --up: 0px; background: #e4e4e4; }
i:nth-of-type(3) { --up: 4px; }
/* The front leans forward to let them out */
b { position: absolute; z-index: 2; inset: 14px 0 0; display: grid; place-items: center; border-radius: 16px; background: #a3a3a3; color: #000; font-weight: 650; transform-origin: 50% 100%; transition: transform 0.5s cubic-bezier(0.3, 1.4, 0.5, 1); }
button:hover b { transform: rotateX(-14deg); }
button[aria-expanded="true"] b { transform: rotateX(-34deg); }
button[aria-expanded="true"] i:nth-of-type(1) { transform: translate(-84px, -78px) rotate(-14deg); }
button[aria-expanded="true"] i:nth-of-type(2) { transform: translate(84px, -78px) rotate(14deg); transition-delay: 0.04s; }
button[aria-expanded="true"] i:nth-of-type(3) { transform: translateY(-112px); transition-delay: 0.08s; }
@media (prefers-reduced-motion: reduce) { button, i, b { transition: none; } }
`,
  `<button type="button" aria-expanded="false"><i></i><i></i><i></i><b>Press me</b></button>`,
  `
const b = document.querySelector("button");
b.onclick = () => b.setAttribute("aria-expanded", b.getAttribute("aria-expanded") !== "true");
`,
);

export const DIGITS = page(
  "Rolling numbers",
  `${ROOM}
body { align-content: center; gap: 26px; }
.count { display: flex; height: 1em; overflow: hidden; font: 800 clamp(64px, 22vw, 150px)/1 system-ui, sans-serif; letter-spacing: 0; mask-image: linear-gradient(transparent, #000 18% 82%, transparent); }
.count span { width: 0.66em; text-align: center; transition: transform 0.9s cubic-bezier(0.2, 1.15, 0.4, 1); }
.count i { display: block; height: 1em; font-style: normal; }
.keys { display: flex; gap: 8px; }
button { min-width: 56px; height: 44px; border: 1px solid #3c3c3c; border-radius: 99px; background: none; font-weight: 600; cursor: pointer; }
button:active { background: #fff; color: #000; }
@media (prefers-reduced-motion: reduce) { .count span { transition: none; } }
`,
  `<div class="count" role="status"></div>\n<div class="keys"><button data-by="-1">−1</button><button data-by="1">+1</button><button data-by="0">Any</button></div>`,
  `
const count = document.querySelector(".count");
// Every place is a strip of digits, and only the strip moves
const strips = [0, 1, 2].map((_, n) => {
  const s = document.createElement("span");
  s.ariaHidden = "true";
  s.innerHTML = "<i>" + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].join("</i><i>") + "</i>";
  s.style.transitionDelay = (2 - n) * 45 + "ms";
  count.append(s);
  return s;
});
let value = 0;
function show(n) {
  value = Math.min(999, Math.max(0, n));
  count.ariaLabel = value;
  [...String(value).padStart(3, "0")].forEach((d, i) => { strips[i].style.transform = "translateY(" + -d + "em)"; });
}
document.querySelectorAll("button").forEach((b) => {
  b.onclick = () => show(+b.dataset.by ? value + +b.dataset.by : Math.floor(Math.random() * 1000));
});
show(0);
setTimeout(() => show(247), 500);
`,
);

export const FLOW = page(
  "Menu that floods",
  `${ROOM}
body { place-items: stretch; }
nav { display: grid; }
a { position: relative; display: grid; place-items: center; overflow: hidden; border-top: 1px solid #333; color: #fff; font-size: clamp(24px, 7vh, 46px); font-weight: 750; letter-spacing: -0.04em; text-decoration: none; }
a:first-child { border: 0; }
/* The white comes in over the edge the pointer came over, and leaves the same way */
a span { position: absolute; inset: 0; display: flex; align-items: center; gap: 0.7em; background: #fff; color: #000; transform: translateY(var(--from, 101%)); transition: transform 0.45s cubic-bezier(0.2, 0.9, 0.2, 1); white-space: nowrap; }
a span b { animation: run 5s linear infinite; font: inherit; padding-left: 0.7em; }
@keyframes run { to { transform: translateX(-100%); } }
a:focus-visible { outline: none; }
a:focus-visible span { transform: none; }
@media (prefers-reduced-motion: reduce) { a span b { animation: none; } }
`,
  `<nav><a href="#a">Work</a><a href="#b">About</a><a href="#c">Shop</a><a href="#d">Contact</a></nav>`,
  `
document.querySelectorAll("a").forEach((a, n) => {
  const flood = document.createElement("span");
  flood.ariaHidden = "true";
  const text = a.textContent;
  flood.innerHTML = Array(12).fill("<b></b>").join("");
  for (const b of flood.children) b.textContent = text + "  ✦";
  a.append(flood);
  const edge = (e) => { const r = a.getBoundingClientRect(); return e.clientY < r.y + r.height / 2 ? "-101%" : "101%"; };
  a.onpointerenter = (e) => {
    flood.style.transition = "none";
    flood.style.transform = "translateY(" + edge(e) + ")";
    flood.offsetWidth; // take that place first, then move
    flood.style.transition = "";
    flood.style.transform = "none";
  };
  a.onpointerleave = (e) => { flood.style.transform = "translateY(" + edge(e) + ")"; };
  a.onclick = (e) => e.preventDefault();
});
`,
);

export const ELECTRIC = page(
  "Electric border",
  `${ROOM}
.card { position: relative; display: grid; align-content: end; width: min(66vw, 58vh, 230px); aspect-ratio: 4 / 5; padding: 22px; border-radius: 26px; background: #0d0d0d; }
.card b { font-size: 25px; line-height: 1.05; letter-spacing: -0.035em; }
.card span { margin-top: 6px; color: #9a9a9a; }
canvas { position: absolute; inset: -30px; width: calc(100% + 60px); height: calc(100% + 60px); pointer-events: none; }
`,
  `<div class="card"><canvas></canvas><b>High voltage</b><span>Do not lick</span></div>`,
  `
const canvas = document.querySelector("canvas"), g = canvas.getContext("2d");
const sharp = Math.min(2, devicePixelRatio);
const w = canvas.offsetWidth, h = canvas.offsetHeight, PAD = 30, R = 26;
canvas.width = w * sharp;
canvas.height = h * sharp;
g.scale(sharp, sharp);

// The outline as points, each with the way that leads out of the card
const outline = [];
const W = w - PAD * 2, H = h - PAD * 2;
for (const [cx, cy, from] of [[W - R, R, -90], [W - R, H - R, 0], [R, H - R, 90], [R, R, 180]]) {
  for (let a = 0; a <= 90; a += 9) {
    const k = ((from + a) * Math.PI) / 180;
    outline.push([PAD + cx + Math.cos(k) * R, PAD + cy + Math.sin(k) * R, Math.cos(k), Math.sin(k)]);
  }
  const [x, y, nx, ny] = outline.at(-1);
  const run = from === -90 || from === 90 ? H - 2 * R : W - 2 * R; // the straight side after this corner
  for (let d = 5; d < run; d += 5) outline.push([x - ny * d, y + nx * d, nx, ny]);
}
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const noise = (n) => { const i = Math.floor(n), f = n - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u - 0.5; };
const N = outline.length;
function bolt(t, seed, wild) {
  g.beginPath();
  outline.forEach(([x, y, nx, ny], i) => {
    // The end has to meet the beginning: near it the noise of both is mixed
    const at = (j) => noise(j * 0.16 + t * 3 + seed) * 11 + noise(j * 0.55 - t * 7 + seed) * 6;
    const k = Math.max(0, (i - N * 0.9) / (N * 0.1));
    const d = (at(i) * (1 - k) + at(i - N) * k) * wild;
    g.lineTo(x + nx * d, y + ny * d);
  });
  g.closePath();
  g.stroke();
}
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
(function frame(now) {
  const t = now / 1000;
  g.clearRect(0, 0, w, h);
  g.strokeStyle = "#fff";
  g.shadowColor = "#fff";
  g.shadowBlur = 16; g.globalAlpha = 0.55; g.lineWidth = 1; bolt(t, 0, 1.5);
  g.shadowBlur = 8; g.globalAlpha = 1; g.lineWidth = 1.8; bolt(t, 40, 0.8);
  if (!still) requestAnimationFrame(frame);
})(0);
`,
);

export const STEPS = page(
  "Steps",
  `${ROOM}
form { display: grid; gap: 22px; width: min(84vw, 340px); padding: 24px; border-radius: 28px; background: #121212; box-shadow: inset 0 0 0 1px #2b2b2b; }
ol { display: flex; align-items: center; gap: 8px; margin: 0; padding: 0; list-style: none; }
ol li { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: #2b2b2b; font-weight: 650; transition: background 0.3s, color 0.3s, scale 0.4s cubic-bezier(0.3, 1.6, 0.5, 1); }
ol li[data-done] { background: #fff; color: #000; }
ol li[aria-current] { background: #fff; color: #000; scale: 1.14; }
ol hr { flex: 1; height: 3px; border: 0; border-radius: 9px; background: linear-gradient(#fff, #fff) 0 / 0% 100% no-repeat #2b2b2b; transition: background-size 0.45s; }
ol hr[data-done] { background-size: 100% 100%; }
.view { position: relative; height: 84px; overflow: hidden; }
.view div { position: absolute; inset: 0; transition: transform 0.45s cubic-bezier(0.2, 0.9, 0.2, 1), opacity 0.3s; }
.view b { display: block; font-size: 23px; letter-spacing: -0.03em; }
.view span { color: #9f9f9f; }
footer { display: flex; justify-content: space-between; }
button { height: 42px; padding: 0 18px; border: 0; border-radius: 99px; background: none; font-weight: 600; cursor: pointer; }
button:last-child { background: #fff; color: #000; }
button:disabled { opacity: 0.3; }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
`,
  `
<form>
  <ol><li>1</li><hr><li>2</li><hr><li>3</li></ol>
  <div class="view"><div><b>Say what you need</b><span>Two sentences are enough.</span></div><div><b>Pick a day</b><span>I start on Mondays.</span></div><div><b>That’s all</b><span>You hear from me tomorrow.</span></div></div>
  <footer><button type="button">Back</button><button type="button">Next</button></footer>
</form>
`,
  `
const dots = document.querySelectorAll("ol li"), lines = document.querySelectorAll("ol hr"), views = document.querySelectorAll(".view div");
const [back, next] = document.querySelectorAll("button");
let at = 0;
function show(n) {
  at = n;
  dots.forEach((d, i) => { d.toggleAttribute("data-done", i < n); d.textContent = i < n ? "✓" : i + 1; i === n ? d.setAttribute("aria-current", "step") : d.removeAttribute("aria-current"); });
  lines.forEach((l, i) => l.toggleAttribute("data-done", i < n));
  views.forEach((v, i) => { v.inert = i !== n; v.style.transform = "translateX(" + Math.sign(i - n) * 70 + "%)"; v.style.opacity = i === n ? 1 : 0; });
  back.disabled = n === 0;
  next.textContent = n === 2 ? "Again" : "Next";
}
back.onclick = () => show(at - 1);
next.onclick = () => show((at + 1) % 3);
show(0);
`,
);
