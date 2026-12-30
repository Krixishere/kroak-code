import { page } from "./page";

// The effects of Kroak Code as whole pages, the way they are copied and opened.

export const GLASS = page(
  "Liquid glass",
  `
* { box-sizing: border-box; }
body {
  margin: 0;
  height: 100vh;
  overflow: hidden;
  display: grid;
  place-items: center;
  background: #000 radial-gradient(#fff 1.1px, transparent 1.6px) 0 0 / 18px 18px;
  color: #fff;
  font: 800 clamp(48px, 17vw, 190px)/0.86 system-ui, sans-serif;
  letter-spacing: -0.05em;
  text-align: center;
}
.lens {
  --size: clamp(120px, 34vmin, 220px);
  position: fixed;
  left: 0;
  top: 0;
  width: calc(var(--size) * 1.5);
  height: var(--size);
  border-radius: 999px;
  cursor: grab;
  touch-action: none;
  /* Safari and Firefox leave out the bending and keep the blur */
  -webkit-backdrop-filter: blur(3px) saturate(1.4);
  backdrop-filter: blur(3px) saturate(1.4);
  box-shadow:
    inset 0 0 0 1px rgb(255 255 255 / 0.28),
    inset 0 10px 24px -10px rgb(255 255 255 / 0.65),
    inset 0 -14px 26px -14px rgb(255 255 255 / 0.4),
    0 26px 60px -18px rgb(0 0 0 / 0.9);
}
.lens:active { cursor: grabbing; }
svg { position: absolute; width: 0; height: 0; }
`,
  `
<main>Liquid<br>glass</main>
<div class="lens"></div>
<svg aria-hidden="true">
  <filter id="bend" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">
    <feImage result="map" preserveAspectRatio="none" />
    <feDisplacementMap in="SourceGraphic" in2="map" scale="90" xChannelSelector="R" yChannelSelector="G" />
  </filter>
</svg>
`,
  `
const lens = document.querySelector(".lens");
const image = document.querySelector("feImage");

// The map says how far each spot looks sideways (red) and up or down (green): nothing in the middle, most at the rim.
function shape() {
  const w = lens.offsetWidth, h = lens.offsetHeight, r = h / 2, rim = h * 0.36;
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const g = canvas.getContext("2d");
  const map = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cx = Math.min(w - r, Math.max(r, x)), dx = x - cx, dy = y - r;
    const d = Math.hypot(dx, dy) || 1;
    const t = Math.max(0, 1 - (r - d) / rim);
    const push = d > r ? 0 : t * t;
    const i = (y * w + x) * 4;
    map.data[i] = 128 - (dx / d) * push * 127;
    map.data[i + 1] = 128 - (dy / d) * push * 127;
    map.data[i + 2] = 128;
    map.data[i + 3] = 255;
  }
  g.putImageData(map, 0, 0);
  image.setAttribute("width", w);
  image.setAttribute("height", h);
  image.setAttribute("href", canvas.toDataURL());
  if (CSS.supports("backdrop-filter", "url(#bend)") && navigator.userAgent.includes("Chrome"))
    lens.style.backdropFilter = "url(#bend) blur(1px) saturate(1.4)";
}

// A spring for each direction. Faster means longer and thinner, like a drop.
const at = { x: innerWidth * 0.36, y: innerHeight * 0.3, vx: 0, vy: 0 };
const to = { x: at.x, y: at.y };
let grab = null, asleep = true;
function move() {
  at.vx = (at.vx + (to.x - at.x) * 0.14) * 0.74;
  at.vy = (at.vy + (to.y - at.y) * 0.14) * 0.74;
  at.x += at.vx;
  at.y += at.vy;
  const speed = Math.min(0.16, Math.hypot(at.vx, at.vy) / 260);
  const angle = Math.atan2(at.vy, at.vx);
  lens.style.transform = \`translate(\${at.x}px, \${at.y}px) translate(-50%, -50%) rotate(\${angle}rad) scale(\${1 + speed}, \${1 - speed}) rotate(\${-angle}rad)\`;
  asleep = !grab && Math.abs(at.vx) + Math.abs(at.vy) < 0.02;
  if (!asleep) requestAnimationFrame(move);
}
const wake = () => { if (asleep) { asleep = false; requestAnimationFrame(move); } };
lens.onpointerdown = (e) => {
  lens.setPointerCapture(e.pointerId);
  grab = { x: e.clientX - at.x, y: e.clientY - at.y };
  wake();
};
lens.onpointermove = (e) => {
  if (!grab) return;
  to.x = Math.min(innerWidth, Math.max(0, e.clientX - grab.x));
  to.y = Math.min(innerHeight, Math.max(0, e.clientY - grab.y));
};
lens.onpointerup = lens.onpointercancel = () => { grab = null; };
shape();
wake();
addEventListener("resize", shape);
`,
);

