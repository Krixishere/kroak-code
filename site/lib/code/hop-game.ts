// Frog hop: hold to gather strength, let go to jump to the next lily pad. Everything is drawn here, in the dots and the
// black and white of the page around it; green is only for what earns more.

type Pad = { x: number; w: number; /** It slides to and fro by this much. */ slide: number; phase: number; /** How deep it sits in the water, and how fast that changes. */ dip: number; fall: number; flower: boolean; notch: number };
type Bug = { x: number; y: number; phase: number; caught: boolean };
type Bit = { x: number; y: number; vx: number; vy: number; r: number; green: boolean; life: number };
type Say = { x: number; y: number; text: string; green: boolean; t: number };
type Ring = { x: number; t: number; big: number };
type Is = "sits" | "holds" | "flies" | "falls" | "over";

export type HopGame = { down: () => void; up: () => void; stop: () => void };
export type HopSays = { score: (n: number) => void; over: (n: number) => void; perfect: string };

const GREEN = "72 206 104";
const TAU = Math.PI * 2;
/** The shortest jump, and what a full hold adds to it. */
const NEAR = 30;
const FAR = 270;
/** Seconds in the air. */
const AIR = 0.5;
/** From this score on, some pads don't stay where they are. */
const SLIDES = 12;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export function hopGame(el: HTMLCanvasElement, says: HopSays, calm: boolean): HopGame {
  const ctx = el.getContext("2d")!;
  const font = getComputedStyle(el).fontFamily;
  let pads: Pad[];
  let bugs: Bug[];
  let bits: Bit[] = [];
  let words: Say[] = [];
  let rings: Ring[] = [];
  let is: Is = "sits";
  let on = 0;
  let score = 0;
  /** Jumps to the very middle, one after the other. */
  let row = 0;
  let x = 0;
  let y = 0;
  /** Where on its pad it sits. */
  let stand = 0;
  let from = 0;
  let to = 0;
  let fly = 0;
  /** How long it is held, and the strength that gives: up, and past the top down again. */
  let held = 0;
  let power = 0;
  let camera = 0;
  /** Pressed flat (above 0) or drawn out (below), on a spring. */
  let flat = 0;
  let flatV = 0;
  let tongue: { t: number; bug: Bug } | null = null;
  let sank = 0;
  let clock = 0;

  const next = (p: Pad): Pad => {
    const n = pads?.length ?? 1;
    const w = Math.max(36, 84 - score * 1.8);
    const slide = score >= SLIDES && Math.random() < 0.4 ? 16 + Math.random() * 14 : 0;
    const gap = 44 + slide + Math.random() * Math.min(120, 46 + score * 5);
    return { x: p.x + p.w / 2 + w / 2 + gap, w, slide, phase: Math.random() * TAU, dip: 0, fall: 0, flower: n > 2 && n % 6 === 0, notch: Math.random() < 0.5 ? 0.5 : 2.5 };
  };
  const grow = () => {
    while (pads.length < on + 7) {
      const last = pads[pads.length - 1];
      const p = next(last);
      pads.push(p);
      if (pads.length > 4 && Math.random() < 0.34) bugs.push({ x: (last.x + last.w / 2 + p.x - p.w / 2) / 2, y: 62 + Math.random() * 26, phase: Math.random() * TAU, caught: false });
    }
  };
  const reset = () => {
    pads = [{ x: 0, w: 92, slide: 0, phase: 0, dip: 0, fall: 0, flower: false, notch: 2.5 }];
    bugs = [];
    [bits, words, rings] = [[], [], []];
    [on, score, row, x, y, stand, camera, flat, flatV, sank] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    tongue = null;
    is = "sits";
    grow();
  };
  reset();

  const padX = (p: Pad) => p.x + (p.slide ? Math.sin(clock * 1.1 + p.phase) * p.slide : 0);
  const height = (reach: number) => 46 + reach * 0.26;
  const splash = (at: number, n: number, high: number, green = false) => {
    if (calm) return;
    for (let i = 0; i < n; i++) bits.push({ x: at + (Math.random() - 0.5) * 18, y: 2, vx: (Math.random() - 0.5) * 150, vy: high * (0.5 + Math.random() * 0.7), r: 1 + Math.random() * 2, green, life: 1 });
  };
  const add = (n: number, text: string, green: boolean) => {
    score += n;
    words.push({ x, y: y + 46, text, green, t: 0 });
    says.score(score);
  };

  // ---------- what happens ----------

  function land() {
    const at = pads.findIndex((p) => Math.abs(padX(p) - x) <= p.w / 2 + 5);
    if (at < 0) {
      is = "falls";
      splash(x, 16, 260);
      rings.push({ x, t: 0, big: 1 });
      return;
    }
    const p = pads[at];
    is = "sits";
    y = 0;
    stand = x - padX(p);
    p.fall += 95;
    flatV = 9;
    rings.push({ x: padX(p), t: 0, big: 0.6 });
    splash(x - p.w / 2, 3, 90);
    splash(x + p.w / 2, 3, 90);
    if (at === on) return;
    // The middle of a pad counts for more, and more again the time after.
    const middle = Math.abs(padX(p) - x) < 6.5;
    row = middle ? row + 1 : 0;
    const n = at - on + (middle ? row : 0) + (p.flower ? 3 : 0);
    on = at;
    if (middle) splash(x, 10, 190, true);
    add(n, middle ? `${says.perfect} +${n}` : `+${n}`, middle || p.flower);
    p.flower = false;
    grow();
  }

  function step(dt: number) {
    clock += dt;
    const sits = pads[on];
    if (is === "holds") {
      held += dt;
      const k = (held * 1.02) % 2;
      power = k < 1 ? k : 2 - k;
    }
    if (is === "sits" || is === "holds") x = padX(sits) + stand;
    if (is === "flies") {
      fly = Math.min(1, fly + dt / AIR);
      x = mix(from, to, fly);
      y = Math.sin(fly * Math.PI) * height(to - from);
      const bug = bugs.find((b) => !b.caught && Math.hypot(b.x - x, b.y - y - 14) < 34);
      if (bug) {
        bug.caught = true;
        tongue = { t: 0, bug };
        add(2, "+2", true);
      }
      if (fly === 1) land();
    }
    if (is === "falls") {
      sank += dt;
      y = -sank * 150;
      if (sank > 0.5) {
        is = "over";
        says.over(score);
      }
    } else if (is === "over") sank += dt;
    if (tongue && (tongue.t += dt / 0.2) >= 1) tongue = null;

    const want = is === "holds" ? power * 0.42 : 0;
    flatV += ((want - flat) * (is === "holds" ? 900 : 420) - flatV * (is === "holds" ? 60 : 17)) * dt;
    flat = clamp(flat + flatV * dt, -0.3, 0.5);
    for (const p of pads.slice(Math.max(0, on - 3))) {
      p.fall += (-p.dip * 210 - p.fall * 9) * dt;
      p.dip += p.fall * dt;
    }
    const see = is === "flies" ? mix(padX(sits), x, 0.6) : padX(sits);
    camera += (see - camera) * (1 - Math.exp(-dt * 5.5));
    for (const b of bits) {
      b.vy -= 620 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -3) b.life = 0;
    }
    bits = bits.filter((b) => b.life);
    for (const r of rings) r.t += dt;
    rings = rings.filter((r) => r.t < 1.5);
    for (const w of words) w.t += dt;
    words = words.filter((w) => w.t < 1.1);
  }

  // ---------- how it looks ----------

  const dot = (cx: number, cy: number, r: number) => {
    ctx.moveTo(cx + r, cy);
    ctx.arc(cx, cy, r, 0, TAU);
  };
  function moon(cx: number, cy: number, R: number) {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    // Lit from the upper left; the dots shrink into its shadow.
    for (let j = -R; j <= R; j += 5)
      for (let i = -R; i <= R; i += 5) {
        const d = Math.hypot(i, j) / R;
        if (d > 1) continue;
        const crater = Math.hypot(i - R * 0.25, j + R * 0.1) < R * 0.2 || Math.hypot(i + R * 0.35, j - R * 0.35) < R * 0.14 ? 0.55 : 1;
        const lit = clamp((-i * 0.62 - j * 0.5) / R + Math.sqrt(1 - d * d) * 0.72, 0.08, 1) * crater;
        dot(cx + i, cy + j, 2.1 * lit);
      }
    ctx.fill();
  }
  function reeds(left: number, right: number, water: number) {
    // Behind everything, slower than the pads.
    const shift = camera * 0.45;
    ctx.lineCap = "round";
    for (let n = Math.floor((left + shift) / 37) - 1; n * 37 - shift < right + 20; n++) {
      const seed = Math.abs(Math.sin(n * 91.7) * 43758.5) % 1;
      if (seed < 0.42) continue;
      const foot = n * 37 - shift + seed * 20;
      const tall = 34 + seed * 58;
      const sway = calm ? 0 : Math.sin(clock * 0.9 + n) * 3.5;
      ctx.strokeStyle = "#333";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(foot, water);
      ctx.quadraticCurveTo(foot, water - tall * 0.6, foot + sway, water - tall);
      ctx.moveTo(foot + 2, water);
      ctx.quadraticCurveTo(foot + 5, water - tall * 0.4, foot + 12 + sway, water - tall * 0.62);
      ctx.stroke();
      if (seed > 0.62) {
        ctx.strokeStyle = "#4a4a4a";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(foot + sway * 0.94, water - tall + 13);
        ctx.lineTo(foot + sway, water - tall + 3);
        ctx.stroke();
      }
    }
  }
  function pond(left: number, right: number, water: number, deep: number, moonX: number) {
    const gap = 9;
    const shift = ((camera % gap) + gap) % gap;
    const paint = (glow: boolean) => {
      ctx.beginPath();
      for (let j = water + 3, n = 0; j < water + deep; j += gap, n++)
        for (let i = Math.floor(left / gap) * gap - shift; i < right + gap; i += gap) {
          const world = i + camera;
          const k = (j - water) / deep;
          const under = Math.exp(-(((i - moonX) / (16 + n * 5)) ** 2));
          const shines = under * (0.6 + 0.4 * Math.sin(clock * 2.3 + n * 1.9 + i * 0.05)) > 0.34;
          if (shines !== glow) continue;
          let s = 0.75 + 0.75 * Math.max(0, Math.sin(world / 52 + clock * 0.8 + n * 0.6)) * (1 - k);
          for (const r of rings) {
            const d = Math.hypot(world - r.x, (j - water) * 2.6);
            s += clamp(1 - Math.abs(d - r.t * 120) / 14, 0, 1) * (1 - r.t / 1.5) * 1.7 * r.big;
          }
          dot(i, j, glow ? s + 0.55 : s);
        }
      ctx.fill();
    };
    ctx.fillStyle = "rgb(255 255 255 / 0.36)";
    paint(false);
    ctx.fillStyle = "rgb(255 255 255 / 0.85)";
    paint(true);
  }
  function pad(p: Pad, water: number) {
    const cx = padX(p) - camera;
    const cy = water + 4 + p.dip;
    const [rx, ry] = [p.w / 2, 5 + p.w * 0.06];
    // The side that faces us, then the leaf with its cut and its veins.
    ctx.fillStyle = "#7c7c7c";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 3, rx, ry, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.ellipse(cx, cy, rx, ry, 0, p.notch + 0.16, p.notch - 0.16 + TAU);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgb(0 0 0 / 0.2)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < 7; i++) {
      const a = p.notch + (i / 7) * TAU;
      ctx.moveTo(cx + Math.cos(a) * rx * 0.24, cy + Math.sin(a) * ry * 0.24);
      ctx.lineTo(cx + Math.cos(a) * rx * 0.8, cy + Math.sin(a) * ry * 0.8);
    }
    ctx.stroke();
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.ellipse(cx, cy, 4, 1.7, 0, 0, TAU);
    ctx.fill();
    if (p.flower) {
      const fx = cx + rx * 0.5;
      ctx.strokeStyle = "#000";
      ctx.fillStyle = `rgb(${GREEN})`;
      for (const a of [-1.1, 1.1, -0.55, 0.55, 0]) {
        ctx.beginPath();
        ctx.ellipse(fx + Math.sin(a) * 6, cy - 3 - Math.cos(a) * 6, 3.4, 7.5, a, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
    }
  }
  /** Lines with round ends, on a black edge that sets them off from the body behind them. */
  function limb(points: number[][], wide: number) {
    for (const [colour, w] of [["#000", wide + 2.6], ["#fff", wide]] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = w;
      ctx.beginPath();
      points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.stroke();
    }
  }
  const between = (a: number[][], b: number[][], k: number) => a.map(([px, py], i) => [mix(px, b[i][0], k), mix(py, b[i][1], k)]);
  /** Seen from the side, its feet at 0, looking to the right. `air`: legs drawn out behind it. */
  function frog(fx: number, fy: number, air: number, tilt: number, eyesOnly = false) {
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(tilt);
    ctx.scale(1 + flat * 0.7, 1 - flat);
    ctx.lineCap = ctx.lineJoin = "round";
    if (!eyesOnly) {
      // The legs on the far side
      limb(between([[-6, -8], [1, -7], [-6, -2], [3, -1.5]], [[-6, -10], [-13, -9], [-20, -3], [-28, -5]], air), 4);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.ellipse(-2, -11, 14, 9, -0.42, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(8.5, -16.5, 9.5, 7.6, -0.12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#c9c9c9";
      ctx.beginPath();
      dot(-6, -16, 1.8);
      dot(-1, -19, 1.4);
      dot(-9, -11.6, 1.2);
      ctx.fill();
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (tongue) ctx.ellipse(14, -14, 3, 3.4, 0, 0, TAU);
      else {
        ctx.moveTo(17.2, -15.6);
        ctx.quadraticCurveTo(13, -11.6, 6.5, -13);
      }
      ctx.stroke();
      limb(between([[4, -9], [8, -4], [7, -1], [12, -1]], [[5, -11], [12, -9], [17, -7], [22, -8]], air), 3.4);
      limb(between([[-9, -7], [0, -9], [-9, -2.4], [3, -1]], [[-9, -10], [-17, -8], [-25, -2], [-34, -3]], air), 5);
    }
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    dot(8, -23, 5);
    ctx.fill();
    const shut = !eyesOnly && is === "sits" && clock % 3.4 < 0.13;
    ctx.fillStyle = "#000";
    if (shut) ctx.fillRect(5, -23.6, 6.4, 1.6);
    else {
      ctx.beginPath();
      dot(9.2 + power * (is === "holds" ? 1 : 0), -23.2, 2.7);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      dot(10.1, -24.2, 0.9);
      ctx.fill();
    }
    ctx.restore();
  }

  function draw() {
    const k = devicePixelRatio || 1;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;
    if (el.width !== Math.round(w * k) || el.height !== Math.round(h * k)) Object.assign(el, { width: Math.round(w * k), height: Math.round(h * k) });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, el.width, el.height);
    /** The pond is as large as the room it gets. */
    const z = clamp(Math.min(w / 430, h / 290), 0.72, 1.9);
    const [W, H] = [w / z, h / z];
    const first = Math.min(104, W * 0.26);
    ctx.setTransform(k * z, 0, 0, k * z, first * k * z, 0);
    const [left, right] = [-first, W - first];
    const water = H * 0.68;
    const moonX = right - 62 - camera * 0.012;

    ctx.fillStyle = "#fff";
    for (let i = 0; i < 26; i++) {
      const [a, b] = [Math.abs(Math.sin(i * 12.9) * 43758.5) % 1, Math.abs(Math.sin(i * 78.2) * 12543.1) % 1];
      const sx = left + ((((a * (W + 40) - camera * 0.03) % (W + 40)) + W + 40) % (W + 40));
      ctx.globalAlpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(clock * (0.6 + b) + i));
      ctx.beginPath();
      dot(sx, 8 + b * water * 0.55, 0.7 + b * 0.6);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    moon(moonX, Math.min(58, water * 0.36), 27);
    reeds(left, right, water);
    pond(left, right, water, H - water, moonX);
    for (const p of pads) {
      const at = padX(p) - camera;
      if (at > left - p.w && at < right + p.w) pad(p, water);
    }

    for (const b of bugs) {
      if (b.caught) continue;
      const bx = b.x - camera + Math.sin(clock * 2.1 + b.phase) * 6;
      const by = water - b.y + Math.sin(clock * 3.3 + b.phase) * 4;
      if (bx < left - 20 || bx > right + 20) continue;
      const beat = calm ? 0.7 : Math.abs(Math.sin(clock * 26));
      ctx.fillStyle = `rgb(${GREEN} / 0.16)`;
      ctx.beginPath();
      dot(bx, by, 11);
      ctx.fill();
      ctx.fillStyle = "rgb(255 255 255 / 0.75)";
      ctx.beginPath();
      ctx.ellipse(bx - 2.6, by - 3, 1.5 + beat, 4, -0.7, 0, TAU);
      ctx.ellipse(bx + 2.6, by - 3, 1.5 + beat, 4, 0.7, 0, TAU);
      ctx.fill();
      ctx.fillStyle = `rgb(${GREEN})`;
      ctx.beginPath();
      dot(bx, by, 2.7);
      ctx.fill();
    }

    const fx = x - camera;
    if (is === "holds") {
      // The way it would go, fading before it says where it ends.
      const reach = NEAR + power * FAR;
      ctx.fillStyle = "#fff";
      for (let i = 1; i < 10; i++) {
        const t = i * 0.062;
        ctx.globalAlpha = 0.9 * (1 - i / 10);
        ctx.beginPath();
        dot(fx + reach * t, water - 12 - Math.sin(t * Math.PI) * height(reach), 2.1);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (is === "over") {
      // It is fine: two eyes look out of the water where it went in.
      const up = calm ? 1 : clamp((sank - 0.7) * 2.4, 0, 1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, 0, W, water + 8);
      ctx.clip();
      frog(fx - 8, water + 8 + 30 - up * 16 + Math.sin(clock * 1.6) * 1.2, 0, 0, true);
      frog(fx + 4, water + 8 + 30 - up * 16 + Math.sin(clock * 1.6) * 1.2, 0, 0, true);
      ctx.restore();
    } else {
      ctx.save();
      if (is === "falls") {
        ctx.beginPath();
        ctx.rect(left, 0, W, water + 6);
        ctx.clip();
      }
      const air = is === "flies" ? clamp(Math.sin(fly * Math.PI) * 1.8, 0, 1) : is === "falls" ? 0.6 : 0;
      const tilt = is === "flies" ? mix(-0.42, 0.36, fly) * air : is === "falls" ? 0.7 : 0;
      const low = is === "sits" || is === "holds" ? pads[on].dip : 0;
      if (is === "flies") {
        ctx.fillStyle = "rgb(0 0 0 / 0.5)";
        ctx.beginPath();
        ctx.ellipse(fx, water + 5, 14 - y * 0.05, 2.6, 0, 0, TAU);
        ctx.fill();
      }
      frog(fx, water + 3 + low - y, air, tilt);
      if (tongue) {
        const out = Math.sin(Math.min(1, tongue.t) * Math.PI);
        const [mx, my] = [fx + 14, water - y - 12];
        ctx.strokeStyle = `rgb(${GREEN})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mix(mx, tongue.bug.x - camera, out), mix(my, water - tongue.bug.y, out));
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const b of bits) {
      ctx.fillStyle = b.green ? `rgb(${GREEN})` : "#fff";
      ctx.beginPath();
      dot(b.x - camera, water - b.y, b.r);
      ctx.fill();
    }
    ctx.textAlign = "center";
    for (const s of words) {
      ctx.globalAlpha = clamp((1.1 - s.t) * 2.4, 0, 1);
      ctx.fillStyle = s.green ? `rgb(${GREEN})` : "#fff";
      ctx.font = `650 ${s.green ? 17 : 15}px ${font}`;
      ctx.fillText(s.text, s.x - camera, water - s.y - (calm ? 14 : 26 * (1 - Math.exp(-s.t * 5))));
    }
    ctx.globalAlpha = 1;
  }

  let last = performance.now();
  let raf = requestAnimationFrame(function frame(now) {
    // In small even steps, so that the springs behave on a slow screen too.
    let dt = Math.min(0.06, (now - last) / 1000);
    last = now;
    for (; dt > 0; dt -= 1 / 120) step(Math.min(dt, 1 / 120));
    draw();
    raf = requestAnimationFrame(frame);
  });

  return {
    down() {
      if (is === "over") {
        if (sank < 0.75) return;
        reset();
        says.score(0);
      } else if (is === "sits") {
        is = "holds";
        held = power = 0;
      }
    },
    up() {
      if (is !== "holds") return;
      is = "flies";
      from = x;
      to = x + NEAR + power * FAR;
      fly = 0;
      flatV = -7;
      pads[on].fall += 60;
    },
    stop: () => cancelAnimationFrame(raf),
  };
}
