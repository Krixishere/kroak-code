/** Kropla, the site's glass: the maths of the lens and the springs. Browser only; nothing here knows about React. */
import { isSlow } from "./pace";
import { calm, getSettings, glassy, NATURAL } from "./settings";

export { calm, glassy };

/** How far the visitor turned the glass from the way it is drawn: towards water or towards ice, each 0 to 1. */
export const feel = () => {
  const { ice } = getSettings();
  return { melt: Math.max(0, (NATURAL - ice) / NATURAL), frost: Math.max(0, (ice - NATURAL) / (1 - NATURAL)) };
};

// ---------- springs ----------

/** A value that chases its target like a mass on a spring. Retarget it at any moment: it keeps its speed. */
export class Spring {
  v = 0;
  constructor(
    public x: number,
    /** How fast it gets there, in seconds. */
    private response = 0.35,
    /** 1 settles without a swing, less overshoots. */
    private damping = 1,
    public to = x,
    /** How close counts as there: pixels by default, a scale needs less. */
    private rest = 0.02,
  ) {}
  /** Moves on by dt seconds. False once it has come to rest. */
  step(dt: number): boolean {
    const w = (2 * Math.PI) / this.response;
    // Water swings on, ice doesn't swing at all.
    const { melt, frost } = feel();
    const damping = this.damping < 1 ? this.damping * (1 - 0.3 * melt) + (1 - this.damping) * frost : this.damping;
    // Small fixed steps: stable however long the frame took.
    for (let left = Math.min(dt, 0.064); left > 0; left -= 0.004) {
      const h = Math.min(left, 0.004);
      this.v += (w * w * (this.to - this.x) - 2 * damping * w * this.v) * h;
      this.x += this.v * h;
    }
    if (Math.abs(this.v) < this.rest * 4 && Math.abs(this.to - this.x) < this.rest) {
      this.x = this.to;
      this.v = 0;
      return false;
    }
    return true;
  }
  setResponse(seconds: number) {
    this.response = seconds;
  }
  /** Off to somewhere else, as fast as this from now on. */
  go(to: number, seconds = this.response) {
    this.to = to;
    this.response = seconds;
  }
  jump(x: number) {
    this.x = this.to = x;
    this.v = 0;
  }
}

/** Calls `frame(dt)` on every frame for as long as it returns true; `wake()` starts it again. */
export function loop(frame: (dt: number) => boolean) {
  let raf = 0;
  let last = 0;
  const tick = (now: number) => {
    const dt = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    raf = 0;
    if (frame(dt)) raf ||= requestAnimationFrame(tick); // the frame may have woken it itself
    else last = 0;
  };
  return {
    wake: () => {
      raf ||= requestAnimationFrame(tick);
    },
    stop: () => {
      cancelAnimationFrame(raf);
      raf = last = 0;
    },
  };
}

/** Past the end, follow less and less. */
export const rubber = (over: number, size: number, c = 0.55) => (over * size * c) / (size + c * Math.abs(over));

/** The click that ends a drag belongs to the drag, not to what is under the finger. */
export function swallowClick(el: HTMLElement) {
  const swallow = (c: MouseEvent) => {
    if (!c.isTrusted) return;
    c.preventDefault();
    c.stopPropagation();
  };
  // Not `once`: a click made by the drag itself may pass first.
  el.addEventListener("click", swallow, true);
  setTimeout(() => el.removeEventListener("click", swallow, true), 60);
}

/** The furthest a control can be pulled from its place, in px. */
const LEAN = 6;

/** Makes a control soft: it swells while pressed, leans a little after the finger and springs back. `rested`: it is
 *  back in its place. */
