import { without } from "../without";
import { ask } from "./ask";
import { readAnswer } from "./project";
import type { PictureRequest } from "./shared";
import { makeState, shelf, uid } from "./store";
import { say, tr } from "./i18n";

// The pictures of Kroak Code, kept as files in the browser.

export type Picture = { id: string; at: number; prompt: string; model: string; blob: Blob; /** The code of a drawing. */ svg?: string; seed?: number; w: number; h: number };
/** One being made. */
export type Making = { id: string; w: number; h: number; error?: string };

export const pictures = makeState<{ ready: boolean; list: Picture[]; making: Making[] }>({ ready: false, list: [], making: [] });
let loading: Promise<void> | null = null;
export const loadPictures = () =>
  (loading ??= shelf
    .all<Picture>("pictures")
    .catch(() => [] as Picture[])
    .then((list) => pictures.set((s) => ({ ready: true, list: [...s.list, ...list].sort((a, b) => b.at - a.at) }))));

const urls = new Map<string, string>();
/** The address of a kept picture, the same one every time. */
export function urlOf(p: Picture): string {
  let u = urls.get(p.id);
  if (!u) urls.set(p.id, (u = URL.createObjectURL(p.blob)));
  return u;
}

export function addPicture(p: Omit<Picture, "id" | "at">): Picture {
  const full = { ...p, id: uid(), at: Date.now() };
  pictures.set((s) => ({ list: [full, ...s.list] }));
  void shelf.put("pictures", full).catch(() => {});
  return full;
}
export function removePicture(id: string): () => void {
  const gone = pictures.get().list.find((p) => p.id === id);
  pictures.set((s) => ({ list: s.list.filter((p) => p.id !== id) }));
  void shelf.drop("pictures", id).catch(() => {});
  return () => {
    if (!gone) return;
    pictures.set((s) => ({ list: [...s.list, gone].sort((a, b) => b.at - a.at) }));
    void shelf.put("pictures", gone).catch(() => {});
  };
}
export const removeAllPictures = async () => {
  pictures.set({ list: [] });
  await shelf.clear("pictures");
};

async function sizeOf(blob: Blob): Promise<{ w: number; h: number }> {
  const img = new Image();
  const url = URL.createObjectURL(blob);
  try {
    img.src = url;
    await img.decode();
    return { w: img.naturalWidth || 1024, h: img.naturalHeight || 1024 };
  } catch {
    return { w: 1024, h: 1024 };
  } finally {
    URL.revokeObjectURL(url);
  }
}

const done = (id: string) => pictures.set((s) => ({ making: s.making.filter((m) => m.id !== id) }));
const failed = (id: string, error: string) => pictures.set((s) => ({ making: s.making.map((m) => (m.id === id ? { ...m, error } : m)) }));
export const dismiss = done;
const begin = (w: number, h: number) => {
  const id = uid();
  pictures.set((s) => ({ making: [{ id, w, h }, ...s.making] }));
  return id;
};

export async function makePhoto(req: PictureRequest, size: { w: number; h: number }) {
  const id = begin(size.w, size.h);
  const res = await fetch("/api/admin/code/picture", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req) }).catch(() => null);
  if (!res?.ok) return failed(id, say(((await res?.json().catch(() => null)) as { error?: string } | null)?.error ?? "Couldn’t reach the site."));
  const blob = await res.blob();
  done(id);
  addPicture({ prompt: req.prompt, model: req.model, blob, seed: req.seed, ...(await sizeOf(blob)) });
}

