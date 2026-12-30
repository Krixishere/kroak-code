import { page, shader } from "./page";

export const AURORA = shader(
  "Northern lights",
  `
// Curtains: high up they fade slowly, at the lower edge at once
float v = 0.0;
for (int i = 0; i < 3; i++) {
  float k = float(i);
  float x = p.x * (0.7 + k * 0.25) + k * 3.1 + t * 0.06;
  float edge = -0.35 + 0.35 * k + 0.55 * (cloud(vec2(x, t * 0.12 + k)) - 0.5) + m.y * 0.08;
  float h = p.y - edge;
  float folds = 0.35 + 0.65 * noise(vec2(x * 9.0 + cloud(vec2(x * 2.0, t * 0.2)) * 5.0, t * 0.25));
  v += smoothstep(-0.03, 0.06, h) * exp(-max(h, 0.0) * 2.2) * folds * (0.75 - k * 0.18);
}
return v * 0.8;
`,
  0.6,
);

export const BEAMS = shader(
  "Beams",
  `
// Tall slats of light leaning over, each at a pace of its own
p = mat2(0.88, -0.47, 0.47, 0.88) * p;
float x = p.x * 3.2 + m.x * 0.15;
float id = floor(x), f = fract(x) - 0.5;
float wave = noise(vec2(id * 7.3, p.y * 0.55 - t * (0.25 + 0.3 * hash(vec2(id, 1.0)))));
float round = sqrt(max(0.0, 1.0 - f * f * 4.0));
float shine = pow(max(0.0, round * 0.8 + f * 0.7), 3.0);
return pow(wave, 2.2) * (0.25 * round + shine) * 1.15 + 0.012;
`,
  0.8,
);

export const SILK = shader(
  "Silk",
  `
// Cloth: waves that bend one another, lit from the side
vec2 q = p * 1.1 + m * 0.06;
float a = 0.0;
for (int i = 0; i < 4; i++) {
  float k = float(i) + 1.0;
  q += vec2(sin(q.y * 1.6 * k + t * 0.22 + a), cos(q.x * 1.3 * k - t * 0.17)) * 0.42 / k;
  a += 0.6;
}
float fold = sin(q.x * 3.0 + q.y * 4.2);
float sheen = pow(0.5 + 0.5 * fold, 3.0);
return 0.05 + sheen * 0.55 + pow(0.5 + 0.5 * sin(q.x * 3.0 + q.y * 4.2 + 0.7), 14.0) * 0.35;
`,
);

export const RAYS = shader(
  "Light from above",
  `
// Rays from a lamp over the page. It turns a little towards the pointer.
vec2 from = vec2(m.x * 0.25, 1.25);
vec2 d = p - from;
float turn = atan(d.x - m.x * 0.12 * d.y, -d.y);
float far = length(d);
float rays = 0.55 * noise(vec2(turn * 13.0, t * 0.35)) + 0.45 * noise(vec2(turn * 29.0 + 7.0, -t * 0.28));
float cone = smoothstep(1.05, 0.1, abs(turn));
return pow(rays, 1.7) * cone * exp(-far * 0.62) * 2.3 + exp(-far * far * 3.0) * 0.8;
`,
  0.7,
);

export const ORB = shader(
  "Orb",
  `
// A ring of light that never sits still. The pointer stirs it up.
float near = smoothstep(0.9, 0.0, length(m));
float r = length(p), a = atan(p.y, p.x);
float wild = 0.05 + 0.09 * near;
float edge = 0.62 + wild * (noise(vec2(cos(a), sin(a)) * 1.7 + t * 0.5) - 0.5) * 2.0;
float ring = exp(-abs(r - edge) * 26.0);
float inside = smoothstep(edge - 0.34, edge, r) * step(r, edge) * 0.32;
float outside = exp(-max(r - edge, 0.0) * 5.0) * step(edge, r) * 0.34;
float side = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(a + t * 0.7 + 1.2 * noise(vec2(a, t * 0.3))), 1.5);
return (ring + inside + outside) * side;
`,
);