export const DITHER = page(
  "Dither field",
  `
body { margin: 0; height: 100vh; background: #000; overflow: hidden; }
canvas { width: 100%; height: 100%; display: block; image-rendering: pixelated; }
`,
  `<canvas></canvas>`,
  `
const canvas = document.querySelector("canvas");
const g = canvas.getContext("2d");
const DOT = 3; // size of a dot in pixels
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
// Bayer's order: which dots of an 8 by 8 block light up first
const order = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21];
let image, pixels;
function size() {
  canvas.width = Math.ceil(innerWidth / DOT);
  canvas.height = Math.ceil(innerHeight / DOT);
  image = g.createImageData(canvas.width, canvas.height);
  pixels = new Uint32Array(image.data.buffer);
}
function draw(ms) {
  const t = ms / 2600, w = canvas.width, h = canvas.height;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / h * 3, v = y / h * 3;
    const wave = Math.sin(u * 1.4 + t) + Math.sin(v * 1.9 - t * 0.8 + Math.sin(u + t * 0.5) * 1.6) + Math.sin((u + v) * 1.1 + t * 0.6);
    const light = Math.pow((wave + 3) / 6, 2.2);
    pixels[y * w + x] = light > (order[(y & 7) * 8 + (x & 7)] + 0.5) / 64 ? 0xffffffff : 0xff000000;
  }
  g.putImageData(image, 0, 0);
}
let last = 0;
function loop(ms) {
  if (ms - last > 40) { last = ms; draw(ms); }
  requestAnimationFrame(loop);
}
size();
addEventListener("resize", () => { size(); draw(last); });
if (still) draw(4000); else requestAnimationFrame(loop);
`,
);

export const GOO = page(
  "Drops",
  `
body { margin: 0; height: 100vh; display: grid; place-items: center; background: #000; }
.goo { position: relative; width: 64px; height: 64px; filter: url(#goo); }
.goo button {
  position: absolute;
  inset: 0;
  border: 0;
  border-radius: 50%;
  background: #fff;
  color: #000;
  font: 600 20px system-ui, sans-serif;
  cursor: pointer;
  transition: transform 620ms cubic-bezier(0.3, 1.45, 0.4, 1);
}
.goo button:focus-visible { outline: 3px solid #000; outline-offset: -8px; }
.goo .more { z-index: 1; }
.goo .more span { display: block; transition: transform 420ms cubic-bezier(0.23, 1, 0.32, 1); }
.goo.open .more span { transform: rotate(45deg); }
.goo.open button:not(.more) { transform: rotate(var(--a)) translateY(-92px) rotate(calc(-1 * var(--a))); }
.goo button:not(.more) { transform: scale(0.8); }
svg { position: absolute; width: 0; height: 0; }
@media (prefers-reduced-motion: reduce) { .goo button { transition-duration: 1ms; } }
`,
  `
<div class="goo">
  <button class="more" aria-label="More" aria-expanded="false"><span>+</span></button>
  <button style="--a: -90deg" aria-label="One">1</button>
  <button style="--a: -30deg" aria-label="Two">2</button>
  <button style="--a: 30deg" aria-label="Three">3</button>
  <button style="--a: 90deg" aria-label="Four">4</button>
</div>
<!-- Blur, then sharpen the edge again: close shapes grow together -->
<svg aria-hidden="true">
  <filter id="goo" x="-250%" y="-250%" width="600%" height="600%">
    <feGaussianBlur in="SourceGraphic" stdDeviation="9" result="soft" />
    <feColorMatrix in="soft" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" result="drops" />
    <feComposite in="SourceGraphic" in2="drops" operator="atop" />
  </filter>
</svg>
`,
  `
const box = document.querySelector(".goo");
const more = box.querySelector(".more");
const rest = [...box.querySelectorAll("button:not(.more)")];
const set = (open) => {
  box.classList.toggle("open", open);
  more.setAttribute("aria-expanded", open);
  rest.forEach((b, i) => { b.tabIndex = open ? 0 : -1; b.style.transitionDelay = \`\${i * 35}ms\`; });
};
more.onclick = () => set(!box.classList.contains("open"));
rest.forEach((b) => (b.onclick = () => set(false)));
addEventListener("keydown", (e) => e.key === "Escape" && set(false));
set(false);
// Opens once by itself, to show what it does
setTimeout(() => set(true), 500);
`,
);

