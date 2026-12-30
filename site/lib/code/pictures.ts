import { cloudflare } from "@/lib/cloudflare";
import type { PictureModel, PictureRequest } from "./shared";
import { RATIOS } from "./shared";

/** The part of Workers AI used here. Its own types know each model by name; this takes any of the list in shared.ts. */
type Runner = { run: (model: string, input: Record<string, unknown>) => Promise<unknown> };

export async function pictureService(): Promise<Runner | null> {
  try {
    const { env } = await cloudflare();
    return ((env as unknown as { AI?: Runner }).AI as Runner | undefined) ?? null;
  } catch {
    return null;
  }
}

const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** The models answer in four ways: base64 in an object, base64 alone, a stream, or bytes. */
async function bytesOf(out: unknown): Promise<Uint8Array<ArrayBuffer> | null> {
  if (typeof out === "string") return fromBase64(out);
  if (out instanceof ReadableStream) return new Uint8Array(await new Response(out).arrayBuffer());
  if (out instanceof ArrayBuffer) return new Uint8Array(out);
  if (out instanceof Uint8Array) return new Uint8Array(out);
  if (out instanceof Response) return new Uint8Array(await out.arrayBuffer());
  const image = (out as { image?: unknown } | null)?.image;
  return typeof image === "string" ? fromBase64(image) : null;
}

/** What the bytes are, by how they begin. Anything that isn't one of these pictures isn't passed on. */
export function pictureType(b: Uint8Array): string | null {
  const at = (i: number, ...v: number[]) => v.every((x, n) => b[i + n] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

export async function makePicture(ai: Runner, model: PictureModel, ask: PictureRequest): Promise<{ bytes: Uint8Array<ArrayBuffer>; type: string }> {
  const { w, h } = RATIOS.find((r) => r.id === ask.ratio) ?? RATIOS[0];
  let input: Record<string, unknown>;
  if (model.id.includes("flux-2")) {
    // FLUX.2 takes a form instead of JSON.
    const form = new FormData();
    form.append("prompt", ask.prompt);
    form.append("width", String(w));
    form.append("height", String(h));
    const packed = new Response(form);
    input = { multipart: { body: packed.body ?? undefined, contentType: packed.headers.get("content-type") ?? "multipart/form-data" } };
  } else {
    input = {
      prompt: ask.prompt,
      ...(model.size ? { width: w, height: h } : {}),
      ...(model.seed && ask.seed ? { seed: ask.seed } : {}),
      ...(model.negative && ask.negative ? { negative_prompt: ask.negative } : {}),
      ...(model.guidance && ask.guidance ? { guidance: ask.guidance } : {}),
      ...(model.steps && ask.steps ? (model.id.includes("schnell") ? { steps: ask.steps } : { num_steps: ask.steps }) : {}),
    };
  }
  const bytes = await bytesOf(await ai.run(model.id, input));
  const type = bytes && pictureType(bytes);
  if (!bytes || !type) throw new Error("The model didn’t send a picture back.");
  return { bytes, type };
}

/** Why there is no picture, for the owner: Cloudflare's message, with the common ones in plain words. */
export function pictureTrouble(e: unknown): string {
  const said = e instanceof Error ? e.message : String(e);
  if (/daily free allocation|\b4006\b/i.test(said)) return "Today’s free Workers AI allowance is used up. It starts again at 00:00 UTC.";
  if (/nsfw|flagged|\b3030\b|safety/i.test(said)) return "The picture service turned this description down. Change it and try again.";
  if (/capacity|\b3040\b|timeout|timed out/i.test(said)) return "The picture service is busy. Try again in a moment.";
  if (/paid|\bplan\b|upgrade/i.test(said)) return "This model needs a paid Cloudflare plan. Pick another one.";
  return `Cloudflare said: ${said.replace(/\s+/g, " ").slice(0, 180)}`;
}