export const THREADS = shader(
  "Threads",
  `
// Forty threads held together at both ends
float v = 0.0;
float wide = size.x / size.y;
float hold = 1.0 - pow(abs(p.x) / wide, 2.0);
for (int i = 0; i < 40; i++) {
  float k = float(i) / 40.0;
  float y = (noise(vec2(p.x * 1.1 + k * 0.9 + t * 0.12, k * 2.6 + t * 0.16)) - 0.5) * 1.7;
  y += sin(p.x * 2.0 + k * 3.0 + t * 0.4) * 0.12 + m.y * 0.25 * exp(-pow(p.x - m.x, 2.0) * 2.0);
  float d = abs(p.y - y * hold);
  v += (0.0022 / (d + 0.0016)) * (0.25 + 0.75 * k) * 0.42;
}
return min(1.0, v);
`,
);

export const BLOBS = shader(
  "Quicksilver",
  `
// Drops that pull at one another; the pointer is one of them
float f = 0.12 / (dot(p - m, p - m) + 0.012);
for (int i = 0; i < 7; i++) {
  float k = float(i);
  vec2 c = vec2(sin(t * (0.21 + 0.05 * k) + k * 2.1) * 1.1, cos(t * (0.27 + 0.04 * k) + k * 1.3) * 0.62);
  f += (0.05 + 0.016 * mod(k, 3.0)) / (dot(p - c, p - c) + 0.012);
}
float skin = smoothstep(0.94, 1.0, f);
float deep = clamp(1.0 / f, 0.0, 1.0);
// Bright rim, dark belly, like metal
return skin * (0.1 + 0.9 * pow(deep, 2.4)) + (1.0 - skin) * smoothstep(0.55, 1.0, f) * 0.06;
`,
);

export const CHROME = shader(
  "Liquid chrome",
  `
vec2 q = p * 0.9 + (p - m) * exp(-dot(p - m, p - m) * 3.0) * -0.35;
for (int i = 1; i < 7; i++) {
  float k = float(i);
  q.x += 0.55 / k * cos(k * 1.7 * q.y + t * 0.24);
  q.y += 0.55 / k * cos(k * 1.4 * q.x + t * 0.19);
}
float v = abs(sin(q.x + q.y * 1.3));
return pow(1.0 - v, 1.6) * 0.95 + pow(v, 12.0) * 0.4;
`,
);

export const BOLT = shader(
  "Lightning",
  `
// Strikes where the pointer is, and flickers softly
float top = (p.y + 1.0) * 0.5;
float x = m.x * (1.0 - top) + (cloud(vec2(p.y * 1.7, t * 1.6)) - 0.47) * 0.9;
float d = abs(p.x - x);
float bolt = 0.011 / (d + 0.002);
float x2 = x + (cloud(vec2(p.y * 4.0 + 9.0, t * 2.3)) - 0.47) * 1.1 * (1.0 - top);
float fork = 0.0035 / (abs(p.x - x2) + 0.002);
float glow = 0.05 / (d + 0.18);
float flicker = 0.8 + 0.2 * noise(vec2(t * 5.0, 1.0));
return min(1.0, (bolt + fork) * flicker + glow * 0.45);
`,
);

export const CONTOURS = shader(
  "Map lines",
  `
// A landscape that never was, drawn by its heights. The pointer is a hill.
float h = cloud(p * 1.15 + vec2(t * 0.035, t * 0.02)) * 1.7 + exp(-dot(p - m, p - m) * 5.0) * 0.32;
float lines = h * 13.0;
float d = abs(fract(lines) - 0.5) * 2.0;
float slope = length(vec2(cloud((p + vec2(0.004, 0.0)) * 1.15 + vec2(t * 0.035, t * 0.02)) - cloud((p - vec2(0.004, 0.0)) * 1.15 + vec2(t * 0.035, t * 0.02)), cloud((p + vec2(0.0, 0.004)) * 1.15 + vec2(t * 0.035, t * 0.02)) - cloud((p - vec2(0.0, 0.004)) * 1.15 + vec2(t * 0.035, t * 0.02)))) / 0.008 * 1.7 + 0.12;
float thick = 26.0 * slope * 3.0 / size.y;
float every = mod(floor(lines), 4.0) < 0.5 ? 0.95 : 0.34;
return smoothstep(1.0 - thick * 1.5, 1.0 - thick * 0.5, d) * every;
`,
);

