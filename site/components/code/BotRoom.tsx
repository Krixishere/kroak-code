"use client";

import { useEffect, useId, useRef, useState } from "react";
import { IconArrowUp, IconExternalLink, IconMore, IconPhoto, IconSmilePlus, IconUser, IconUserMinus, IconUserPlus, IconX } from "@/components/keyline";
import Select from "@/components/kropla/Select";
import { pictureAddress } from "@/lib/code/project";
import { buildRoom, readChoices, readCommands, readMessage, readModal, type Card, type Command, type Modal, type Option, type Part, type RoomMessage, type Runs } from "@/lib/code/room";
import type { CodeFile } from "@/lib/code/shared";
import { Item, Menu } from "./bits";
import type { Line } from "./Preview";
import { locale, many, tr } from "@/lib/code/i18n";
import Md from "./Md";

type Entry = { k: "note"; id: string; text: string } | { k: "message"; id: string; m: RoomMessage };
type Bot = { is: "starting" | "running" | "online" | "stopped"; name: string; status: string; why: string };
type Act = { do: string } & Record<string, unknown>;
const BEGIN: Bot = { is: "starting", name: "Your bot", status: "", why: "" };
/** What one run may send before it is taken for a loop that never ends. */
const ENOUGH = 6000;
const EMOJI = ["👍", "❤️", "😂", "🎉", "✅", "👀"];

/**
 * The test room: a channel with the bot in it, played by public/bot-room.js in a closed frame. Nothing here reaches
 * Discord, and everything the frame says is read as plain words before it is drawn.
 */
