import Anthropic from "@anthropic-ai/sdk";
import type { NextRequest } from "next/server";
import { AI_MODEL, codeKeys, getAiSettings, resolveProvider } from "@/lib/ai";
import { isChatGpt } from "@/lib/accounts";
import { isClaudePlan } from "@/lib/claude-plan";
import { isShared } from "@/lib/shared-models";
import { getModelCatalog } from "@/lib/ai-catalog";
import { CLAUDE, EFFORTS, ONEPROVIDER, fitEffort, isOneProvider, modelInfo } from "@/lib/ai-models";
import { ONEPROVIDER_ANTHROPIC_URL, oneProviderError } from "@/lib/oneprovider";
import { explainClaude } from "@/lib/claude";
import { aboutComputer, computerTools } from "@/lib/computer";
import { whoCodes } from "@/lib/code/guard";
import { kitTools, pickKit, type KitTool } from "@/lib/code/kit";
import { mockAnswer, mockThought } from "@/lib/code/mock";
import { codePrompt } from "@/lib/code/prompts";
import { isPath, LIMIT, slug, type Attached, type CodeEvent, type CodeFile, type CodeRequest, type Kind } from "@/lib/code/shared";
import { claudeBrain, oneProviderClaudeBrain, readCall, runCall, tomdacatBrain, type Brain } from "@/lib/kroak-agent";
import { emptyAnswer } from "@/lib/refund";
import { readJson } from "@/lib/throttle";
import { addTally, costOf, tallyOf, tokensIn, type Tally } from "@/lib/tally";
import { explainError, TomdacatError, type ChatTurn, type Chunk, type RawCall, type Sent } from "@/lib/tomdacat";

/**
 * One answer for Kroak Code, streamed as NDJSON (CodeEvent). It keeps nothing: the page sends the conversation and the
 * project with every request, which also lets it run several agents at once.
 */
const KINDS: Kind[] = ["code", "agent", "svg", "prompt", "team"];
/** How long a model may send nothing at all. One that thinks can be silent for minutes: a gateway like OneProvider may
 *  hold everything back until the first word of the answer. */
const FIRST_MS = 90_000;
const THINKS_MS = 280_000;
/** As much as an answer that fills ROOM takes. What counts on Cloudflare is work, not waiting, and the page hears a beat. */
const TOTAL_MS = 15 * 60_000;
/** Still thinking after this long, it is told to write: the rest of the time is for the files. */
const PATIENCE_MS = 280_000;
/** The most one answer may hold, thinking included, in tokens: a few whole files after a long thought. */
const ROOM = 32_000;
/** How often it may go back to the tools before it has to answer. */
const ROUNDS = 7;
const COMPUTER_ROUNDS = 60;
const COMPUTER_MS = 2 * 3600e3;
/** About what a picture of a page takes, in tokens. */
const PICTURE = 1300;

function read(raw: Partial<CodeRequest> | null): CodeRequest | null {
  if (!raw || typeof raw !== "object" || !KINDS.includes(raw.kind as Kind) || !Array.isArray(raw.messages)) return null;
  const messages = raw.messages
    .slice(-LIMIT.messages)
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, LIMIT.message) }));
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (messages.at(-1)?.role !== "user") return null;
  let room: number = LIMIT.filesText;
  const files: CodeFile[] = [];
  for (const f of Array.isArray(raw.files) ? raw.files.slice(0, LIMIT.files) : []) {
    if (!f || typeof f.path !== "string" || typeof f.text !== "string" || !isPath(f.path)) continue;
    // Too much for one question: the model still learns that the file is there.
    const text = f.text.length <= room ? f.text : "(too long to show here)";
    room -= text.length;
    files.push({ path: f.path, text });
  }
  let light: number = LIMIT.picturesText;
  const pictures = (Array.isArray(raw.pictures) ? raw.pictures.slice(0, LIMIT.pictures) : []).filter((p): p is string => typeof p === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(p) && (light -= p.length) >= 0);
  let words: number = LIMIT.attachedText;
  const attached: Attached[] = [];
  for (const a of Array.isArray(raw.attached) ? raw.attached.slice(0, LIMIT.attached) : []) {
    if (!a || typeof a.name !== "string" || typeof a.text !== "string") continue;
    const text = a.text.slice(0, words);
    words -= text.length;
    attached.push({ name: a.name.slice(0, 120), text, parts: Number(a.parts) || undefined, cut: a.cut === true || text.length < a.text.length });
  }
  return {
    kind: raw.kind as Kind,
    model: typeof raw.model === "string" ? raw.model : "",
    think: raw.think === true,
    effort: EFFORTS.find((e) => e === raw.effort) ?? "medium",
    makes: raw.makes === "code" || raw.makes === "svg" ? raw.makes : "text",
    own: typeof raw.own === "string" ? raw.own.trim().slice(0, LIMIT.own + LIMIT.picked) : "",
    messages,
    files,
    folder: typeof raw.folder === "string" ? slug(raw.folder) : "",
    skills: raw.skills,
    servers: raw.servers,
    pictures,
    attached,
    look: raw.look === true,
    tests: raw.tests === "auto" || raw.tests === "off" ? raw.tests : "always",
  };
}