const CANVAS = `
body { margin: 0; height: 100vh; background: #000; overflow: hidden; }
canvas { display: block; width: 100%; height: 100%; }
`;
/** The first lines of everything that is drawn on a canvas. */
const START = `
const canvas = document.querySelector("canvas");
const g = canvas.getContext("2d");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const sharp = Math.min(2, devicePixelRatio);
let W, H;
`;
const RUN = `
function fit() {
  W = innerWidth;
  H = innerHeight;
  canvas.width = W * sharp;
  canvas.height = H * sharp;
  g.setTransform(sharp, 0, 0, sharp, 0, 0);
  start();
  if (still) draw(0);
}
let last = 0;
function tick(now) {
  draw(Math.min(0.05, (now - last) / 1000)); // seconds since the last frame
  last = now;
  requestAnimationFrame(tick);
}
addEventListener("resize", fit);
fit();
if (!still) requestAnimationFrame(tick);
`;

export const GALAXY = page(
  "Star field",
  CANVAS,
  `<canvas></canvas>`,
  `${START}
// Stars in three depths. The near ones move more when the pointer moves.
let stars = [], look = { x: 0, y: 0 }, to = { x: 0, y: 0 }, t = 4;
addEventListener("pointermove", (e) => { to = { x: e.clientX / W - 0.5, y: e.clientY / H - 0.5 }; });

function start() {
  stars = Array.from({ length: Math.min(700, (W * H) / 1100) }, () => {
    const near = Math.random() ** 3;
    return { x: Math.random() * W, y: Math.random() * H, near, size: 0.5 + near * 1.6, phase: Math.random() * 6.28, pace: 0.4 + Math.random() * 1.8 };
  });
}
function draw(dt) {
  t += dt;
  look.x += (to.x - look.x) * 0.05;
  look.y += (to.y - look.y) * 0.05;
  g.clearRect(0, 0, W, H);
  g.fillStyle = g.strokeStyle = "#fff";
  for (const s of stars) {
    const x = (((s.x - t * (3 + s.near * 14) - look.x * s.near * 160) % W) + W) % W;
    const y = (((s.y - look.y * s.near * 160) % H) + H) % H;
    const glow = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * s.pace + s.phase)) ** 2;
    g.globalAlpha = glow * (0.35 + 0.65 * s.near);
    g.beginPath();
    g.arc(x, y, s.size, 0, 6.29);
    g.fill();
    // The nearest have a cross of light
    if (s.near > 0.72) {
      const long = s.size * 5 * glow;
      g.lineWidth = 0.7;
      g.globalAlpha *= 0.7;
      g.beginPath();
      g.moveTo(x - long, y); g.lineTo(x + long, y);
      g.moveTo(x, y - long); g.lineTo(x, y + long);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
}
${RUN}`,
);

export const SPEED = page(
  "Light speed",
  CANVAS + `body { cursor: pointer; }\np { position: fixed; inset: auto 0 18px; margin: 0; text-align: center; color: #8c8c8c; font: 14px system-ui, sans-serif; pointer-events: none; }\n`,
  `<canvas></canvas>\n<p>Hold to go faster</p>`,
  `${START}
let stars = [], speed = 0.25, goal = 0.25;
addEventListener("pointerdown", () => { goal = 2.4; });
for (const e of ["pointerup", "pointercancel", "blur"]) addEventListener(e, () => { goal = 0.25; });

const fresh = (z) => ({ a: Math.random() * 6.28, r: 0.12 + Math.random() * 1.3, z });
function start() {
  stars = Array.from({ length: 420 }, () => fresh(0.05 + Math.random() * 0.95));
}
function draw(dt) {
  speed += (goal - speed) * Math.min(1, dt * (goal > speed ? 1.6 : 3));
  g.fillStyle = "#000";
  g.fillRect(0, 0, W, H);
  const far = Math.hypot(W, H) * 0.09;
  g.strokeStyle = "#fff";
  g.lineCap = "round";
  for (const s of stars) {
    const tail = Math.min(1.2, s.z + 0.012 + speed * 0.085); // where it was a moment ago
    s.z -= speed * dt * 0.55;
    if (s.z < 0.03) Object.assign(s, fresh(1));
    const c = Math.cos(s.a) * s.r * far, d = Math.sin(s.a) * s.r * far;
    g.globalAlpha = Math.min(1, (1 - s.z) * 1.5);
    g.lineWidth = Math.min(3.2, 0.22 / s.z);
    g.beginPath();
    g.moveTo(W / 2 + c / tail, H / 2 + d / tail);
    g.lineTo(W / 2 + c / s.z, H / 2 + d / s.z);
    g.stroke();
  }
  g.globalAlpha = 1;
}
${RUN}`,
);