export default function BotRoom({ kind, files, onLine, onStart }: { kind: Exclude<Runs, "python">; /** A new list is a new run. */ files: CodeFile[]; onLine: (l: Omit<Line, "id" | "times">) => void; onStart: () => void }) {
  const id = useId();
  const [now, setNow] = useState({ files, n: 0 });
  const [page, setPage] = useState<{ run: string; html: string } | null>(null);
  const [list, setList] = useState<Entry[]>([]);
  const [bot, setBot] = useState(BEGIN);
  const [commands, setCommands] = useState<Command[]>([]);
  const [typing, setTyping] = useState(false);
  const [modal, setModal] = useState<Modal | null>(null);
  const [choices, setChoices] = useState<{ n: number; list: { name: string; value: string }[] }>({ n: 0, list: [] });
  if (now.files !== files) {
    setNow({ files, n: now.n + 1 });
    setList([]);
    setBot(BEGIN);
    setCommands([]);
    setTyping(false);
    setModal(null);
  }
  const run = `${id}${now.n}`;
  const frame = useRef<HTMLIFrameElement>(null);
  const heard = useRef({ onLine, onStart });
  useEffect(() => {
    heard.current = { onLine, onStart };
  });

  useEffect(() => {
    let off = false;
    heard.current.onStart();
    buildRoom(now.files, run).then(
      (r) => {
        if (off) return;
        for (const text of r?.bad ?? []) heard.current.onLine({ level: "error", text });
        if (r) setPage({ run, html: r.page });
      },
      (e) => {
        if (off) return;
        heard.current.onLine({ level: "error", text: e instanceof Error ? e.message : String(e) });
        setBot({ ...BEGIN, is: "stopped", why: tr("It couldn’t be started") });
      },
    );
    return () => {
      off = true;
    };
  }, [now.files, run]);

  useEffect(() => {
    let count = 0;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    // What comes in a burst is drawn once.
    let waiting: ((l: Entry[]) => Entry[])[] = [];
    let soon = 0;
    const change = (f: (l: Entry[]) => Entry[]) => {
      waiting.push(f);
      soon ||= window.setTimeout(() => {
        const all = waiting;
        waiting = [];
        soon = 0;
        setList((l) => all.reduce((x, g) => g(x), l).slice(-150));
      }, 24);
    };
    const note = (text: string) => change((l) => [...l, { k: "note", id: `n${count}`, text }]);
    const hear = (e: MessageEvent) => {
      const d = e.data as Record<string, unknown> | null;
      if (!d || e.source !== frame.current?.contentWindow) return;
      if (d.krixPreview === run) {
        if (typeof d.text !== "string" || !["log", "warn", "error"].includes(d.level as string) || ++count > ENOUGH) return;
        return heard.current.onLine({ level: d.level as Line["level"], text: d.text.slice(0, 2000) });
      }
      if (d.krixRoom !== run) return;
      if (++count > ENOUGH) {
        if (count === ENOUGH + 1) {
          setPage(null);
          setBot((b) => ({ ...b, is: "stopped", why: tr("Stopped here: it never stops sending") }));
        }
        return;
      }
      const text = typeof d.text === "string" ? d.text.slice(0, 300) : "";
      switch (d.t) {
        case "message": {
          const m = readMessage(d.m);
          if (m.bot) setTyping(false);
          return change((l) => (l.some((x) => x.id === m.id) ? l.map((x) => (x.id === m.id ? { k: "message", id: m.id, m } : x)) : [...l, { k: "message", id: m.id, m }]));
        }
        case "delete":
          return change((l) => l.filter((x) => x.id !== d.id));
        case "note":
          return note(text);
        case "typing":
          setTyping(true);
          clearTimeout(quiet);
          quiet = setTimeout(() => setTyping(false), 9000);
          return;
        case "commands":
          return setCommands(readCommands(d.list));
        case "choices":
          return setChoices({ n: Number(d.n) || 0, list: readChoices(d.list) });
        case "modal":
          return setModal(readModal(d.modal));
        case "status":
          return setBot((b) => ({ ...b, status: text }));
        case "started":
          return setBot((b) => (b.is === "starting" ? { ...b, is: "running" } : b));
        case "ready":
          return setBot((b) => ({ ...b, is: "online", name: typeof d.name === "string" ? d.name.slice(0, 60) : b.name }));
        case "stopped":
          return setBot((b) => ({ ...b, is: "stopped", why: text }));
      }
    };
    window.addEventListener("message", hear);
    return () => {
      window.removeEventListener("message", hear);
      clearTimeout(quiet);
      clearTimeout(soon);
    };
  }, [run]);

  const act = (what: Act) => frame.current?.contentWindow?.postMessage({ krixRoom: run, ...what }, "*");
  const said = { starting: tr("Starting"), running: kind === "bot" ? tr("Running, not signed in") : tr("Running"), online: bot.status || tr("Online"), stopped: bot.why || tr("Stopped") }[bot.is];

  return (
    <div className="cd-bot" data-kind={kind}>
      {/* Out of sight, but not hidden: a hidden frame has its timers slowed down. */}
      {page?.run === run && <iframe key={run} ref={frame} className="cd-bot-frame" title={tr("The bot, running")} sandbox="allow-scripts" srcDoc={page.html} referrerPolicy="no-referrer" tabIndex={-1} aria-hidden="true" />}
      <header className="cd-bot-top">
        <span data-is={bot.is} role="status">
          <i aria-hidden="true" />
          <b>{kind === "bot" ? tr(bot.name) : tr("The script")}</b> {said}
        </span>
        {kind === "bot" && (
          <Menu label={tr("Let something happen")} icon={<IconMore size={16} />}>
            <Item icon={<IconUserPlus size={16} strokeWidth={1.75} />} act={() => act({ do: "join" })}>
              {tr("Somebody joins")}
            </Item>
            <Item icon={<IconUserMinus size={16} strokeWidth={1.75} />} act={() => act({ do: "leave" })}>
              {tr("Somebody leaves")}
            </Item>
          </Menu>
        )}
      </header>
      {kind === "bot" && (
        <>
          <Talk list={list} typing={typing && bot.is === "online"} name={bot.name} files={files} act={act} hint={bot.is === "online" ? commands : null} onHide={(gone) => setList((l) => l.filter((x) => x.id !== gone))} />
          <Write key={run} commands={commands} choices={choices} name={bot.name} ready={bot.is === "online"} act={act} />
          {modal && <Form key={modal.id + run} modal={modal} onClose={() => setModal(null)} onSend={(values) => act({ do: "submit", id: modal.id, values })} />}
        </>
      )}
    </div>
  );
}

// ---------- what was said ----------

const time = (at: number) => new Date(at).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", hour12: false });

