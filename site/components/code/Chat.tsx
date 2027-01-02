"use client";

import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { IconAlertCircle, IconAppWindow, IconArrowDown, IconArrowUp, IconBookOpen, IconBot, IconBranch, IconBug, IconCheck, IconChevronRight, IconDeviceGamepad2, IconDeviceMobile, IconEye, IconFileCode, IconLayers, IconFolderPlus, IconMicrophone, IconPaperclip, IconPencil, IconPlayerStopFilled, IconPlus, IconPuzzle, IconRefresh, IconSendClock, IconServer, IconSettings, IconSparkles, IconTool, IconWind, IconX, type Icon } from "@/components/keyline";
import Kropla from "@/components/kropla/Kropla";
import { Thinking } from "@/components/site/KroakSteps";
import { Clock, Meter } from "@/components/site/VoiceBar";
import { CopyButton, Tick } from "@/components/ui/Feedback";
import { byFamily, isOneProvider, type ModelInfo } from "@/lib/ai-models";
import { providerOf } from "@/lib/code/provider";
import { addFiles, chats, copyChat, draft, folderOf, goOn, handOn, pinned, rename, retry, send, sendLater, stop, suggest, testAgain, type Chat as ChatType } from "@/lib/code/chats";
import { flipServer, flipSkill, kit } from "@/lib/code/kit-client";
import type { CodeFile, Step, View } from "@/lib/code/shared";
import { canTest } from "@/lib/code/look";
import { siteOf } from "@/lib/code/site";
import { chooseCodeModel, chooseThink, prefs } from "@/lib/code/store";
import { useDictation, type Dictation } from "@/lib/code/useDictation";
import { atTime, later, wait } from "@/lib/code/later";
import { useFlow } from "@/lib/code/useFlow";
import { glide, type Spot } from "@/lib/glide";
import { calm } from "@/lib/settings";
import { sayTally, sayTokens } from "@/lib/tally";
import { toast } from "@/lib/toast";
import { Answer } from "./Answer";
import { Details, Thought } from "./Thought";
import { AiLogo } from "@/components/brand-logos";
import Waiting, { Times } from "./Waiting";
import { Item, Menu, ModelPick, Rename } from "./bits";
import { CLAUDE_USAGE, PlanNote, USAGE } from "./Accounts";
import { ComputerPick } from "./Computer";
import { isChatGpt, LIMIT_REACHED } from "@/lib/accounts";
import { useStopped } from "@/lib/claude-limits";
import { CLAUDE_LIMIT, isClaudePlan } from "@/lib/claude-plan";
import { lookAtPlan, PlanRoom, PlanStop } from "./PlanLimits";
import Busy from "./Busy";
import Checks, { stands, Thumb } from "./Checks";
import { attach } from "./attach";
import Room, { Summary } from "./Room";
import ThinkSlide from "./ThinkSlide";
import DocChip, { Opening } from "./DocChip";
import { readFiles } from "./files";
import { useGuest } from "./place";
import Waves from "./Waves";
import { many, say, tr } from "@/lib/code/i18n";

const STARTS: { icon: Icon; title: string; ask: string }[] = [
  { icon: IconAppWindow, title: "A page", ask: "Build a one-page site for a small coffee roastery: what they roast this week, how to order, opening hours. One strong idea for the look." },
  { icon: IconLayers, title: "An app", ask: "Build a small app with Next.js for a reading club: a list of books with who reads what, a page for each book with notes, and a form that adds a book. App Router, TypeScript, Tailwind CSS." },
  { icon: IconTool, title: "A tool", ask: "Build a small tool that turns a picture I drop on it into black-and-white dots, with a slider for the dot size and a download button." },
  { icon: IconDeviceGamepad2, title: "A game", ask: "Build a small game for one thumb: a frog that jumps between lily pads, black and white, with a score that is kept and a quick restart." },
  { icon: IconSparkles, title: "An effect", ask: "Build a full-screen background in black and white that reacts to the pointer, drawn on a canvas, light enough for a phone." },
  { icon: IconBot, title: "A bot", ask: "Build a Discord bot in JavaScript with discord.js: /poll asks a question with buttons to vote and counts live, /roll rolls dice, and it greets whoever joins." },
  { icon: IconServer, title: "A server", ask: "Build a small JSON API with Hono for a list of tasks: read, add, tick off and delete, with checks on what comes in, and one page that explains it." },
  { icon: IconFileCode, title: "A script", ask: "Write a Roblox Luau module for a leaderboard that saves with DataStore, with retries and session locking, and an example of using it." },
];