export const SPOT = page(
  "Lit edges",
  `
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #000; color: #fff; font: 15px/1.45 system-ui, sans-serif; }
.cards { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; width: min(560px, 88vw); }
.card { position: relative; padding: 22px 20px; min-height: 104px; border-radius: 16px; background: #1c1c1c; overflow: hidden; }
/* The light lies under the card and shows only at its 1px edge */
.card::before, .card::after { content: ""; position: absolute; border-radius: inherit; }
.card::before { inset: 0; background: radial-gradient(240px circle at var(--x, 50%) var(--y, -120px), #fff, transparent 70%); }
.card::after { inset: 1px; border-radius: 15px; background: radial-gradient(300px circle at var(--x, 50%) var(--y, -120px), #1d1d1d, #0a0a0a 70%); }
.card > * { position: relative; z-index: 1; margin: 0; }
.card b { font-size: 17px; }
.card p { color: #a3a3a3; }
`,
  `
<div class="cards">
  <article class="card"><b>Design</b><p>Shapes and type</p></article>
  <article class="card"><b>Code</b><p>Small and fast</p></article>
  <article class="card"><b>Motion</b><p>Only where it helps</p></article>
  <article class="card"><b>Sound</b><p>Almost never</p></article>
</div>
`,
  `
// Every card gets the pointer in its own coordinates, so neighbours light up too.
const cards = [...document.querySelectorAll(".card")];
addEventListener("pointermove", (e) => {
  for (const card of cards) {
    const r = card.getBoundingClientRect();
    card.style.setProperty("--x", \`\${e.clientX - r.left}px\`);
    card.style.setProperty("--y", \`\${e.clientY - r.top}px\`);
  }
});
`,
);

export const LETTERS = page(
  "Letters of dots",
  `
body { margin: 0; height: 100vh; background: #000; overflow: hidden; touch-action: none; }
canvas { display: block; width: 100%; height: 100%; }
`,
  `<canvas role="img" aria-label="Kroak"></canvas>`,
  `
const WORD = "Kroak";
const canvas = document.querySelector("canvas");
const g = canvas.getContext("2d");
const k = Math.min(2, devicePixelRatio);
let dots = [], pointer = null, asleep = true;

function build() {
  const w = (canvas.width = innerWidth * k), h = (canvas.height = innerHeight * k);
  const size = Math.min(w / WORD.length * 1.62, h * 0.7);
  const step = Math.max(4 * k, size / 44);
  g.font = \`800 \${size}px system-ui, sans-serif\`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#fff";
  g.fillText(WORD, w / 2, h / 2);
  const data = g.getImageData(0, 0, w, h).data;
  dots = [];
  for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step)
    if (data[((y | 0) * w + (x | 0)) * 4 + 3] > 128) dots.push({ hx: x, hy: y, x, y, vx: 0, vy: 0 });
  dots.r = step * 0.36;
  wake();
}
function draw() {
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = "#fff";
  g.beginPath();
  let moving = false;
  const reach = 74 * k;
  for (const d of dots) {
    if (pointer) {
      const dx = d.x - pointer.x, dy = d.y - pointer.y, near = Math.hypot(dx, dy) || 1;
      if (near < reach) { const push = (1 - near / reach) * 5 * k; d.vx += dx / near * push; d.vy += dy / near * push; }
    }
    d.vx = (d.vx + (d.hx - d.x) * 0.055) * 0.84;
    d.vy = (d.vy + (d.hy - d.y) * 0.055) * 0.84;
    d.x += d.vx;
    d.y += d.vy;
    if (Math.abs(d.vx) + Math.abs(d.vy) > 0.03) moving = true;
    g.moveTo(d.x + dots.r, d.y);
    g.arc(d.x, d.y, dots.r, 0, 7);
  }
  g.fill();
  if (moving || pointer) requestAnimationFrame(draw); else asleep = true;
}
function wake() { if (asleep) { asleep = false; requestAnimationFrame(draw); } }
addEventListener("pointermove", (e) => { pointer = { x: e.clientX * k, y: e.clientY * k }; wake(); });
document.documentElement.addEventListener("pointerleave", () => (pointer = null));
addEventListener("pointerup", (e) => e.pointerType !== "mouse" && (pointer = null));
addEventListener("resize", build);
build();
`,
);

