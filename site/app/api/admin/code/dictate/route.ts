import Anthropic from "@anthropic-ai/sdk";
import type { NextRequest } from "next/server";
import { getAiSecret, getAiSettings, resolveProvider } from "@/lib/ai";
import { getModelCatalog } from "@/lib/ai-catalog";
import { CLAUDE, modelInfo } from "@/lib/ai-models";
import { explainClaude } from "@/lib/claude";
import { whoCodes } from "@/lib/code/guard";
import { mockDictation } from "@/lib/code/mock";
import { dictationPrompt } from "@/lib/code/prompts";
import { isPath, LIMIT } from "@/lib/code/shared";
import { claudeBrain, tomdacatBrain } from "@/lib/kroak-agent";
import { readJson } from "@/lib/throttle";
import { explainError, TomdacatError, type ChatTurn } from "@/lib/tomdacat";

/** Longer than this and the words as they were heard are the better answer. */
const TIME_MS = 30_000;

/** Turns what was said into what one would have typed. Nothing is stored; without a good answer the page keeps the words as heard. */
export async function POST(request: NextRequest) {
  const who = await whoCodes(request, "dictate", 30, 400);
  if (who instanceof Response) return who;
  const raw = await readJson<{ text?: unknown; style?: unknown; before?: unknown; files?: unknown }>(request, 64_000);
  if (raw === "too_large") return Response.json({ error: "That was too long to tidy up." }, { status: 413 });
  const text = typeof raw?.text === "string" ? raw.text.trim().slice(0, LIMIT.said) : "";
  if (!text) return Response.json({ error: "Nothing was said." }, { status: 400 });
  const system = dictationPrompt({
    pro: raw?.style !== "clean",
    before: typeof raw?.before === "string" ? raw.before.slice(-600) : "",
    files: (Array.isArray(raw?.files) ? raw.files : []).filter((f): f is string => typeof f === "string" && isPath(f)).slice(0, LIMIT.files),
  });
  const messages: ChatTurn[] = [{ role: "user", content: `<dictation>\n${text}\n</dictation>` }];

  const [settings, provider, { claude }, catalog] = await Promise.all([getAiSettings(), resolveProvider(), who.coder && !who.coder.claude ? { claude: undefined } : getAiSecret(), getModelCatalog()]);
  const model = settings.defaultModel;
  if (provider.kind === "mock") return Response.json({ text: mockDictation(text) }, { headers: { "Cache-Control": "no-store" } });
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(TIME_MS)]);
  // A few times what was said, and some room for models that can't help thinking first.
  const room = 2000 + text.length;
  const brain =
    provider.kind === "tomdacat"
      ? tomdacatBrain({ credentials: provider.credentials, model, system, messages, tools: [], effort: modelInfo(model, settings.modelDetails[model], catalog.models).thinking ? "minimal" : undefined, room, patience: TIME_MS })
      : provider.kind === "claude"
        ? claudeBrain({ apiKey: provider.apiKey, system, messages, tools: [], maxTokens: room })
        : claude?.models[0]
          ? claudeBrain({ apiKey: claude.key, system, messages, tools: [], maxTokens: room, model: claude.models[0].id.slice(CLAUDE.length) })
          : null;
  if (!brain) return Response.json({ error: "No AI key yet." }, { status: 503 });
  try {
    let out = "";
    let finish = "";
    for await (const c of brain.round({ signal, last: true })) {
      if (c.text) out += c.text;
      if (c.finish) finish = c.finish;
    }
    out = out.replace(/<\/?dictation>/g, "").trim();
    // Cut short, turned down, or an answer to the words instead of the words.
    if (!out || finish === "length" || finish === "content_filter" || out.length > text.length * 2.5 + 200) return Response.json({ error: "The model didn’t tidy it up." }, { status: 502 });
    return Response.json({ text: out }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const error = signal.aborted ? "It took too long." : e instanceof TomdacatError ? explainError(e)[who.coder ? "visitor" : "admin"] : e instanceof Anthropic.APIError && !who.coder ? explainClaude(e) : "Couldn’t reach the model.";
    return Response.json({ error }, { status: 502 });
  }
}