/** Without a key: it tries one tool, the first there is, and then answers. */
function demoBrain(ask: CodeRequest, tools: KitTool[]): Brain {
  let found = "";
  return {
    async *round({ signal }) {
      const tool = found ? undefined : tools[0];
      if (tool) {
        yield { text: "I look that up first." };
        const [arg] = Object.keys(tool.input_schema.properties);
        yield { calls: [{ id: "demo", name: tool.name, args: JSON.stringify(arg ? { [arg]: ask.messages.at(-1)!.content.slice(0, 200) } : {}) }] };
        yield { finish: "tool_calls" };
      } else {
        if (found) yield { text: `It says: ${found.split("\n")[0].slice(0, 160)}\n\n` };
        yield* demo(ask, signal);
      }
    },
    answer: (_, results) => void (found = results[0].output),
  };
}
async function* demo(ask: CodeRequest, signal: AbortSignal): AsyncGenerator<Chunk> {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const pieces = (s: string, n: number) => s.match(new RegExp(`[\\s\\S]{1,${n}}`, "g")) ?? [];
  await wait(400);
  if (ask.think)
    for (const v of pieces(mockThought(ask.kind), 6)) {
      if (signal.aborted) return;
      yield { reasoning: v };
      await wait(16);
    }
  for (const v of pieces(mockAnswer(ask.kind, ask.messages.at(-1)!.content, ask.files ?? [], ask.makes ?? "text", ask.own ?? "", ask.look), 24)) {
    if (signal.aborted) return;
    yield { text: v };
    await wait(12);
  }
  yield { finish: "stop" };
}