function Talk({ list, typing, name, files, act, hint, onHide }: { list: Entry[]; typing: boolean; name: string; files: CodeFile[]; act: (a: Act) => void; hint: Command[] | null; onHide: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useEffect(() => {
    if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [list, typing]);
  return (
    <div
      ref={box}
      className="cd-bot-talk"
      tabIndex={0}
      role="log"
      aria-label={tr("Test channel")}
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
      }}
    >
      {!list.length && (
        <p className="cd-bot-hint">
          <b>{tr("A test channel, played in your browser")}</b>
          {tr("No token, no server, and nothing reaches Discord.")} {hint?.length ? (hint.length === 1 ? tr("Type / for its command, or write a message.") : tr("Type / for its {0}, or write a message.", many(hint.length, "command"))) : tr("Write a message and see what the bot does.")}
        </p>
      )}
      {list.map((x, i) => {
        if (x.k === "note") return <p key={x.id} className="cd-bot-note">{x.text}</p>;
        const before = list[i - 1];
        const same = before?.k === "message" && !x.m.to && !x.m.place && before.m.name === x.m.name && before.m.place === x.m.place && x.m.at - before.m.at < 300_000;
        return <Said key={x.id} m={x.m} same={same} files={files} act={act} onHide={onHide} />;
      })}
      {typing && (
        <p className="cd-bot-note" data-typing>
          {name} {tr("is typing")}
        </p>
      )}
    </div>
  );
}

function Said({ m, same, files, act, onHide }: { m: RoomMessage; same: boolean; files: CodeFile[]; act: (a: Act) => void; onHide: (id: string) => void }) {
  const press = (id: string, values?: string[]) => act({ do: "press", message: m.id, id, values });
  return (
    <article className="cd-said" data-same={same} data-bot={m.bot}>
      {m.to && (
        <p className="cd-said-to">
          <b>{m.to.name}</b> <span>{m.to.text}</span>
        </p>
      )}
      {!same && (
        <span className="cd-said-face" aria-hidden="true">
          {m.name[0]?.toUpperCase()}
        </span>
      )}
      <div className="cd-said-in">
        {!same && (
          <header>
            <b>{m.name}</b>
            {m.bot && <em>{tr("Bot")}</em>}
            <time>{time(m.at)}</time>
            {m.place && <span>{m.place}</span>}
          </header>
        )}
        {m.thinking && <p className="cd-quiet">{tr("Thinking")}</p>}
        {m.text && <Md text={m.text} />}
        {m.cards.map((c, i) => (
          <Embed key={i} c={c} files={files} />
        ))}
        {m.files.map((f, i) => (
          <Pic key={i} src={`attachment://${f}`} files={files} />
        ))}
        {m.parts.map((p, i) => (
          <Piece key={i} p={p} files={files} press={press} />
        ))}
        {m.reactions.length > 0 && (
          <div className="cd-said-reacts">
            {m.reactions.map((r) => (
              <button key={r.emoji} type="button" aria-pressed={r.me} aria-label={`${r.emoji}, ${r.count}`} onClick={() => act({ do: "react", message: m.id, emoji: r.emoji })}>
                {r.emoji} {r.count}
              </button>
            ))}
          </div>
        )}
        {(m.edited || m.onlyYou) && (
          <small>
            {m.edited && `${tr("Edited.")} `}
            {m.onlyYou && (
              <>
                {tr("Only you can see this.")}{" "}
                <button type="button" onClick={() => onHide(m.id)}>
                  {tr("Dismiss")}
                </button>
              </>
            )}
          </small>
        )}
      </div>
      {!m.onlyYou && (
        <Menu label={tr("React")} className="icon-btn cd-said-more" icon={<IconSmilePlus size={16} strokeWidth={1.75} />}>
          <div className="cd-emoji">
            {EMOJI.map((e) => (
              <button key={e} type="button" role="menuitem" onClick={() => act({ do: "react", message: m.id, emoji: e })}>
                {e}
              </button>
            ))}
          </div>
        </Menu>
      )}
    </article>
  );
}