export async function makeDrawing(prompt: string, model: string, think: boolean, version = "") {
  const id = begin(1024, 1024);
  try {
    const out = await ask({ kind: "svg", model, think, effort: "medium", messages: [{ role: "user", content: version ? `${prompt}\n\n${version}` : prompt }] }, new AbortController().signal);
    const file = readAnswer(out.text).find((p) => p.kind === "file");
    const svg = (file?.kind === "file" ? file.text : (/<svg[\s\S]*<\/svg>/.exec(out.text)?.[0] ?? "")).trim();
    if (!/^(<\?xml[^>]*>\s*)?<svg[\s\S]*<\/svg>$/.test(svg)) throw new Error(tr("The model didn’t send a drawing. Try again or another model."));
    done(id);
    // Only ever shown as a picture (<img>), where an SVG can't run anything.
    const blob = new Blob([svg], { type: "image/svg+xml" });
    addPicture({ prompt, model: out.model, blob, svg, ...(await sizeOf(blob)) });
  } catch (e) {
    failed(id, e instanceof Error ? e.message : tr("It failed."));
  }
}

// ---------- what a drawing is as code ----------

const tidyUrl = (svg: string) => svg.replace(/\s+/g, " ").replace(/"/g, "'").replace(/%/g, "%25").replace(/#/g, "%23").replace(/</g, "%3C").replace(/>/g, "%3E");
export const asCss = (svg: string) => `background: url("data:image/svg+xml,${tidyUrl(svg)}") center / contain no-repeat;`;
export function asReact(svg: string): string {
  const jsx = without(svg, /<\?xml[^>]*>\s*|<!--[\s\S]*?-->/g)
    .replace(/\sclass=/g, " className=")
    .replace(/\s([a-z]+)[-:]([a-z]+)(?:-([a-z]+))?=/g, (all, a: string, b: string, c?: string) => (a === "aria" || a === "data" ? all : ` ${a}${b[0].toUpperCase()}${b.slice(1)}${c ? c[0].toUpperCase() + c.slice(1) : ""}=`))
    .replace(/\sstyle="([^"]*)"/g, (_a, css: string) => {
      const pairs = css.split(";").map((d) => d.split(":").map((x) => x.trim())).filter((d) => d.length === 2);
      return ` style={{ ${pairs.map(([k, v]) => `${k.replace(/-([a-z])/g, (_m, l: string) => l.toUpperCase())}: ${JSON.stringify(v)}`).join(", ")} }}`;
    })
    .replace(/<svg\b/, "<svg {...props}");
  return `export function Drawing(props) {\n  return (\n${jsx.split("\n").map((l) => `    ${l}`).join("\n")}\n  );\n}\n`;
}

// ---------- effects ----------

export const LOOKS = [
  { id: "none", name: "As it is", amount: false },
  { id: "mono", name: "Black and white", amount: true },
  { id: "dots", name: "Halftone", amount: true },
  { id: "dither", name: "Dither", amount: true },
  { id: "pixels", name: "Pixels", amount: true },
  { id: "lines", name: "Engraved", amount: true },
  { id: "grain", name: "Grain", amount: true },
  { id: "glass", name: "Fluted glass", amount: true },
  { id: "invert", name: "Inside out", amount: false },
] as const;
export type Look = (typeof LOOKS)[number]["id"];

const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];