export async function POST(request: NextRequest) {
  const who = await whoCodes(request, "code", 40, 600, true);
  if (who instanceof Response) return who;
  const { coder } = who;
  const raw = await readJson<Partial<CodeRequest>>(request, LIMIT.body);
  if (raw === "too_large") return Response.json({ error: "That is too much for one question. Start a new conversation or take out some files." }, { status: 413 });
  const ask = read(raw);
  if (!ask) return Response.json({ error: "Something was missing in the question." }, { status: 400 });

  const writesCode = ask.kind === "code" || (ask.kind === "agent" && ask.makes === "code");
  const [settings, site, { claude, oneprovider }, catalog, kit] = await Promise.all([
    getAiSettings(),
    resolveProvider(),
    codeKeys(coder),
    getModelCatalog(),
    pickKit(writesCode ? ask.skills : [], !coder && (ask.kind === "code" || ask.kind === "agent") ? ask.servers : [], !coder),
  ]);
  // A stale OneProvider selection must never send a project to another provider.
  const one = oneprovider?.models.find((m) => m.id === ask.model)
    ?? (!ask.model && site.kind === "none" && !claude?.models.length ? oneprovider?.models[0] : undefined);
  if (isOneProvider(ask.model) && !one) return Response.json({ error: "That model isn’t available right now. Pick another one." }, { status: 400 });
  // Nor may one of a ChatGPT plan or a Claude account, or of a service in models/, that isn't here any more.
  if ((isChatGpt(ask.model) || isClaudePlan(ask.model) || isShared(ask.model)) && !catalog.models.some((m) => m.id === ask.model)) return Response.json({ error: "That model isn’t available right now. Pick another one." }, { status: 400 });
  const own = claude?.models.find((m) => m.id === ask.model) ?? (!one && site.kind === "none" ? claude?.models[0] : undefined);
  const provider = one && oneprovider
    ? { kind: "oneprovider", credentials: { key: oneprovider.key, oneprovider: true } } as const
    : own && claude ? { kind: "claude", apiKey: claude.key } as const : site;
  if (provider.kind === "none" && coder) return Response.json({ error: "No model answers here yet. Ask the owner of the site." }, { status: 503 });
  if (provider.kind === "none") return Response.json({ error: "Nothing is connected yet. Sign in with ChatGPT or Claude, or add a key in Settings." }, { status: 503 });
  const model = one ? one.id : own ? own.id : [...settings.models, ...catalog.models.map((m) => m.id)].includes(ask.model) ? ask.model : settings.defaultModel;
  const info = one ?? own ?? modelInfo(model, settings.modelDetails[model], catalog.models);
  const sees = info.vision === true;
  const effort = fitEffort(ask.effort, info);
  // The two highest levels think longer than an ordinary answer is: they get more room for it.
  const room = ask.think && info.thinking && (effort === "xhigh" || effort === "max") ? ROOM + 16_000 : ROOM;
  const pictures = sees ? ask.pictures : [];
  const servers = one?.tools === false ? [] : kit.servers;
  const onComputer = ask.kind === "code" && !ask.look && one?.tools !== false ? await aboutComputer() : "";
  const system = codePrompt(ask.kind, { name: settings.name, own: ask.own ?? "", files: ask.files ?? [], attached: ask.attached ?? [], folder: ask.folder ?? "", makes: ask.makes ?? "text", skills: kit.skills, tools: servers.some((s) => s.tools.some((t) => t.on)), sees, look: ask.look === true, tests: ask.tests ?? "always" }) + (onComputer && `\n\n${onComputer}`);
  const messages: ChatTurn[] = ask.messages;

  const encoder = new TextEncoder();
  const gone = new AbortController();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (e: CodeEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          open = false;
        }
      };
      const quiet = new AbortController();
      let first: ReturnType<typeof setTimeout> | undefined;
      const overall = AbortSignal.timeout(onComputer ? COMPUTER_MS : TOTAL_MS);
      const beat = setInterval(() => send({ t: "wait" }), 8000);
      const signal = AbortSignal.any([request.signal, gone.signal, quiet.signal, overall]);
      const hands = onComputer ? computerTools(ask.files ?? [], ask.folder ?? "", signal) : [];
      const { tools: theirs, close } = kitTools(servers, signal);
      const tools = [...hands, ...theirs.filter((t) => !hands.some((h) => h.name === t.name))];
      /** The model Claude knows it by. */
      const claudeId = own ? own.id.slice(CLAUDE.length) : AI_MODEL;
      const thinks = info.thinking;
      const cost = provider.kind === "tomdacat" ? costOf(info) : undefined;
      const reads = tokensIn(system.length + messages.reduce((n, m) => n + m.content.length, 0) + tools.reduce((n, t) => n + t.description.length + JSON.stringify(t.input_schema).length, 0)) + (pictures?.length ?? 0) * PICTURE;
      const answers = own ? own.id : provider.kind === "claude" ? AI_MODEL : provider.kind === "mock" ? "demo" : model;
      /** All requests so far, together. */
      let tally: Tally | undefined;
      try {
        send({ t: "meta", model: answers, read: reads, cost });
        let brain: Brain = demoBrain(ask, tools);
        if (provider.kind === "oneprovider" && one?.brand === "claude")
          brain = oneProviderClaudeBrain({
            apiKey: provider.credentials.key,
            baseURL: ONEPROVIDER_ANTHROPIC_URL,
            system,
            messages,
            tools,
            maxTokens: Math.min(room, one.maxOutput ?? room),
            effort: ask.think ? effort : "low",
            model: model.slice(ONEPROVIDER.length),
            think: ask.think,
            pictures,
          });
        else if (provider.kind === "tomdacat" || provider.kind === "oneprovider")
          brain = tomdacatBrain({
            credentials: provider.credentials, model: one ? model.slice(ONEPROVIDER.length) : model,
            system, messages: [...messages], tools, effort: thinks ? (ask.think ? effort : "minimal") : undefined,
            room: Math.min(room, one?.maxOutput ?? room), patience: PATIENCE_MS, pictures,
          });
        if (provider.kind === "claude") brain = claudeBrain({ apiKey: provider.apiKey, system, messages, tools, maxTokens: room, effort: ask.think ? effort : "low", model: claudeId, think: ask.think, pictures });
        /** Everything it wrote, and what this round began with: spaces alone are no answer. */
        let said = 0;
        let written = "";
        let finish = "";
        let thought = 0;
        let id = "";
        /** What goes into the next round, for models that don't count it themselves. */
        let context = reads;
        let used: Chunk["usage"];
        for (let round = 1; ; round++) {
          const last = !tools.length || round === (onComputer ? COMPUTER_ROUNDS : ROUNDS);
          const before = { said, thought };
          let calls: RawCall[] = [];
          written = "";
          used = undefined;
          const from = Date.now();
          /** What this round read at first, and all it wrote. */
          let read: number | undefined;
          let wrote = 0;
          const over = (s: Sent) => {
            const t = tallyOf(cost, s.usage, { read: (read ?? context) + tokensIn(s.extra), wrote: tokensIn(s.wrote) });
            read ??= t.read;
            wrote += t.wrote;
            tally = tally ? addTally(tally, t) : t;
            send({ t: "asked", v: { ...t, id: s.id, request: s.request, model: answers, at: s.at, ms: s.ms, end: s.end || undefined } });
          };
          clearTimeout(first);
          first = setTimeout(() => quiet.abort(), thinks && ask.think ? THINKS_MS : FIRST_MS);
          for await (const c of brain.round({ signal, last })) {
            if (c.text || c.reasoning || c.writing || c.calls || c.busy) clearTimeout(first);
            if (c.reasoning) {
              send({ t: "reasoning", v: before.thought && before.thought === thought ? `\n\n${c.reasoning}` : c.reasoning });
              thought += c.reasoning.length;
            }
            if (c.text) {
              send({ t: "text", v: before.said && before.said === said ? `\n\n${c.text}` : c.text });
              said += c.text.length;
              if (!written.trim()) written = c.text;
            }
            if (c.again) send({ t: "again" });
            if (c.finish) finish = c.finish;
            if (c.usage) used = c.usage;
            if (c.id || (c.request && !id)) send({ t: "id", id: (id = c.id ?? c.request ?? "") });
            if (c.sent) over(c.sent);
            if (c.calls) calls = c.calls;
          }
          clearTimeout(first);
          // The demo doesn't say what it took.
          if (read === undefined) over({ at: from, ms: Date.now() - from, usage: used, end: finish, wrote: said - before.said + thought - before.thought + calls.reduce((n, c) => n + c.args.length, 0), extra: 0 });
          if (last || !calls.length) break;
          const results = await Promise.all(
            calls.map(async (raw) => {
              const call = readCall(raw);
              const step = tools.find((t) => t.name === call.name)?.step(`${round}-${raw.id}`, call.args);
              if (step) send({ t: "tool", step });
              const from = Date.now();
              const result = await runCall(tools, call);
              const long = result.output.length;
              if (step) send({ t: "tool", step: { ...step, is: result.failed ? "failed" : "done", ms: Date.now() - from, got: result.output.slice(0, LIMIT.stepGot), long: long > LIMIT.stepGot ? long : undefined } });
              return result;
            }),
          );
          if (signal.aborted) throw signal.reason;
          brain.answer(calls, results);
          context = (read ?? context) + wrote + tokensIn(results.reduce((n, r) => n + r.output.length, 0));
        }
        if (finish === "content_filter" && !written.trim()) send({ t: "error", message: "The model turned this one down. Put it another way or pick another model.", tally });
        else {
          tally ??= { read: 0, wrote: 0 };
          if (written.trim()) send({ t: "done", cut: finish === "length", tokens: tally.read + tally.wrote, tally });
          else if (provider.kind === "claude" || one || coder) send({ t: "error", message: "The model sent back an empty answer. Try again.", tally });
          else send({ t: "error", ...emptyAnswer({ model, id, finish, tally, used, thought: thought > 0 }), tally });
        }
      } catch (error) {
        if (request.signal.aborted || gone.signal.aborted) return;
        const late = quiet.signal.aborted || overall.aborted;
        const oneError = one
          ? error instanceof TomdacatError
            ? error
            : error instanceof Anthropic.APIError
              ? { status: error.status ?? 0, type: "", message: error.message }
              : undefined
          : undefined;
        const message = late
          ? overall.aborted
            ? "Time is up for one answer. Ask for it in smaller parts."
            : "The model sent nothing for too long. Try again, let it think less, or pick another one."
          : one ? oneProviderError(oneError?.status ?? 0, oneError?.type)
          : error instanceof TomdacatError
            ? `${coder ? explainError(error).visitor : explainError(error).admin} Pick another model or try again.`
            : error instanceof Anthropic.APIError
              ? explainClaude(error)
              : "Couldn’t reach the model. Try again.";
        // What we broke off ourselves is no failure of the connection.
        const details = oneError && !late
          ? `${oneError.status > 0 ? `OneProvider HTTP ${oneError.status}` : oneError.type === "stream_interrupted" ? "OneProvider stream interrupted" : "OneProvider connection error"}${oneError.type ? ` (${oneError.type})` : ""}${oneError.message ? `: ${oneError.message}` : ""}`
          : undefined;
        send({ t: "error", message, details, resets: error instanceof TomdacatError ? error.resets : undefined, tally });
      } finally {
        clearTimeout(first);
        clearInterval(beat);
        await close();
        if (open)
          try {
            controller.close();
          } catch {
            /* the page has already left */
          }
        open = false;
      }
    },
    // The page stopped reading: stop paying for the rest.
    cancel: () => gone.abort(),
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
