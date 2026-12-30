import type { NextRequest } from "next/server";
import { resolveProvider } from "@/lib/ai";
import { whoCodes } from "@/lib/code/guard";
import { mockPicture } from "@/lib/code/mock";
import { makePicture, pictureService, pictureTrouble } from "@/lib/code/pictures";
import { LIMIT, PICTURE_MODELS, RATIOS, type PictureRequest, type Ratio } from "@/lib/code/shared";
import { getEnv } from "@/lib/env";
import { readJson } from "@/lib/throttle";

const within = (v: unknown, range?: { min: number; max: number }) => (range && typeof v === "number" && Number.isFinite(v) ? Math.min(range.max, Math.max(range.min, v)) : undefined);

/** Makes one picture and sends its bytes. Nothing is stored: the page keeps it, or puts it into Assets. */
export async function POST(request: NextRequest) {
  const who = await whoCodes(request, "picture", 20, 240, true);
  if (who instanceof Response) return who;
  const raw = await readJson<Partial<PictureRequest>>(request, 16_384);
  const body = raw && raw !== "too_large" ? raw : {};
  const model = PICTURE_MODELS.find((m) => m.id === body.model) ?? PICTURE_MODELS[0];
  const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, LIMIT.prompt) : "";
  if (!prompt) return Response.json({ error: "Say what should be in the picture." }, { status: 400 });
  const steps = within(body.steps, model.steps);
  const ask: PictureRequest = {
    model: model.id,
    prompt,
    negative: typeof body.negative === "string" ? body.negative.trim().slice(0, 600) : undefined,
    ratio: RATIOS.some((r) => r.id === body.ratio) ? (body.ratio as Ratio) : "1:1",
    seed: typeof body.seed === "number" && Number.isFinite(body.seed) ? Math.abs(Math.round(body.seed)) % 2 ** 31 : undefined,
    steps: steps && Math.round(steps),
    guidance: within(body.guidance, model.guidance),
  };

  // On a developer's machine the binding is there, but nothing answers behind it.
  if ((await getEnv("AI_MOCK")) === "1" && (await resolveProvider()).kind === "mock") {
    const { w, h } = RATIOS.find((r) => r.id === ask.ratio)!;
    await new Promise((r) => setTimeout(r, 900));
    return new Response(mockPicture(prompt, w, h, ask.seed ?? 1), { headers: { "Content-Type": "image/svg+xml", "Content-Security-Policy": "sandbox; default-src 'none'" } });
  }
  const ai = await pictureService();
  if (!ai) return Response.json({ error: "Pictures run on Cloudflare’s Workers AI, which isn’t connected here." }, { status: 501 });
  try {
    const { bytes, type } = await makePicture(ai, model, ask);
    return new Response(bytes, { headers: { "Content-Type": type } });
  } catch (e) {
    return Response.json({ error: pictureTrouble(e) }, { status: 502 });
  }
}