export const MAGNET = page(
  "Magnet button",
  `
body { margin: 0; height: 100vh; display: grid; place-items: center; background: #000; }
button {
  padding: 0 34px;
  height: 64px;
  border: 0;
  border-radius: 999px;
  background: #fff;
  color: #000;
  font: 600 18px system-ui, sans-serif;
  cursor: pointer;
  will-change: transform;
}
button span { display: inline-block; will-change: transform; }
button:focus-visible { outline: 2px solid #fff; outline-offset: 5px; }
`,
  `<button><span>Come closer</span></button>`,
  `
const button = document.querySelector("button");
const words = button.firstElementChild;
const REACH = 150;
const at = { x: 0, y: 0, vx: 0, vy: 0 };
let to = { x: 0, y: 0 }, asleep = true;
function move() {
  // Stiffness 0.12, friction 0.8: swings past once
  at.vx = (at.vx + (to.x - at.x) * 0.12) * 0.8;
  at.vy = (at.vy + (to.y - at.y) * 0.12) * 0.8;
  at.x += at.vx;
  at.y += at.vy;
  button.style.transform = \`translate(\${at.x}px, \${at.y}px)\`;
  words.style.transform = \`translate(\${at.x * 0.4}px, \${at.y * 0.4}px)\`;
  asleep = Math.abs(at.vx) + Math.abs(at.vy) + Math.abs(to.x - at.x) + Math.abs(to.y - at.y) < 0.05;
  if (!asleep) requestAnimationFrame(move);
}
const go = (x, y) => { to = { x, y }; if (asleep) { asleep = false; requestAnimationFrame(move); } };
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  addEventListener("pointermove", (e) => {
    // Its own shift is taken out, or it would chase itself
    const r = button.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2 - at.x), dy = e.clientY - (r.top + r.height / 2 - at.y);
    const near = Math.hypot(dx, dy) < REACH;
    go(near ? dx * 0.35 : 0, near ? dy * 0.35 : 0);
  });
  document.documentElement.addEventListener("pointerleave", () => go(0, 0));
}
`,
);

export const DOTS = page(
  "Ripples",
  `
body { margin: 0; height: 100vh; background: #000; overflow: hidden; cursor: crosshair; }
canvas { display: block; width: 100%; height: 100%; }
`,
  `<canvas></canvas>`,
  `
const canvas = document.querySelector("canvas");
const g = canvas.getContext("2d");
const GAP = 15, SPEED = 0.42, WIDTH = 70, LIFE = 2400;
const k = Math.min(2, devicePixelRatio);
let waves = [], asleep = true;
function size() { canvas.width = innerWidth * k; canvas.height = innerHeight * k; wake(); }
function draw(now) {
  waves = waves.filter((w) => now - w.at < LIFE);
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, innerWidth, innerHeight);
  g.fillStyle = "#fff";
  g.beginPath();
  for (let y = GAP / 2; y < innerHeight; y += GAP) for (let x = GAP / 2; x < innerWidth; x += GAP) {
    let r = 1, px = x, py = y;
    for (const w of waves) {
      const age = now - w.at, dx = x - w.x, dy = y - w.y, d = Math.hypot(dx, dy) || 1;
      const off = (d - age * SPEED) / WIDTH;
      if (Math.abs(off) > 1) continue;
      const lift = Math.cos(off * Math.PI / 2) ** 2 * (1 - age / LIFE);
      r += lift * 4;
      px += dx / d * lift * 7;
      py += dy / d * lift * 7;
    }
    g.moveTo(px + r, py);
    g.arc(px, py, r, 0, 7);
  }
  g.fill();
  if (waves.length) requestAnimationFrame(draw); else asleep = true;
}
function wake() { if (asleep) { asleep = false; requestAnimationFrame(draw); } }
const drop = (x, y) => { waves.push({ x, y, at: performance.now() }); wake(); };
addEventListener("pointerdown", (e) => drop(e.clientX, e.clientY));
addEventListener("resize", size);
size();
drop(innerWidth / 2, innerHeight / 2);
`,
);