/** Draws `img` onto `out` with a look. `amount` is 0 to 100. */
export function paint(out: HTMLCanvasElement, img: CanvasImageSource & { width: number; height: number }, look: Look, amount: number, side = 1400) {
  const k = Math.min(1, side / Math.max(img.width, img.height));
  const w = (out.width = Math.max(1, Math.round(img.width * k)));
  const h = (out.height = Math.max(1, Math.round(img.height * k)));
  const g = out.getContext("2d", { willReadFrequently: true });
  if (!g) return;
  const a = amount / 100;
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, w, h);
  if (look === "none") return;
  if (look === "pixels") {
    const size = Math.max(2, Math.round(2 + (a * Math.min(w, h)) / 14));
    const small = document.createElement("canvas");
    small.width = Math.max(1, Math.round(w / size));
    small.height = Math.max(1, Math.round(h / size));
    small.getContext("2d")!.drawImage(img, 0, 0, small.width, small.height);
    g.imageSmoothingEnabled = false;
    g.drawImage(small, 0, 0, w, h);
    return;
  }
  if (look === "glass") {
    // Vertical ribs, each a lens: what is behind is squeezed towards its middle.
    const rib = Math.max(8, Math.round(w * (0.015 + a * 0.06)));
    const from = document.createElement("canvas");
    from.width = w;
    from.height = h;
    from.getContext("2d")!.drawImage(out, 0, 0);
    for (let x = 0; x < w; x++) {
      const t = ((x % rib) / rib) * 2 - 1;
      const sx = Math.min(w - 1, Math.max(0, x + t * Math.abs(t) * rib * 1.1));
      g.drawImage(from, sx, 0, 1, h, x, 0, 1, h);
    }
    const light = g.createLinearGradient(0, 0, rib, 0);
    light.addColorStop(0, "rgb(255 255 255 / 0.22)");
    light.addColorStop(0.3, "rgb(255 255 255 / 0)");
    light.addColorStop(1, "rgb(0 0 0 / 0.24)");
    for (let x = 0; x < w; x += rib) {
      g.setTransform(1, 0, 0, 1, x, 0);
      g.fillStyle = light;
      g.fillRect(0, 0, rib, h);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    return;
  }
  const data = g.getImageData(0, 0, w, h);
  const d = data.data;
  const lum = (i: number) => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
  if (look === "invert") for (let i = 0; i < d.length; i += 4) for (let c = i; c < i + 3; c++) d[c] = 255 - d[c];
  if (look === "mono")
    for (let i = 0; i < d.length; i += 4) {
      // More of it is more contrast.
      const v = lum(i);
      d[i] = d[i + 1] = d[i + 2] = 255 * Math.min(1, Math.max(0, (v - 0.5) * (1 + a * 2.4) + 0.5));
    }
  if (look === "grain")
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 150 * a;
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n;
    }
  if (look === "dither") {
    const size = 1 + Math.round(a * 6);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const cx = Math.floor(x / size);
        const cy = Math.floor(y / size);
        const from = (Math.min(h - 1, cy * size) * w + Math.min(w - 1, cx * size)) * 4;
        // The cell's first pixel is overwritten first, so its light is kept in the alpha that nobody else uses.
        const i = (y * w + x) * 4;
        const v = x % size || y % size ? d[from] : lum(from) > (BAYER[(cy % 8) * 8 + (cx % 8)] + 0.5) / 64 ? 255 : 0;
        d[i] = d[i + 1] = d[i + 2] = v;
      }
  }
  if (look === "dots" || look === "lines") {
    const step = Math.max(4, Math.round(4 + a * 22));
    const light = new Float32Array(Math.ceil(w / step) * Math.ceil(h / step));
    const cols = Math.ceil(w / step);
    for (let y = 0; y < h; y += step)
      for (let x = 0; x < w; x += step) {
        let sum = 0;
        let n = 0;
        for (let v = y; v < Math.min(h, y + step); v += 2) for (let u = x; u < Math.min(w, x + step); u += 2, n++) sum += lum((v * w + u) * 4);
        light[(y / step) * cols + x / step] = sum / Math.max(1, n);
      }
    g.fillStyle = "#000";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#fff";
    for (let y = 0; y < h; y += step)
      for (let x = 0; x < w; x += step) {
        const v = light[(y / step) * cols + x / step];
        if (look === "dots") {
          const r = Math.sqrt(v) * step * 0.56;
          if (r < 0.4) continue;
          g.beginPath();
          g.arc(x + step / 2, y + step / 2, r, 0, 7);
          g.fill();
        } else g.fillRect(x, y + (step * (1 - v)) / 2, step, step * v);
      }
    return;
  }
  g.putImageData(data, 0, 0);
}
export const toBlob = (c: HTMLCanvasElement, type = "image/png") => new Promise<Blob | null>((r) => c.toBlob(r, type, 0.92));
