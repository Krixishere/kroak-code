"use client";

import { isPath, LIMIT, type CodeFile, type Shot } from "@/lib/code/shared";

const TEXT = /\.(html?|css|scss|less|m?[jt]sx?|cjs|json|jsonc|md|txt|svg|xml|csv|ya?ml|toml|lua|luau|py|rb|go|rs|java|kt|c|h|cpp|cs|php|sh|sql|vue|svelte|env\.example|gitignore)$/i;
export const safeName = (n: string) => n.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/Ł/g, "L").replace(/[^\w@()[\]. -]+/g, "-").replace(/^(-|\.(?=\.|$))+/, "").slice(0, 80) || "file";

/** A picture small enough to live among the files: at most `side` on its long edge, as WebP. */
export async function shrink(blob: Blob, side = 1280): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(blob);
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return c.toDataURL("image/webp", 0.86);
  } catch {
    return null;
  }
}
/** The same picture as a model is shown it: a JPEG on white, small enough for a few of them to go along with one question. */
export async function shotOf(file: CodeFile, most = LIMIT.picturesText / LIMIT.pictures): Promise<Shot | null> {
  try {
    const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(file.text.slice(file.text.indexOf(",") + 1)), (ch) => ch.charCodeAt(0))]));
    const c = document.createElement("canvas");
    const g = c.getContext("2d")!;
    for (const [side, quality] of [[1280, 0.82], [1280, 0.65], [1024, 0.6], [800, 0.5]] as const) {
      const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
      c.width = Math.max(1, Math.round(bmp.width * k));
      c.height = Math.max(1, Math.round(bmp.height * k));
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(bmp, 0, 0, c.width, c.height);
      const src = c.toDataURL("image/jpeg", quality);
      if (src.length <= most) return { src, w: c.width, h: c.height, of: "yours", path: file.path };
    }
  } catch {
    /* it stays a file of the project */
  }
  return null;
}
/** Browsers that can't write WebP hand back a PNG: the name has to say the same. */
export const pictureFile = (name: string, address: string): CodeFile => ({ path: `${safeName(name).replace(/\.[a-z0-9]+$/i, "")}.${address.startsWith("data:image/webp") ? "webp" : "png"}`, text: address });

/** Files from the computer, as files of a project. What is neither text nor a picture is named in `bad`. */
export async function readFiles(list: File[]): Promise<{ files: CodeFile[]; bad: string[] }> {
  const files: CodeFile[] = [];
  const bad: string[] = [];
  for (const f of list) {
    const path = safeName(f.name);
    if ((TEXT.test(f.name) || f.type.startsWith("text/")) && f.size < 200_000 && isPath(path)) {
      files.push({ path, text: (await f.text()).replace(/\r\n/g, "\n") });
      continue;
    }
    const address = f.type.startsWith("image/") ? await shrink(f) : null;
    if (address) files.push(pictureFile(f.name, address));
    else bad.push(f.name);
  }
  return { files, bad };
}