/** A picture of the project is shown; one from the web is only named, because looking at a test must not call anywhere. */
function Pic({ src, files, small }: { src: string; files: CodeFile[]; small?: boolean }) {
  const own = src.replace(/^attachment:\/\//, "");
  const f = files.find((x) => x.path === own || x.path.endsWith(`/${own}`));
  const to = (f && pictureAddress(f)) || (/^data:image\/(svg\+xml|png|jpe?g|gif|webp)[;,]/.test(src) ? src : null);
  // eslint-disable-next-line @next/next/no-img-element -- held in the browser
  if (to) return <img className="cd-said-pic" data-small={small} src={to} alt={f?.path ?? ""} />;
  let host = own;
  try {
    host = new URL(src).host || own;
  } catch {
    /* the name of a file */
  }
  return (
    <span className="cd-said-nopic" data-small={small} title={own}>
      <IconPhoto size={16} strokeWidth={1.75} /> {!small && host}
    </span>
  );
}

const tone = (c: number | null) => (c === null ? undefined : ({ "--tone": `#${c.toString(16).padStart(6, "0")}` } as React.CSSProperties));

function Embed({ c, files }: { c: Card; files: CodeFile[] }) {
  return (
    <section className="cd-embed" style={tone(c.color)}>
      <div>
        {c.author && <small>{c.author}</small>}
        {c.title && (
          <h5>
            {c.url ? (
              <a href={c.url} target="_blank" rel="noreferrer noopener">
                {c.title.replace(/\*\*/g, "")}
              </a>
            ) : (
              c.title.replace(/\*\*/g, "")
            )}
          </h5>
        )}
        {c.text && <Md text={c.text} />}
        {c.fields.length > 0 && (
          <dl>
            {c.fields.map((f, i) => (
              <div key={i} data-inline={f.inline}>
                <dt>{f.name.replace(/\*\*/g, "")}</dt>
                <dd>
                  <Md text={f.text} />
                </dd>
              </div>
            ))}
          </dl>
        )}
        {c.image && <Pic src={c.image} files={files} />}
        {c.footer && <footer>{c.footer}</footer>}
      </div>
      {c.thumb && <Pic src={c.thumb} files={files} small />}
    </section>
  );
}

function Piece({ p, files, press }: { p: Part; files: CodeFile[]; press: (id: string, values?: string[]) => void }): React.ReactNode {
  const inside = (l: Part[]) => l.map((x, i) => <Piece key={i} p={x} files={files} press={press} />);
  switch (p.k) {
    case "row":
      return <div className="cd-part-row">{inside(p.items)}</div>;
    case "box":
      return (
        <section className="cd-embed cd-part-box" style={tone(p.color ?? null)}>
          <div>{inside(p.items)}</div>
        </section>
      );
    case "section":
      return (
        <div className="cd-part-section">
          <div>{inside(p.items)}</div>
          {p.side && inside([p.side])}
        </div>
      );
    case "text":
      return <Md text={p.text} />;
    case "line":
      return <hr />;
    case "pics":
      return (
        <div className="cd-part-pics">
          {p.items.map((s, i) => (
            <Pic key={i} src={s} files={files} />
          ))}
        </div>
      );
    case "button":
      return p.url ? (
        <a className="cd-press" data-off={p.off} href={p.off ? undefined : p.url} target="_blank" rel="noreferrer noopener">
          {p.emoji} {p.label} <IconExternalLink size={14} strokeWidth={1.75} />
        </a>
      ) : (
        <button type="button" className="cd-press" data-style={p.style} disabled={p.off} onClick={() => press(p.id)}>
          {p.emoji} {p.label}
        </button>
      );
    case "select":
      return <Pick key={p.id + p.options.map((o) => o.value).join()} p={p} press={press} />;
  }
}

/** A menu of the bot's: one choice answers at once, several wait for the button. */
function Pick({ p, press }: { p: Extract<Part, { k: "select" }>; press: (id: string, values?: string[]) => void }) {
  const [on, setOn] = useState<string[]>(p.options.filter((o) => o.on).map((o) => o.value));
  const name = (o: (typeof p.options)[number]) => `${o.emoji} ${o.label}`.trim();
  if (p.off) return <span className="cd-press" data-off="true">{p.label}</span>;
  if (p.max <= 1)
    return (
      <Select
        label={p.label}
        className="cd-bot-pick"
        value={on[0] ?? ""}
        onChange={(v) => {
          if (!v) return;
          setOn([v]);
          press(p.id, [v]);
        }}
        options={[...(on.length ? [] : [{ value: "", label: p.label }]), ...p.options.map((o) => ({ value: o.value, label: name(o) }))]}
      />
    );
  return (
    <fieldset className="cd-part-many">
      <legend>{p.label}</legend>
      {p.options.map((o) => (
        <button key={o.value} type="button" aria-pressed={on.includes(o.value)} disabled={!on.includes(o.value) && on.length >= p.max} onClick={() => setOn(on.includes(o.value) ? on.filter((v) => v !== o.value) : [...on, o.value])}>
          {name(o)}
        </button>
      ))}
      <button type="button" className="cd-press" data-style={1} disabled={on.length < p.min} onClick={() => press(p.id, on)}>
        {tr("Choose")} {on.length || ""}
      </button>
    </fieldset>
  );
}

// ---------- the box to write in ----------

const nameOf = (c: Command) => [c.name, c.group, c.sub].filter(Boolean).join(" ");

function Write({ commands, choices, name, ready, act }: { commands: Command[]; choices: { n: number; list: { name: string; value: string }[] }; name: string; ready: boolean; act: (a: Act) => void }) {
  const [text, setText] = useState("");
  const [as, setAs] = useState<"krix" | "Mia">("krix");
  const [on, setOn] = useState<Command | null>(null);
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useId();
  const slash = text.startsWith("/") ? text.slice(1).toLowerCase() : null;
  const found = slash === null ? [] : commands.filter((c) => nameOf(c).includes(slash.trim()));
  const now = Math.min(at, found.length - 1);
  const call = (c: Command) => {
    setText("");
    setAt(0);
    // Nothing to fill in: it goes at once.
    if (c.options.length) setOn(c);
    else act({ do: "command", name: c.name, group: c.group || null, sub: c.sub || null, values: {} });
  };
  const go = () => {
    if (!ready || !text.trim()) return;
    if (found.length && slash !== null) return call(found[now]);
    act({ do: "say", text: text.trim(), as });
    setText("");
  };
  if (on)
    return (
      <Fill
        key={nameOf(on)}
        command={on}
        choices={choices}
        act={act}
        onDone={() => {
          setOn(null);
          requestAnimationFrame(() => input.current?.focus());
        }}
      />
    );
  return (
    <div className="cd-bot-write">
      {slash !== null && (
        <ul id={list} className="cd-slash" role="listbox" aria-label={tr("Commands")}>
          {found.map((c, i) => (
            <li key={nameOf(c)} id={`${list}-${i}`} role="option" aria-selected={i === now} ref={(el) => void (i === now && el?.scrollIntoView({ block: "nearest" }))} onPointerMove={() => i !== now && setAt(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => call(c)}>
              <b>/{nameOf(c)}</b>
              <span>{c.about}</span>
            </li>
          ))}
          {!found.length && <li role="option" aria-selected={false} aria-disabled="true"><span>{commands.length ? tr("No command begins like this") : tr("This bot has no slash commands")}</span></li>}
        </ul>
      )}
      <button type="button" className="icon-btn" aria-label={tr("You write as {0}. Change it", as)} title={tr("You write as {0}", as)} onClick={() => setAs(as === "krix" ? "Mia" : "krix")}>
        <IconUser size={16} strokeWidth={1.75} />
        <small>{as}</small>
      </button>
      <input
        ref={input}
        value={text}
        maxLength={2000}
        disabled={!ready}
        placeholder={ready ? tr("Message, @{0} or /", name) : tr("The bot isn’t online")}
        aria-label={tr("Write in the test channel")}
        role="combobox"
        aria-expanded={slash !== null}
        aria-controls={slash !== null ? list : undefined}
        aria-activedescendant={found.length ? `${list}-${now}` : undefined}
        autoComplete="off"
        onChange={(e) => {
          setText(e.target.value);
          setAt(0);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          const by = found.length ? (e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0) : 0;
          if (by) setAt((now + by + found.length) % found.length);
          else if (e.key === "Enter") go();
          else if (e.key === "Tab" && found.length && slash !== null) call(found[now]);
          else if (e.key === "Escape" && slash !== null) setText("");
          else return;
          e.preventDefault();
        }}
      />
      <button type="button" className="cd-send" aria-label={tr("Send")} disabled={!ready || !text.trim()} onClick={go}>
        <IconArrowUp size={17} strokeWidth={2} />
      </button>
    </div>
  );
}

/** What a command wants to know, one field each. */
function Fill({ command, choices, act, onDone }: { command: Command; choices: { n: number; list: { name: string; value: string }[] }; act: (a: Act) => void; onDone: () => void }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [missing, setMissing] = useState("");
  /** Which question for choices is the newest, and for which field. */
  const [asked, setAsked] = useState({ n: 0, name: "" });
  const where = { name: command.name, group: command.group || null, sub: command.sub || null };
  const sent = () => Object.fromEntries(Object.entries(values).filter(([, v]) => v !== ""));
  const set = (o: Option, v: string) => {
    const next = { ...values, [o.name]: v };
    setValues(next);
    setMissing("");
    if (o.live) {
      const n = asked.n + 1;
      setAsked({ n, name: o.name });
      act({ do: "complete", ...where, values: next, option: o.name, n });
    }
  };
  return (
    <form
      className="cd-bot-fill"
      onKeyDown={(e) => e.key === "Escape" && onDone()}
      onSubmit={(e) => {
        e.preventDefault();
        const o = command.options.find((x) => x.needed && !values[x.name]);
        if (o) return setMissing(o.name);
        act({ do: "command", ...where, values: sent() });
        onDone();
      }}
    >
      <header>
        <b>/{nameOf(command)}</b>
        <span>{command.about}</span>
        <button type="button" className="icon-btn" aria-label={tr("Leave the command")} onClick={onDone}>
          <IconX size={15} strokeWidth={2} />
        </button>
      </header>
      {command.options.map((o, i) => {
        const options = o.type === 5 ? [{ name: tr("Yes"), value: "true" }, { name: tr("No"), value: "false" }] : o.choices;
        const label = `${o.name}${o.needed ? "" : tr(", if you like")}`;
        return (
          <div key={o.name} className="cd-fill-one">
            <label htmlFor={options ? undefined : `fill-${o.name}`}>
              <b>{label}</b> <span>{o.about}</span>
            </label>
            {options ? (
              <Select label={o.name} className="cd-bot-pick" value={values[o.name] ?? ""} onChange={(v) => set(o, v)} options={[{ value: "", label: o.needed ? tr("Choose") : tr("Nothing") }, ...options.map((c) => ({ value: c.value, label: c.name }))]} />
            ) : (
              <input id={`fill-${o.name}`} className="field" autoFocus={i === 0} autoComplete="off" value={values[o.name] ?? ""} inputMode={o.type === 4 || o.type === 10 ? "decimal" : undefined} aria-invalid={missing === o.name} onFocus={() => o.live && set(o, values[o.name] ?? "")} onChange={(e) => set(o, o.type === 4 || o.type === 10 ? e.target.value.replace(/[^\d.-]/g, "") : e.target.value)} />
            )}
            {o.live && asked.name === o.name && choices.n === asked.n && choices.list.length > 0 && (
              <div className="cd-fill-help">
                {choices.list.slice(0, 8).map((c) => (
                  <button key={c.value} type="button" onClick={() => setValues({ ...values, [o.name]: c.value })}>
                    {c.name}
                  </button>
                ))}
              </div>
            )}
            {missing === o.name && <em role="alert">{tr("The bot needs this one")}</em>}
          </div>
        );
      })}
      <button type="submit" className="btn btn-light">
        {tr("Send the command")}
      </button>
    </form>
  );
}

/** A form the bot opens. */
function Form({ modal, onSend, onClose }: { modal: Modal; onSend: (values: Record<string, string>) => void; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(modal.fields.map((f) => [f.id, f.value || (f.options?.[0]?.value ?? "")])));
  useEffect(() => box.current?.showModal(), []);
  return (
    <dialog ref={box} className="cd-sheet-window cd-bot-form" aria-label={modal.title} onClose={onClose} onClick={(e) => e.target === e.currentTarget && box.current?.close()}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSend(values);
          box.current?.close();
        }}
      >
        <header>
          <h3>{modal.title}</h3>
          <button type="button" className="icon-btn" aria-label={tr("Close")} onClick={() => box.current?.close()}>
            <IconX size={17} strokeWidth={2} />
          </button>
        </header>
        {modal.fields.map((f, i) => (
          <label key={f.id}>
            <b>{f.label || f.id}</b>
            {f.options ? (
              <Select label={f.label} className="cd-bot-pick" value={values[f.id]} onChange={(v) => setValues({ ...values, [f.id]: v })} options={f.options} />
            ) : f.long ? (
              <textarea className="field" autoFocus={i === 0} rows={4} required={f.needed} placeholder={f.about} value={values[f.id]} onChange={(e) => setValues({ ...values, [f.id]: e.target.value })} />
            ) : (
              <input className="field" autoFocus={i === 0} required={f.needed} placeholder={f.about} value={values[f.id]} onChange={(e) => setValues({ ...values, [f.id]: e.target.value })} />
            )}
          </label>
        ))}
        <button type="submit" className="btn btn-light">
          {tr("Submit")}
        </button>
      </form>
    </dialog>
  );
}