export function give(host: HTMLElement, rested?: () => void) {
  const x = new Spring(0, 0.32, 0.62);
  const y = new Spring(0, 0.32, 0.62);
  const s = new Spring(1, 0.3, 0.6, 1, 0.0005);
  let from: { x: number; y: number } | null = null;
  let soft = 1;
  /** Where its own stylesheet puts it: that stays, the give comes on top. */
  let own = { at: ["0px", "0px"], size: 1 };
  let away = false;
  const clear = () => {
    away = false;
    host.style.scale = host.style.translate = "";
  };
  const run = loop((dt) => {
    const go = [x.step(dt), y.step(dt), s.step(dt)].some(Boolean);
    if (!go && !from) {
      clear();
      rested?.();
      return false;
    }
    // Leaning one way stretches it that way. Both ways count at once, so turning from across to up never jumps.
    const ax = Math.abs(x.x) / 300;
    const ay = Math.abs(y.x) / 300;
    host.style.scale = `${(s.x + ax - ay / 2) * own.size} ${(s.x + ay - ax / 2) * own.size}`;
    host.style.translate = `calc(${own.at[0]} + ${x.x}px) calc(${own.at[1]} + ${y.x}px)`;
    return go;
  });
  return {
    press: (px: number, py: number) => {
      from = { x: px, y: py };
      if (!away) {
        const { translate, scale } = getComputedStyle(host);
        const [tx = "0px", ty = "0px"] = translate === "none" ? [] : translate.split(" ");
        own = { at: [tx, ty], size: scale === "none" ? 1 : parseFloat(scale) || 1 };
        away = true;
      }
      soft = 1 + 0.8 * feel().melt - 0.9 * feel().frost;
      s.to = 1 + Math.min(0.06, 7 / Math.max(60, host.offsetWidth)) * soft;
      run.wake();
    },
    /** `still`: something inside it is being dragged, so the control itself stays put. */
    pull: (px: number, py: number, still = false) => {
      if (!from) return;
      x.to = still ? 0 : rubber(px - from.x, LEAN * soft);
      y.to = still ? 0 : rubber(py - from.y, LEAN * soft);
      run.wake();
    },
    release: () => {
      if (!from) return;
      from = null;
      x.to = y.to = 0;
      s.to = 1;
      run.wake();
    },
    stop: () => {
      from = null;
      run.stop();
      clear();
    },
  };
}

// ---------- the lens ----------