export const NET = page(
  "Net of points",
  CANVAS,
  `<canvas></canvas>`,
  `${START}
const REACH = 118; // how far apart two points still hold on to each other
let points = [];
const mouse = { x: -999, y: -999 };
addEventListener("pointermove", (e) => Object.assign(mouse, { x: e.clientX, y: e.clientY }));
document.documentElement.addEventListener("pointerleave", () => Object.assign(mouse, { x: -999, y: -999 }));

function start() {
  points = Array.from({ length: Math.min(130, (W * H) / 5200) }, () => {
    const a = Math.random() * 6.28, v = 8 + Math.random() * 18;
    return { x: Math.random() * W, y: Math.random() * H, vx: Math.cos(a) * v, vy: Math.sin(a) * v };
  });
}
function line(a, b, reach) {
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  if (d > reach) return;
  g.globalAlpha = (1 - d / reach) * 0.65;
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(b.x, b.y);
  g.stroke();
}
function draw(dt) {
  g.clearRect(0, 0, W, H);
  g.strokeStyle = g.fillStyle = "#fff";
  points.forEach((p, i) => {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.x < 0 || p.x > W) p.vx *= -1;
    if (p.y < 0 || p.y > H) p.vy *= -1;
    p.x = Math.min(W, Math.max(0, p.x));
    p.y = Math.min(H, Math.max(0, p.y));
    for (let j = i + 1; j < points.length; j++) line(p, points[j], REACH);
    line(p, mouse, REACH * 1.5);
    g.globalAlpha = 1;
    g.fillRect(p.x - 1.25, p.y - 1.25, 2.5, 2.5);
  });
}
${RUN}`,
);

export const SQUARES = page(
  "Squares",
  CANVAS,
  `<canvas></canvas>`,
  `${START}
const SIDE = 44;
let t = 0;
const lit = new Map(); // which squares the pointer has been in, and how bright they still are
const mouse = { x: -999, y: -999 };
addEventListener("pointermove", (e) => Object.assign(mouse, { x: e.clientX, y: e.clientY }));

function start() {}
function draw(dt) {
  t += dt;
  const shift = (t * 14) % SIDE, col = Math.floor((t * 14) / SIDE);
  g.clearRect(0, 0, W, H);
  // The grid slides away under the pointer, so a square is known by its number, not by its place
  const under = Math.floor((mouse.x + shift) / SIDE) + col + "," + Math.floor((mouse.y + shift) / SIDE + col);
  lit.set(under, 1);
  for (let y = -1; y * SIDE < H + SIDE; y++) for (let x = -1; x * SIDE < W + SIDE; x++) {
    const px = x * SIDE - shift, py = y * SIDE - shift;
    const key = x + col + "," + (y + col);
    const bright = lit.get(key) || 0;
    if (bright > 0.01) {
      g.fillStyle = "rgb(255 255 255 / " + bright * 0.9 + ")";
      g.fillRect(px, py, SIDE, SIDE);
      lit.set(key, bright * Math.exp(-2.6 * dt));
    } else lit.delete(key);
    g.strokeStyle = "rgb(255 255 255 / 0.13)";
    g.strokeRect(px + 0.5, py + 0.5, SIDE, SIDE);
  }
  // Darker towards the edges
  const fade = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2);
  fade.addColorStop(0, "transparent");
  fade.addColorStop(1, "#000");
  g.fillStyle = fade;
  g.fillRect(0, 0, W, H);
}
${RUN}`,
);
