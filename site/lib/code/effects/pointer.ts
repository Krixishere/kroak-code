import { page } from "./page";

const ROOM = `
* { box-sizing: border-box; }
body {
  margin: 0;
  height: 100vh;
  display: grid;
  place-items: center;
  background: #000;
  color: #8c8c8c;
  font: 15px/1.5 system-ui, sans-serif;
  overflow: hidden;
  touch-action: none;
  user-select: none;
}
canvas { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; }
`;
const START = `
const canvas = document.querySelector("canvas");
const g = canvas.getContext("2d");
const sharp = Math.min(2, devicePixelRatio);
function fit() {
  canvas.width = innerWidth * sharp;
  canvas.height = innerHeight * sharp;
  g.setTransform(sharp, 0, 0, sharp, 0, 0);
}
addEventListener("resize", fit);
fit();
`;

export const SPARKS = page(
  "Click sparks",
  `${ROOM}\nbody { cursor: pointer; }`,
  `<p>Click anywhere</p>\n<canvas></canvas>`,
  `${START}
const RAYS = 10, LONG = 460; // milliseconds
let sparks = [], running = false;

function spark(x, y) {
  const turn = Math.random() * 6.28;
  for (let i = 0; i < RAYS; i++) sparks.push({ x, y, a: turn + (i / RAYS) * 6.28, far: 34 + Math.random() * 26, from: performance.now() });
  if (!running) { running = true; requestAnimationFrame(draw); }
}
function draw(now) {
  g.clearRect(0, 0, innerWidth, innerHeight);
  g.strokeStyle = "#fff";
  g.lineWidth = 2.5;
  g.lineCap = "round";
  sparks = sparks.filter((s) => now - s.from < LONG);
  for (const s of sparks) {
    const t = Math.max(0, (now - s.from) / LONG), out = 1 - (1 - t) ** 3; // off fast, then it slows down
    const a = 8 + s.far * out, b = a + 14 * (1 - out); // and gets shorter on the way
    g.beginPath();
    g.moveTo(s.x + Math.cos(s.a) * a, s.y + Math.sin(s.a) * a);
    g.lineTo(s.x + Math.cos(s.a) * b, s.y + Math.sin(s.a) * b);
    g.stroke();
  }
  running = sparks.length > 0;
  if (running) requestAnimationFrame(draw);
}
addEventListener("pointerdown", (e) => spark(e.clientX, e.clientY));
// One to begin with, so there is something to see
setTimeout(() => spark(innerWidth / 2, innerHeight / 2 - 40), 500);
`,
);

export const BLOB = page(
  "Drop cursor",
  `${ROOM}
body { cursor: none; }
/* Blurred together and then made sharp again: circles that melt into one */
.drops { position: fixed; inset: 0; filter: url(#melt); pointer-events: none; mix-blend-mode: difference; }
.drops i { position: absolute; left: 0; top: 0; border-radius: 50%; background: #fff; will-change: transform; }
h1 { margin: 0; color: #fff; font: 750 clamp(34px, 9vw, 92px)/1 system-ui, sans-serif; letter-spacing: -0.045em; text-align: center; }
svg { position: absolute; width: 0; height: 0; }
`,
  `
<h1>Follow<br>the drop</h1>
<div class="drops"><i></i><i></i><i></i><i></i></div>
<svg aria-hidden="true"><filter id="melt"><feGaussianBlur stdDeviation="9" /><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11" /></filter></svg>
`,
  `
const SIZES = [66, 46, 32, 20], PACE = [0.3, 0.16, 0.11, 0.08];
const drops = [...document.querySelectorAll(".drops i")].map((el, i) => {
  el.style.width = el.style.height = SIZES[i] + "px";
  return { el, r: SIZES[i] / 2, x: innerWidth / 2, y: innerHeight / 2, pace: PACE[i] };
});
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let to = null, t = 0;
addEventListener("pointermove", (e) => { to = { x: e.clientX, y: e.clientY }; });
document.documentElement.addEventListener("pointerleave", () => { to = null; });
(function frame() {
  if (!still) t += 0.016;
  // Nobody there: it wanders about by itself
  const goal = to || { x: innerWidth * (0.5 + 0.3 * Math.sin(t * 0.9)), y: innerHeight * (0.5 + 0.24 * Math.sin(t * 1.4)) };
  for (const d of drops) {
    d.x += (goal.x - d.x) * d.pace;
    d.y += (goal.y - d.y) * d.pace;
    d.el.style.transform = "translate(" + (d.x - d.r) + "px, " + (d.y - d.r) + "px)";
  }
  requestAnimationFrame(frame);
})();
`,
);

export const PIXELS = page(
  "Pixel trail",
  ROOM,
  `<p>Move over it</p>\n<canvas></canvas>`,
  `${START}
const SIZE = 22; // of a pixel
const lit = new Map();
let from = null, seen = 0;
function put(x, y) {
  lit.set(Math.floor(x / SIZE) + "," + Math.floor(y / SIZE), 1);
}
function line(x, y) {
  // Fast moves skip pixels: fill in the way between
  const n = from ? Math.ceil(Math.hypot(x - from.x, y - from.y) / (SIZE / 2)) : 1;
  for (let i = 1; i <= n; i++) from ? put(from.x + ((x - from.x) * i) / n, from.y + ((y - from.y) * i) / n) : put(x, y);
  from = { x, y };
}
addEventListener("pointermove", (e) => { seen = performance.now(); line(e.clientX, e.clientY); });
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
(function frame(now) {
  if (!still && now - seen > 1800) {
    // A loop of its own while nobody moves
    const t = now / 900;
    line(innerWidth * (0.5 + 0.34 * Math.sin(t)), innerHeight * (0.5 + 0.3 * Math.sin(t * 2)));
  }
  g.clearRect(0, 0, innerWidth, innerHeight);
  g.fillStyle = "#fff";
  for (const [key, v] of lit) {
    const [x, y] = key.split(",");
    const side = Math.ceil(v * 5) / 5 * (SIZE - 2); // they shrink in steps, like pixels should
    g.fillRect(x * SIZE + (SIZE - side) / 2, y * SIZE + (SIZE - side) / 2, side, side);
    v < 0.04 ? lit.delete(key) : lit.set(key, v * 0.94);
  }
  requestAnimationFrame(frame);
})(0);
`,
);