/** Only Chromium runs an SVG filter over what lies behind an element. Others claim the syntax and draw nothing. */
export const bendable = () =>
  "userAgentData" in navigator &&
  ((navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands ?? []).some((b) => b.brand === "Chromium") &&
  CSS.supports("backdrop-filter", "url(#a)");

/** The visitor may have switched the glass off, and a slow device gets frosted panes instead (lib/pace). */
export const canBend = () => bendable() && glassy() && !(getSettings().lens === "adaptive" && isSlow());

/**
 * How far light is thrown sideways across the rounded rim, 0 (flat middle) to 1 (the very edge): Snell's law for
 * glass (n = 1.5) whose rim falls away like a squircle.
 */
const PROFILE = (() => {
  const n = 64;
  const raw = Array.from({ length: n }, (_, i) => {
    const t = Math.max(0.012, i / (n - 1)); // 0 at the edge, 1 where the rim ends
    const u = 1 - t;
    const height = Math.pow(1 - u ** 4, 0.25);
    const slope = (u ** 3) / Math.pow(1 - u ** 4, 0.75);
    const incoming = Math.atan(slope);
    const inside = Math.asin(Math.sin(incoming) / 1.5);
    return Math.tan(incoming - inside) * (height + 0.35);
  });
  const max = Math.max(...raw);
  return raw.map((x) => x / max);
})();

const maps = new Map<string, string>();

/**
 * The picture feDisplacementMap reads: red and green say where each pixel fetches its light from, for a box of
 * w × h with corners `r` and a rim `rim` wide. Grey is "straight through".
 * `swell` is how much of the way to the middle line the whole pane fetches from (0.2 of the way: 1.25 times larger),
 * as a share of the furthest throw per px.
 */
export function lensMap(w: number, h: number, r: number, rim: number, swell = 0): string {
  const key = `${w} ${h} ${r} ${rim} ${swell}`;
  const known = maps.get(key);
  if (known) return known;
  // Large panes at half size: the rim is smooth, nobody sees the difference.
  const k = w * h > 90_000 ? 0.5 : 1;
  const W = Math.max(2, Math.round(w * k));
  const H = Math.max(2, Math.round(h * k));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(W, H);
  const px = img.data;
  const hx = w / 2;
  const hy = h / 2;
  const rad = Math.min(r, hx, hy);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const cx = (x + 0.5) / k - hx;
      const cy = (y + 0.5) / k - hy;
      const qx = Math.abs(cx) - (hx - rad);
      const qy = Math.abs(cy) - (hy - rad);
      const corner = qx > 0 && qy > 0;
      const len = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const inset = rad - (corner ? len : Math.max(qx, qy)); // how far inside the edge
      let nx = 0;
      let ny = 0;
      if (inset < rim) {
        const m = PROFILE[Math.min(63, Math.max(0, Math.round((inset / rim) * 63)))];
        if (corner) {
          nx = (qx / len) * Math.sign(cx) * m;
          ny = (qy / len) * Math.sign(cy) * m;
        } else if (qx > qy) nx = Math.sign(cx) * m;
        else ny = Math.sign(cy) * m;
      }
      if (swell) {
        // Thick in the middle as well: everything behind it looks larger. Lengthways only the round ends do that.
        nx = Math.max(-1, Math.min(1, nx + Math.sign(cx) * Math.max(0, qx) * swell));
        ny = Math.max(-1, Math.min(1, ny + cy * swell));
      }
      // A thick rim gathers light from further in.
      px[i] = Math.round(127.5 - nx * 127.5);
      px[i + 1] = Math.round(127.5 - ny * 127.5);
      px[i + 2] = 128;
      px[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL();
  if (maps.size > 40) maps.delete(maps.keys().next().value!);
  maps.set(key, url);
  return url;
}

/** One hidden SVG holds every pane's filter. */
let defs: SVGSVGElement | null = null;
const SVG = "http://www.w3.org/2000/svg";
let count = 0;

export type Lens = { size: (w: number, h: number, r: number) => string; drop: () => void };

/** A filter of its own for one pane; `size` redraws it and returns the CSS value to use it. */
export function makeLens({ rim, bend, blur, zoom = 1, prism = 0 }: { rim: number; bend: number; blur: number; zoom?: number; prism?: number }): Lens {
  if (!defs) {
    defs = document.createElementNS(SVG, "svg");
    defs.setAttribute("aria-hidden", "true");
    defs.style.cssText = "position:absolute;width:0;height:0;pointer-events:none";
    document.body.appendChild(defs);
  }
  const root = defs;
  let filter: SVGFilterElement | null = null;
  return {
    size: (w, h, r) => {
      const id = `lens-${++count}`; // a new name each time, or the browser keeps the old picture
      const el = document.createElementNS(SVG, "filter");
      const edge = Math.min(rim, w / 2, h / 2);
      // Water is clear and throws light far, ice is white and hardly bends it. The map stays the same either way.
      const { melt, frost } = feel();
      // A held drop stays see-through even as ice: it is there to read what is under it.
      const fog = blur * (1 - 0.85 * melt) + (prism ? 1.2 : 9) * frost;
      const reach = bend * (1 + 0.9 * melt - 0.75 * frost);
      el.id = id;
      for (const [k, v] of Object.entries({ x: 0, y: 0, width: w, height: h, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" })) el.setAttribute(k, String(v));
      const from = `in="${fog ? "s" : "SourceGraphic"}" in2="m" xChannelSelector="R" yChannelSelector="G"`;
      // A prism throws blue further than red: each colour goes its own way and they are added up again.
      const throwIt = prism
        ? ["1 0 0 0 0 0 0 0 0 0 0 0 0 0 0", "0 0 0 0 0 0 1 0 0 0 0 0 0 0 0", "0 0 0 0 0 0 0 0 0 0 0 0 1 0 0"]
            .map((only, i) => `<feDisplacementMap ${from} scale="${reach * 2 * (1 + (i - 1) * prism)}"/><feColorMatrix values="${only} 0 0 0 1 0" result="c${i}"/>`)
            .join("") + `<feComposite in="c0" in2="c1" operator="arithmetic" k2="1" k3="1" result="c"/><feComposite in="c" in2="c2" operator="arithmetic" k2="1" k3="1" result="d"/>`
        : `<feDisplacementMap ${from} scale="${reach * 2}" result="d"/>`;
      el.innerHTML = `<feImage href="${lensMap(w, h, r, edge, (1 - 1 / zoom) / bend)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/>${fog ? `<feGaussianBlur in="SourceGraphic" stdDeviation="${fog}" result="s"/>` : ""}${throwIt}<feGaussianBlur in="d" stdDeviation="0.35"/>`;
      root.appendChild(el);
      filter?.remove();
      filter = el;
      return `url(#${id})`;
    },
    drop: () => filter?.remove(),
  };
}