export const GRAIN = page(
  "Film grain",
  `
body { margin: 0; height: 100vh; overflow: hidden; background: #000; }
.light {
  position: fixed;
  inset: -20%;
  background:
    radial-gradient(38% 46% at 30% 62%, rgb(255 255 255 / 0.85), transparent 72%),
    radial-gradient(46% 38% at 74% 30%, rgb(255 255 255 / 0.4), transparent 70%);
  filter: blur(18px);
  animation: drift 14s ease-in-out infinite alternate;
}
@keyframes drift { to { transform: translate(9%, -7%) rotate(9deg) scale(1.12); } }
/* Lay this over any page. It never takes a press. */
.grain {
  position: fixed;
  inset: -150px;
  z-index: 10;
  pointer-events: none;
  opacity: 0.5;
  mix-blend-mode: overlay;
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 9 -4'/%3E%3C/filter%3E%3Crect width='220' height='220' filter='url(%23n)'/%3E%3C/svg%3E");
  animation: grain 0.8s steps(1) infinite;
}
@keyframes grain {
  0% { transform: translate(0, 0); }
  17% { transform: translate(-60px, 40px); }
  34% { transform: translate(50px, -90px); }
  51% { transform: translate(-110px, -40px); }
  68% { transform: translate(90px, 70px); }
  85% { transform: translate(-30px, 110px); }
}
@media (prefers-reduced-motion: reduce) { .light, .grain { animation: none; } }
`,
  `<div class="light"></div>\n<div class="grain"></div>`,
);

export const RIBS = page(
  "Fluted glass",
  `
body { margin: 0; height: 100vh; background: #000; overflow: hidden; }
canvas { display: block; width: 100%; height: 100%; }
`,
  `<canvas></canvas>`,
  `
const canvas = document.querySelector("canvas");
const g = canvas.getContext("2d");
const back = document.createElement("canvas"), b = back.getContext("2d");
const RIB = 34; // width of one rib
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let w, h, shine;
function size() {
  w = canvas.width = back.width = Math.round(innerWidth);
  h = canvas.height = back.height = Math.round(innerHeight);
  shine = g.createLinearGradient(0, 0, RIB, 0);
  shine.addColorStop(0, "rgb(255 255 255 / 0.18)");
  shine.addColorStop(0.2, "rgb(255 255 255 / 0)");
  shine.addColorStop(1, "rgb(0 0 0 / 0.5)");
}
function draw(ms) {
  const t = ms / 1700, big = Math.min(w, h);
  b.fillStyle = "#000";
  b.fillRect(0, 0, w, h);
  for (let i = 0; i < 3; i++) {
    const x = w * (0.5 + 0.34 * Math.sin(t * 0.6 + i * 2.1)), y = h * (0.5 + 0.3 * Math.cos(t * 0.8 + i * 1.7)), r = big * (0.34 + i * 0.08);
    const light = b.createRadialGradient(x, y, r * 0.1, x, y, r);
    light.addColorStop(0, i ? "rgb(255 255 255 / 0.55)" : "#fff");
    light.addColorStop(1, "transparent");
    b.fillStyle = light;
    b.fillRect(0, 0, w, h);
  }
  // Each rib is a lens: its columns look far to the sides
  for (let x = 0; x < w; x += 2) {
    const s = ((x % RIB) / RIB) * 2 - 1;
    g.drawImage(back, Math.min(w - 2, Math.max(0, x + s * Math.abs(s) * RIB * 2.4)), 0, 2, h, x, 0, 2, h);
  }
  g.fillStyle = shine;
  for (let x = 0; x < w; x += RIB) { g.setTransform(1, 0, 0, 1, x, 0); g.fillRect(0, 0, RIB, h); }
  g.setTransform(1, 0, 0, 1, 0, 0);
}
size();
addEventListener("resize", () => { size(); draw(5000); });
(function loop(ms) { draw(still ? 5000 : ms); if (!still) requestAnimationFrame(loop); })(5000);
`,
);