/** What one often asks next. The first and the last fit any project, the others a page. */
const NEXT: { icon: Icon; title: string; page?: boolean; ask: string }[] = [
  { icon: IconBug, title: "Find bugs", ask: "Read the whole project and look for bugs: things that break, edge cases, wrong ids or names. Fix what you find and say in a short list what it was." },
  { icon: IconDeviceMobile, title: "Fit a phone", page: true, ask: "Make the page work well on a phone 360 pixels wide: sizes, spacing, touch targets, nothing that scrolls sideways. Keep the look on a wide screen as it is." },
  { icon: IconWind, title: "Smoother motion", page: true, ask: "Make the motion smoother and more natural: quick starts, soft ends, only transform and opacity, and a calm version for reduced motion." },
  { icon: IconBookOpen, title: "Explain it", ask: "Explain how the project works, file by file, in a few short paragraphs. Change nothing." },
];

/** The conversation of the open project, with the box to write in floating over its end. */
export default function Chat({ chat, models, siteModel, onOpenFile, onKit, onComputer, onAccounts }: { onComputer: () => void; onAccounts: () => void; chat: ChatType | null; models: ModelInfo[]; siteModel: string; onOpenFile: (path: string, line?: number) => void; onKit: () => void }) {
  const p = prefs.use();
  const guest = useGuest();
  const { skills } = kit.use();
  const { live: all, testing, summing } = chats.use();
  const live = chat ? all[chat.id] : undefined;
  const now = chat ? testing[chat.id] : undefined;
  const sums = Boolean(chat && summing[chat.id]);
  const busy = Boolean(live || now || sums);
  const model = p.model || siteModel;
  const info = models.find((m) => m.id === model);
  const none = useStopped(model);
  const showThoughts = p.thoughts || (isOneProvider(model) && p.think !== "off");
  const can = (id?: string) => models.find((x) => x.id === id)?.thinking;
  /** This model has shown its thoughts here before: without any, it just didn't think. */
  const shares = (id?: string) => chat?.messages.some((m) => m.model === id && m.thought);
  const list = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  /** The end is out of sight. */
  const [far, setFar] = useState(false);
  /** The words on their way out of the box, and where they stood in it. */
  const sent = useRef<{ text: string; from: Spot } | null>(null);
  const count = chat?.messages.length ?? 0;
  const [naming, setNaming] = useState(false);
  const priced = chat?.messages.filter((m) => m.credits !== undefined) ?? [];
  /** One guess among them makes the sum a guess. */
  const about = priced.some((m) => m.guess);
  const spent = priced.length ? priced.reduce((n, m) => n + m.credits!, 0) : undefined;
  const tokens = chat?.messages.reduce((n, m) => n + (m.tokens ?? 0), 0) ?? 0;
  /** The newest answer that was tested: what is left to mend is mended from there. */
  const tried = chat?.messages.findLast((m) => m.check)?.id;
  const isPage = chat && !["server", "other"].includes(siteOf(chat.files)?.kind ?? "") && (siteOf(chat.files) || chat.files.some((f) => /\.html?$/.test(f.path)));

  const queue = later.use().list.filter((x) => x.chat === chat?.id);
  const asksAgain = queue.some((x) => x.again);
  const waits = pinned.use();
  const taller = waits.shots.length + waits.docs.length + waits.reading.length + queue.length > 0;

  const toEnd = () => {
    if (list.current && stick.current) list.current.scrollTop = list.current.scrollHeight;
  };
  useEffect(() => {
    if (count || live) toEnd();
  }, [live, count, now, taller, sums]);
  /** Whether the end is in sight. Asked on every scroll, and when the page or what stands in it gets another size: then nothing may scroll at all. */
  const look = () => {
    const el = list.current;
    if (!el) return;
    const left = el.scrollHeight - el.scrollTop - el.clientHeight;
    stick.current = left < 80;
    setFar(left > 240);
  };
  const empty = !count && !live;
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const seen = new ResizeObserver(() => {
      const left = el.scrollHeight - el.scrollTop - el.clientHeight;
      setFar(left > 240);
    });
    seen.observe(el);
    if (el.firstElementChild) seen.observe(el.firstElementChild);
    return () => seen.disconnect();
  }, [chat?.id, empty]);
  useEffect(() => {
    stick.current = true;
    const el = list.current;
    if (el) el.scrollTop = el.querySelector("ol") ? el.scrollHeight : 0;
  }, [chat?.id]);

  const go = (text: string, use?: string[], source?: Element | null) => {
    stick.current = true;
    if (source) {
      const r = source.getBoundingClientRect();
      // The bubble's own edge comes off: its words start where these are.
      sent.current = { text: text.trim(), from: source instanceof HTMLTextAreaElement ? { x: r.left - 1, y: r.top + 2 } : { x: r.left, y: r.top } };
    }
    send(text, siteModel, use);
  };

  /** For a bubble that has just come: where it starts from. The list is at its end by then. */
  const lift = (text: string) => {
    const s = sent.current;
    if (s?.text !== text) return;
    sent.current = null;
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
    return s.from;
  };

  /** Files are held over the conversation. */
  const [over, setOver] = useState(false);
  const away = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(away.current), []);

  return (
    <section
      className="cd-pane cd-chat"
      aria-label={tr("Conversation")}
      data-wide={p.wide || undefined}
      style={{ "--say": `${p.say}px` } as React.CSSProperties}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setOver(true);
        // It is told again and again as long as they are here. Leaving is also told for every part inside.
        clearTimeout(away.current);
        away.current = setTimeout(() => setOver(false), 450);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        clearTimeout(away.current);
        setOver(false);
        void attach([...e.dataTransfer.files]);
      }}
    >
      <div className="cd-drop" data-on={over} aria-hidden="true">
        <div>
          <IconPaperclip size={26} strokeWidth={1.75} />
          <b>{tr("Drop photos or files here")}</b>
          <span>{tr("PDF, Word, Excel, PowerPoint, text and code")}</span>
        </div>
      </div>
      <Waves talking={count > 0 || Boolean(live)} busy={Boolean(live)} />
      {chat && (chat.title || count > 0) && (
        <header className="cd-title">
          {naming ? (
            <Rename value={chat.title} label={tr("Name of the project")} onSave={(v) => rename(chat.id, v)} onDone={() => setNaming(false)} />
          ) : (
            <button type="button" title={tr("Rename")} onClick={() => setNaming(true)}>
              {chat.title || tr("New project")}
            </button>
          )}
          {p.numbers && spent !== undefined && (
            <span title={tr("{0} in this project so far", say(sayTokens(tokens)))} tabIndex={0}>
              {say(sayTally({ credits: spent, guess: about })[0])}
            </span>
          )}
        </header>
      )}
      <div
        ref={list}
        className="cd-talk"
        onScroll={look}
      >
        {!count && !live ? (
          <div className="cd-start">
            <h2>{chat?.files.length ? tr("What should change?") : tr("What are we making?")}</h2>
            {!chat?.files.length && (
              <ul>
                {STARTS.map((s) => (
                  <li key={s.title}>
                    <button type="button" title={tr(s.ask)} onClick={() => suggest(tr(s.ask))}>
                      <s.icon size={16} strokeWidth={1.75} /> {tr(s.title)}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <ol>
            {chat?.messages.map((m, i) => {
              const last = i === count - 1;
              // The one being gone on with is shown as it grows.
              if (live && last && m.role === "assistant") return null;
              if (m.auto) return null;
              const check = now?.of === m.id ? now.check : m.check;
              if (m.role === "user")
                return (
                  <Fragment key={m.id}>
                    {chat.brief && i > 0 && chat.messages[i - 1].id === chat.brief.upTo && <Summary brief={chat.brief} />}
                    <li className="cd-you">
                      {m.docs && (
                        <div className="cd-docs">
                          {m.docs.map((d) => (
                            <DocChip key={d.name} doc={d} />
                          ))}
                        </div>
                      )}
                      {m.shots && (
                        <div className="cd-pics">
                          {m.shots.map((x, n) => (
                            <Thumb key={n} shot={x} />
                          ))}
                        </div>
                      )}
                      {m.content && <You text={m.content} lift={lift} />}
                      <footer>
                        {m.with && <small>{tr("With")} {m.with.map((id) => tr(skills.find((s) => s.id === id)?.name ?? id)).join(", ")}</small>}
                        {m.content && (
                          <>
                            <CopyButton text={m.content} label={tr("Copy the question")} size={14} />
                            <button type="button" className="icon-btn" aria-label={tr("Put it back in the box")} title={tr("Put it back in the box")} onClick={() => suggest(m.content)}>
                              <IconPencil size={14} strokeWidth={1.75} />
                            </button>
                          </>
                        )}
                      </footer>
                    </li>
                  </Fragment>
                );
              return (
                <li key={m.id} className="cd-it" data-last={last || undefined}>
                  <Thought text={m.thought} mused={m.mused} ms={m.ms} shown={showThoughts} think={m.think && can(m.model)} shares={shares(m.model)} asked={m.asked} model={m.model} />
                  <Answer text={m.content} steps={m.steps} views={m.views} done={m.done} folder={folderOf(chat)} test={stands(check, now?.of === m.id)} onOpen={onOpenFile} />
                  {check && <Checks check={check} busy={busy} running={now?.of === m.id} onFix={m.id === tried && !busy ? (text) => go(text) : undefined} />}
                  {m.error && (
                    <p className="cd-error" role="alert">
                      <IconAlertCircle size={16} /> {say(m.error)}
                    </p>
                  )}
                  <footer>
                    {last && !busy && m.cut && (
                      <button type="button" className="btn btn-light" onClick={() => goOn(chat.id, siteModel)}>
                        {tr("Continue")}
                      </button>
                    )}
                    {last && !busy && m.error && m.resets && !asksAgain && (
                      <button type="button" className="btn btn-light" onClick={() => wait({ chat: chat.id, text: "", again: true, model: m.model, at: m.resets! + 60_000 })}>
                        {tr("Ask again at {0}", atTime(m.resets + 60_000))}
                      </button>
                    )}
                    {last && !busy && m.error && models.length > 1 && (
                      <Menu label={tr("Go on with another model")} text={tr("Go on with another model")} icon={null} className="btn btn-outline">
                        {others(models, m.model ?? model).map((x) => (
                          <Item
                            key={x.id}
                            icon={<AiLogo brand={x.brand ?? ""} size={16} />}
                            act={() => {
                              chooseCodeModel(x.id, siteModel);
                              handOn(chat.id, siteModel);
                            }}
                          >
                            {x.label} <small>{providerOf(x.id).name}</small>
                          </Item>
                        ))}
                      </Menu>
                    )}
                    {(m.error?.startsWith(LIMIT_REACHED) || m.error?.startsWith(tr(CLAUDE_LIMIT))) && (
                      <a className="btn btn-light" href={m.error.startsWith(LIMIT_REACHED) ? USAGE : CLAUDE_USAGE} target="_blank" rel="noreferrer">
                        {tr("Manage usage")}
                      </a>
                    )}
                    {m.details && (
                      <CopyButton text={m.details} className="btn btn-outline" copied={tr("Copied")} size={15}>
                        {tr("Copy the details for support")}
                      </CopyButton>
                    )}
                    {m.content && <CopyButton text={m.content} label={tr("Copy the answer")} size={15} />}
                    {last && !busy && (
                      <button type="button" className="icon-btn" aria-label={tr("Answer again")} title={tr("Answer again")} onClick={() => retry(chat.id, siteModel)}>
                        <IconRefresh size={15} strokeWidth={1.75} />
                      </button>
                    )}
                    {(!last || !busy) && (
                      <button type="button" className="icon-btn" aria-label={tr("Go on from here in a copy")} title={tr("Go on from here in a copy")} onClick={() => copyChat(chat.id, m.id)}>
                        <IconBranch size={15} strokeWidth={1.75} />
                      </button>
                    )}
                    {/* The model saw no need for one. */}
                    {last && !busy && !m.check && !m.cut && m.done && canTest(chat.files) && (
                      <button type="button" className="icon-btn" aria-label={tr("Test it now")} title={tr("Test it now")} onClick={() => void testAgain(chat.id)}>
                        <IconEye size={15} strokeWidth={1.75} />
                      </button>
                    )}
                    <Details asked={m.asked} model={m.model} name={models.find((x) => x.id === m.model)?.label} chat={chat.id} answer={m.id} />
                    <span>
                      {m.stopped ? `${tr("Stopped.")} ` : ""}
                      {models.find((x) => x.id === m.model)?.label ?? m.model}
                      {(!p.numbers ? [] : m.wrote ? sayTally(m) : m.tokens ? [sayTokens(m.tokens)] : []).map((t) => `, ${say(t)}`)}
                    </span>
                  </footer>
                  {p.next && last && !busy && !m.cut && chat.files.length > 0 && (
                    <div className="cd-next">
                      {NEXT.filter((n) => isPage || !n.page).map((n) => (
                        <button key={n.title} type="button" onClick={(e) => go(tr(n.ask), undefined, e.currentTarget)}>
                          <n.icon size={16} strokeWidth={1.75} /> {tr(n.title)}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
            {sums && !live && (
              <li className="cd-it" aria-busy="true">
                <Thinking text={tr("Summing up the conversation")} pattern="spiral" facts={[]} />
              </li>
            )}
            {live && (
              <li className="cd-it" aria-busy="true">
                {live.text && <Thought text={live.thought} mused={live.mused} shown={showThoughts} think={live.think && can(live.model)} shares={shares(live.model)} asked={live.asked} model={live.model} />}
                {(live.text || live.steps) && <Flowing text={live.text} steps={live.steps} views={live.views} on={p.flow} folder={chat?.files.length ? folderOf(chat) : chat?.folder} test={p.check === "always" || p.check === "test" ? "wait" : undefined} onOpen={onOpenFile} onGrow={toEnd} />}
                <Busy {...live} first={tr("Reading the project")} thinks={can(live.model ?? model)} />
              </li>
            )}
          </ol>
        )}
      </div>
      <Composer busy={busy} chat={chat?.id} resets={chat?.messages.findLast((m) => m.resets)?.resets} files={chat?.files} blind={info && !info.vision ? info.label : undefined} onSend={go} onStop={() => chat && stop(chat.id)} onKit={onKit} note={none && <PlanStop stop={none} model={model} models={models} onModel={(id) => chooseCodeModel(id, siteModel)} onAccounts={onAccounts} />}>
        <ComputerPick onMore={onComputer} />
        <ModelPick models={models} value={model} onChange={(id) => chooseCodeModel(id, siteModel)} />
        {info?.thinking && <ThinkSlide value={p.think} model={info} onChange={chooseThink} />}
        {/* Visitors aren't bothered with what the AI takes. */}
        {!guest && <Room chat={chat} live={live} busy={busy} siteModel={siteModel} model={info} onOpen={() => lookAtPlan(model)}>{(isChatGpt(model) || isClaudePlan(model)) && <PlanRoom model={model} />}</Room>}
        {isChatGpt(model) ? <PlanNote /> : isClaudePlan(model) && <PlanNote claude />}
      </Composer>
      {/* After the box: it can only hang on something that comes before it. */}
      <button
        type="button"
        className="cd-latest kp-seen"
        data-on={far}
        tabIndex={far ? 0 : -1}
        aria-hidden={!far}
        aria-label={tr("To the newest")}
        onClick={() => {
          stick.current = true;
          list.current?.scrollTo({ top: list.current.scrollHeight, behavior: calm() ? "auto" : "smooth" });
        }}
      >
        <Kropla rim={10} bend={12} blur={2} />
        <IconArrowDown size={17} strokeWidth={2} />
      </button>
    </section>
  );
}

/** What else could answer: other services first, since a used-up plan has used up all of its models. */
function others(models: ModelInfo[], used: string): ModelInfo[] {
  const from = providerOf(used).id;
  const same = (m: ModelInfo) => Number(providerOf(m.id).id === from);
  return byFamily(models)
    .flatMap((f) => f.models.map((m) => ({ ...m, brand: m.brand || f.brand })))
    .filter((m) => m.id !== used)
    .sort((a, b) => same(a) - same(b));
}

/** A question, which comes out of the box it was written in. */
function You({ text, lift }: { text: string; lift: (text: string) => Spot | undefined }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const from = useRef(lift);
  useLayoutEffect(() => {
    const at = from.current(text);
    if (at && ref.current) glide(ref.current, at);
  }, [text]);
  return <p ref={ref}>{text}</p>;
}

/** The answer being written, its words at an even pace. */
function Flowing({ text, steps, on, onGrow, ...rest }: { text: string; steps?: Step[]; views?: View[]; on: boolean; folder?: string; test?: "wait"; onOpen: (path: string, line?: number) => void; onGrow: () => void }) {
  const shown = useFlow(text, on);
  const grow = useRef(onGrow);
  useEffect(() => {
    grow.current = onGrow;
  });
  useEffect(() => grow.current(), [shown]);
  // The words may still be on their way to the place where a step stands.
  return <Answer text={shown} steps={steps?.filter((s) => (s.from ?? 0) <= shown.length)} live {...rest} />;
}

/** What else a question can take along, behind one plus: files for the project itself, and the skills and servers that go with every one. */
function AddMenu({ onFiles, onKit, onLater, resets }: { onFiles: () => void; onKit: () => void; /** Left out while there is nothing to send. */ onLater?: (at: number) => void; resets?: number }) {
  const [inside, setInside] = useState<"" | "kit" | "later">("");
  const { skills, servers } = kit.use();
  const p = prefs.use();
  const count = skills.filter((s) => p.skills.includes(s.id)).length + servers.filter((s) => p.servers.includes(s.id)).length;
  const row = (id: string, name: string, on: boolean, flip: (id: string) => void) => (
    <button
      key={id}
      type="button"
      role="menuitemcheckbox"
      aria-checked={on}
      // Several are often switched in one go: the menu stays.
      onClick={(e) => {
        e.stopPropagation();
        flip(id);
      }}
    >
      <Tick size={15} /> <span>{name}</span>
    </button>
  );
  return (
    <Menu label={tr("Add to the question")} className="icon-btn" icon={<IconPlus size={19} strokeWidth={1.75} />} onOpen={() => setInside("")}>
      {!inside ? (
        <>
          <Item icon={<IconFolderPlus size={16} strokeWidth={1.75} />} act={onFiles}>
            {tr("Add files to the project")}
          </Item>
          <button
            type="button"
            role="menuitem"
            aria-haspopup="menu"
            onClick={(e) => {
              e.stopPropagation();
              setInside("kit");
            }}
          >
            <IconPuzzle size={16} strokeWidth={1.75} /> <span>{count ? tr("Skills and servers, {0} on", count) : tr("Skills and servers")}</span> <IconChevronRight size={15} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            role="menuitem"
            aria-haspopup="menu"
            disabled={!onLater}
            title={onLater ? undefined : tr("Write the question first")}
            onClick={(e) => {
              e.stopPropagation();
              setInside("later");
            }}
          >
            <IconSendClock size={16} strokeWidth={1.75} /> <span>{tr("Send later")}</span> <IconChevronRight size={15} strokeWidth={1.75} />
          </button>
        </>
      ) : inside === "later" ? (
        <Times resets={resets} onPick={(at) => onLater?.(at)} />
      ) : (
        <>
          <div className="cd-kit-list">
            {servers.length > 0 && <p>{tr("MCP servers")}</p>}
            {servers.map((s) => row(s.id, s.name, p.servers.includes(s.id), flipServer))}
            <p>{tr("Skills")}</p>
            {skills.map((s) => row(s.id, tr(s.name), p.skills.includes(s.id), flipSkill))}
          </div>
          <button type="button" role="menuitem" onClick={onKit}>
            <IconSettings size={16} strokeWidth={1.75} /> <span>{tr("Add or change them")}</span>
          </button>
        </>
      )}
    </Menu>
  );
}

function Composer({ busy, chat, resets, files = [], blind, note, onSend, onStop, onKit, children }: { onKit: () => void; /** Why the model can’t be asked, over the box. Until it goes nothing is sent. */ note?: React.ReactNode; busy: boolean; chat?: string; /** When a used-up plan goes on. */ resets?: number; files?: CodeFile[]; /** The name of a model that can't see. */ blind?: string; onSend: (t: string, use?: string[], source?: Element | null) => void; onStop: () => void; children: React.ReactNode }) {
  const [text, setText] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  // Words another part of the page puts in: they follow what is already written.
  const given = draft.use();
  const [taken, setTaken] = useState(given.n);
  if (taken !== given.n) {
    setTaken(given.n);
    setText((t) => (t.trim() ? `${t.trimEnd()}\n${given.text}` : given.text));
  }
  useEffect(() => {
    const el = area.current;
    if (!given.n || !el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [given.n]);
  const pick = useRef<HTMLInputElement>(null);
  const pickProject = useRef<HTMLInputElement>(null);
  const { skills } = kit.use();
  const { shots, docs, reading } = pinned.use();
  /** There is something to send, and all of it is there. */
  const full = !note && !reading.length && Boolean(text.trim() || shots.length || docs.length);
  const { enter } = prefs.use();
  /** Skills for the next question only. */
  const [use, setUse] = useState<string[]>([]);
  const [at, setAt] = useState(0);
  /** The list was closed with Escape, for this one word. */
  const [shut, setShut] = useState("");
  const list = useId();
  // What is being said stands in the box as it comes, after what was written before.
  const voice = useDictation({
    before: () => text,
    files: () => files.map((f) => f.path),
    onText: (said, heard) => {
      setText((t) => after(t, said));
      if (said !== heard) toast(tr("Written out"), { undo: () => setText((t) => t.replace(said, () => heard)) });
      // On to editing or Enter. Not on a phone: its keyboard would jump up.
      if (matchMedia("(pointer: fine)").matches) focusEnd.current = true;
    },
  });
  const focusEnd = useRef(false);
  const speaking = voice.state !== "off";
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    // The newest words stay in view.
    if (speaking) el.scrollTop = el.scrollHeight;
    else if (focusEnd.current) {
      focusEnd.current = false;
      el.focus({ preventScroll: true });
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, [speaking, voice.words, text]);
  useEffect(() => {
    // The key that was pressed is gone. A phone shows no keyboard for a box one can't write in.
    if (speaking) area.current?.focus({ preventScroll: true });
  }, [speaking]);
  const slash = /^\/([\w-]*)$/.exec(text);
  const found = slash && text !== shut ? skills.filter((s) => !use.includes(s.id) && `${s.id} ${s.name}`.toLowerCase().includes(slash[1].toLowerCase())).sort((a, b) => Number(b.id.startsWith(slash[1])) - Number(a.id.startsWith(slash[1]))) : [];
  const now = Math.min(at, found.length - 1);
  const addSkill = (id: string) => {
    setUse((u) => [...u, id]);
    setText("");
    setAt(0);
  };
  /** What goes out, and an empty box. */
  const out = () => {
    // Typed out by hand it counts the same as picked from the list.
    const typed = /^\/([\w-]+)\s+(\S[\s\S]*)$/.exec(text.trim());
    const named = typed && skills.find((s) => s.id === typed[1]);
    setText("");
    setUse([]);
    return { said: named ? typed[2] : text, skills: [...new Set([...use, ...(named ? [named.id] : [])])] };
  };
  const go = () => {
    if (!full) return;
    const { said, skills } = out();
    onSend(said, skills, area.current);
  };
  const goLater = (at: number) => {
    const { said, skills } = out();
    sendLater(said, skills, at);
  };
  const toProject = async (files: File[]) => {
    const { files: good, bad } = await readFiles(files);
    if (good.length) toast(addFiles(good) === 1 ? tr("{0} is in the project", good[0].path) : tr("In the project now: {0}", many(good.length, "file")));
    if (bad.length) toast.error(tr("Left out: {0}{1}", bad.slice(0, 3).join(", "), bad.length > 3 ? ` ${tr("and {0} more", bad.length - 3)}` : ""));
  };
  return (
    <div className="cd-box">
      <Kropla rim={20} bend={20} blur={3} />
      {found.length > 0 && (
        <ul id={list} className="cd-slash" role="listbox" aria-label={tr("Skills")}>
          {found.map((s, i) => (
            <li
              key={s.id}
              id={`${list}-${i}`}
              role="option"
              aria-selected={i === now}
              ref={(el) => {
                if (i === now) el?.scrollIntoView({ block: "nearest" });
              }}
              onPointerMove={() => i !== now && setAt(i)}
              // The box keeps the focus.
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => addSkill(s.id)}
            >
              <b>/{s.id}</b>
              <span>{tr(s.about || s.name)}</span>
            </li>
          ))}
        </ul>
      )}
      {chat && <Waiting chat={chat} busy={busy} />}
      {note}
      {use.length > 0 && (
        <ul className="cd-using" aria-label={tr("For this question")}>
          {use.map((id) => (
            <li key={id}>
              <button type="button" aria-label={tr("Without {0}", tr(skills.find((s) => s.id === id)?.name ?? id))} onClick={() => setUse(use.filter((x) => x !== id))}>
                {tr(skills.find((s) => s.id === id)?.name ?? id)} <IconX size={13} strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {shots.length + docs.length + reading.length > 0 && (
        <ul className="cd-pics cd-pinned" aria-label={tr("Goes along with the question")}>
          {docs.map((d) => (
            <li key={d.name}>
              <DocChip doc={d} />
              <button type="button" aria-label={tr("Take {0} out", d.name)} onClick={() => pinned.set({ docs: docs.filter((x) => x !== d) })}>
                <IconX size={13} strokeWidth={2} />
              </button>
            </li>
          ))}
          {shots.map((x, n) => (
            <li key={n}>
              <Thumb shot={x} />
              <button type="button" aria-label={tr("Take the picture out")} onClick={() => pinned.set({ shots: shots.filter((_, i) => i !== n) })}>
                <IconX size={13} strokeWidth={2} />
              </button>
            </li>
          ))}
          {reading.map((name) => (
            <li key={`reading ${name}`}>
              <Opening name={name} />
            </li>
          ))}
        </ul>
      )}
      {shots.length > 0 && blind && (
        <p className="cd-blind" role="status">
          {tr("{0} can’t see pictures. It only gets their names.", blind)}
        </p>
      )}
      <textarea
        ref={area}
        rows={1}
        role="combobox"
        aria-expanded={found.length > 0}
        aria-autocomplete="list"
        aria-controls={found.length ? list : undefined}
        aria-activedescendant={found.length ? `${list}-${now}` : undefined}
        value={speaking ? after(text, voice.words) : text}
        readOnly={speaking}
        data-voice={speaking ? voice.state : undefined}
        placeholder={speaking ? HEARS[voice.state] : busy ? tr("Write what comes next") : tr("Describe it, or say what to change")}
        aria-label={tr("Message")}
        onChange={(e) => {
          setText(e.target.value);
          setAt(0);
        }}
        onPaste={(e) => {
          const files = [...e.clipboardData.files];
          if (!files.length) return;
          e.preventDefault();
          void attach(files);
        }}
        onKeyDown={(e) => {
          if (speaking) return;
          if (found.length && !e.nativeEvent.isComposing) {
            const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
            if (step) setAt((now + step + found.length) % found.length);
            else if (e.key === "Escape") setShut(text);
            else if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) addSkill(found[now].id);
            if (step || e.key === "Escape" || e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) return e.preventDefault();
          }
          if (e.key === "Backspace" && !text && use.length) return setUse(use.slice(0, -1));
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || (!enter && !e.ctrlKey && !e.metaKey)) return;
          e.preventDefault();
          go();
        }}
      />
      {speaking ? (
        <VoiceRow voice={voice} />
      ) : (
        <div className="cd-box-row">
          <button type="button" className="icon-btn" aria-label={tr("Add photos or files")} title={tr("Add photos or files")} onClick={() => pick.current?.click()}>
            <IconPaperclip size={18} strokeWidth={1.75} />
          </button>
          <AddMenu onFiles={() => pickProject.current?.click()} onKit={onKit} onLater={full ? goLater : undefined} resets={resets} />
          {[
            { ref: pick, give: attach },
            { ref: pickProject, give: toProject },
          ].map(({ ref, give }, n) => (
            <input
              key={n}
              ref={ref}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                void give([...(e.target.files ?? [])]);
                e.target.value = "";
              }}
            />
          ))}
          {children}
          <button type="button" className="icon-btn cd-mic" aria-label={tr("Dictate")} title={tr("Dictate")} onClick={voice.start}>
            <IconMicrophone size={17} strokeWidth={1.75} />
          </button>
          {busy && full && (
            <button type="button" className="cd-send" onClick={go} aria-label={tr("Send it after this answer")} title={tr("Send it after this answer")}>
              <IconArrowUp size={18} strokeWidth={2} />
            </button>
          )}
          {busy ? (
            <button type="button" className="cd-send" data-stop onClick={onStop} aria-label={tr("Stop")}>
              <IconPlayerStopFilled size={14} />
            </button>
          ) : (
            <button type="button" className="cd-send" onClick={go} disabled={!full} aria-label={enter ? tr("Send") : tr("Send, Ctrl Enter")} title={enter ? undefined : tr("Send, Ctrl Enter")}>
              <IconArrowUp size={18} strokeWidth={2} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const HEARS: Record<Dictation["state"], string> = { off: "", ready: "Getting ready", asking: "Allow the microphone", on: "Speak, I write it down", tidy: "" };
const after = (text: string, more: string) => (more && text.trim() ? `${text.trimEnd()} ${more}` : more || text);

/** While one speaks: throw it away, the voice, and done. */
function VoiceRow({ voice }: { voice: Dictation }) {
  const tidy = voice.state === "tidy";
  return (
    <div className="cd-box-row cd-voice" role="group" aria-label={tr("Dictation")}>
      <button type="button" className="icon-btn" aria-label={tidy ? tr("Keep the words as heard") : tr("Throw it away")} title={tidy ? tr("Keep the words as heard") : tr("Throw it away (Escape)")} onClick={voice.cancel}>
        <IconX size={17} strokeWidth={1.75} />
      </button>
      {tidy ? <p>{tr("Putting it into good words")}</p> : <Meter hearing={voice.hearing} live={voice.state === "on"} />}
      {voice.state === "on" && <Clock />}
      <span className="sr-only" role="status">
        {tidy ? tr("Putting it into good words") : voice.state === "on" ? tr("Listening") : tr(HEARS[voice.state])}
      </span>
      <button type="button" className="cd-send" onClick={voice.finish} disabled={tidy} aria-busy={tidy} aria-label={tr("Done speaking")} title={tr("Done (Enter)")}>
        <IconCheck size={18} strokeWidth={2} />
      </button>
    </div>
  );
}