export const RIBBON = page(
  "Ribbon",
  ROOM,
  `<p>Draw with the pointer</p>\n<canvas></canvas>`,
  `${START}
// A chain: every link runs after the one before it
const chain = Array.from({ length: 34 }, () => ({ x: innerWidth / 2, y: innerHeight / 2 }));
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let to = null, t = 0;
addEventListener("pointermove", (e) => { to = { x: e.clientX, y: e.clientY }; });
document.documentElement.addEventListener("pointerleave", () => { to = null; });
(function frame() {
  if (!still) t += 0.02;
  const goal = to || { x: innerWidth * (0.5 + 0.36 * Math.sin(t * 1.1)), y: innerHeight * (0.5 + 0.3 * Math.cos(t * 1.7)) };
  chain.forEach((c, i) => {
    const next = i ? chain[i - 1] : goal;
    c.x += (next.x - c.x) * (i ? 0.42 : 0.24);
    c.y += (next.y - c.y) * (i ? 0.42 : 0.24);
  });
  g.clearRect(0, 0, innerWidth, innerHeight);
  g.fillStyle = "#fff";
  // Both edges of the band: out to one side of the chain, and back along the other. Thin at the ends.
  const edges = [[], []];
  for (let i = 1; i < chain.length - 1; i++) {
    const a = chain[i - 1], b = chain[i], c = chain[i + 1], k = i / chain.length;
    const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy) || 1;
    const wide = 15 * Math.sin(k * Math.PI) ** 0.7 * (0.35 + 0.65 * Math.abs(Math.sin(k * 5 + t * 2.4))); // it turns as it goes
    edges[0].push([b.x - (dy / d) * wide, b.y + (dx / d) * wide]);
    edges[1].unshift([b.x + (dy / d) * wide, b.y - (dx / d) * wide]);
  }
  g.beginPath();
  g.moveTo(chain[0].x, chain[0].y);
  for (const [x, y] of edges[0]) g.lineTo(x, y);
  g.lineTo(chain.at(-1).x, chain.at(-1).y);
  for (const [x, y] of edges[1]) g.lineTo(x, y);
  g.closePath();
  g.fill();
  requestAnimationFrame(frame);
})();
`,
);

export const AIM = page(
  "Target",
  `${ROOM}
body { cursor: none; display: flex; flex-wrap: wrap; gap: 14px; align-content: center; justify-content: center; }
button { padding: 14px 22px; border: 0; border-radius: 6px; background: #1b1b1b; color: #fff; font: 600 16px system-ui, sans-serif; cursor: none; }
/* Four corners. Alone they turn; over a button they take hold of it. */
.aim { position: fixed; left: 0; top: 0; pointer-events: none; will-change: transform, width, height; }
.aim i { position: absolute; width: 13px; height: 13px; border: solid #fff; border-width: 3px 0 0 3px; }
.aim i:nth-child(2) { right: 0; rotate: 90deg; }
.aim i:nth-child(3) { right: 0; bottom: 0; rotate: 180deg; }
.aim i:nth-child(4) { bottom: 0; rotate: 270deg; }
.aim::after { content: ""; position: absolute; inset: calc(50% - 2px); width: 4px; height: 4px; border-radius: 50%; background: #fff; }
.aim[data-on]::after { opacity: 0; }
`,
  `<button>Portfolio</button><button>Shop</button><button>Say hello</button><button>Nothing here</button>\n<div class="aim"><i></i><i></i><i></i><i></i></div>`,
  `
const aim = document.querySelector(".aim");
const now = { x: innerWidth / 2, y: innerHeight / 2, w: 44, h: 44, a: 0 };
let mouse = { x: now.x, y: now.y + 90 }, on = null;
addEventListener("pointermove", (e) => {
  mouse = { x: e.clientX, y: e.clientY };
  on = document.elementFromPoint(e.clientX, e.clientY)?.closest("button") || null;
  aim.toggleAttribute("data-on", !!on);
});
(function frame() {
  const r = on?.getBoundingClientRect();
  const to = r ? { x: r.x + r.width / 2 + (mouse.x - r.x - r.width / 2) * 0.12, y: r.y + r.height / 2 + (mouse.y - r.y - r.height / 2) * 0.12, w: r.width + 16, h: r.height + 16 } : { ...mouse, w: 44, h: 44 };
  for (const k of ["x", "y", "w", "h"]) now[k] += (to[k] - now[k]) * 0.24;
  // Back to upright by the shortest way when it holds something
  now.a = r ? now.a + (Math.round(now.a / 90) * 90 - now.a) * 0.24 : now.a + 1.1;
  aim.style.width = now.w + "px";
  aim.style.height = now.h + "px";
  aim.style.transform = "translate(" + (now.x - now.w / 2) + "px, " + (now.y - now.h / 2) + "px) rotate(" + now.a + "deg)";
  requestAnimationFrame(frame);
})();
`,
);
