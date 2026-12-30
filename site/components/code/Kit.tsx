"use client";

import { useEffect, useRef, useState } from "react";
import { IconKey, IconPlus, IconRefresh, IconServer, IconUpload, IconX } from "@/components/keyline";
import Switch from "@/components/kropla/Switch";
import { Hold } from "@/components/ui/Buttons";
import { addServerAction, dropServerAction, dropSkillAction, lookAgainAction, saveSkillAction, setToolsAction } from "@/app/admin/code-actions";
import { flipServer, flipSkill, kit, weigh } from "@/lib/code/kit-client";
import { LIMIT, readSkillFile, type Kit as KitType, type McpServer, type Skill } from "@/lib/code/shared";
import { prefs } from "@/lib/code/store";
import { withPasskey } from "@/lib/stepup-client";
import { sayTokens, tokensIn } from "@/lib/tally";
import { toast } from "@/lib/toast";
import { Working } from "./bits";
import { locale, say, tr } from "@/lib/code/i18n";
import { useGuest } from "./place";

type Preset = { name: string; url: string; about: string; key: "no" | "maybe" | "yes"; reads?: boolean };
/** Servers one can add with two clicks. `reads`: all their tools only look things up. */
const PRESETS: Preset[] = [
  { name: "DeepWiki", url: "https://mcp.deepwiki.com/mcp", about: "Explains any public GitHub repository.", key: "no", reads: true },
  { name: "Context7", url: "https://mcp.context7.com/mcp", about: "Current documentation of libraries, with examples.", key: "maybe", reads: true },
  { name: "Microsoft Learn", url: "https://learn.microsoft.com/api/mcp", about: "Microsoft’s documentation, searched.", key: "no", reads: true },
  { name: "Exa", url: "https://mcp.exa.ai/mcp", about: "Searches the web and reads pages.", key: "maybe", reads: true },
  { name: "Hugging Face", url: "https://huggingface.co/mcp", about: "Finds models, datasets and papers.", key: "maybe" },
  { name: "GitHub", url: "https://api.githubcopilot.com/mcp/", about: "Your repositories, issues and pull requests.", key: "yes" },
];

type Open = { is: "skill"; skill: Skill | null; copy?: Skill } | { is: "server"; id: string } | { is: "add" };

/** The skills and MCP servers Kroak Code can take along. */
export default function Kit() {
  const now = kit.use();
  const guest = useGuest();
  const p = prefs.use();
  const [open, setOpen] = useState<Open | null>(null);
  const skillsOn = now.skills.filter((s) => p.skills.includes(s.id)).length;
  const weight = weigh(now, p);
  const server = open?.is === "server" ? now.servers.find((s) => s.id === open.id) : undefined;

  const sum = (
    <p className="cd-kit-sum" aria-live="polite">
      {weight ? tr("What is on adds about {0} to each question.", say(sayTokens(weight))) : tr("Nothing is on, so questions go out as they are.")}
      {skillsOn > 5 && ` ${tr("Few skills at a time work better than many.")}`}
    </p>
  );

  return (
    <div className="cd-kit" data-one={guest ? true : undefined}>
      <section aria-labelledby="kit-skills">
        <header>
          <h2 id="kit-skills">{tr("Skills")}</h2>
          {!guest && (
            <button type="button" className="btn btn-outline" onClick={() => setOpen({ is: "skill", skill: null })}>
              <IconPlus size={16} strokeWidth={2} /> {tr("New skill")}
            </button>
          )}
        </header>
        <p className="cd-hint">{tr("Instructions for one kind of work. One that is on goes along with every question; type / in the chat to use one just once.")}</p>
        <ul className="cd-kit-skills">
          {[...now.skills].sort((a, b) => Number(b.own) - Number(a.own)).map((s) => (
            <li key={s.id} data-on={p.skills.includes(s.id)}>
              <button type="button" className="cd-kit-name" onClick={() => setOpen({ is: "skill", skill: s })}>
                <b>{tr(s.name)}</b>
                <small>{tr(s.about) || tr("No description")}</small>
              </button>
              <button type="button" role="switch" aria-checked={p.skills.includes(s.id)} aria-label={tr(s.name)} onClick={() => flipSkill(s.id)}>
                <Switch on={p.skills.includes(s.id)} />
              </button>
              {s.own && <em>{tr("Yours")}</em>}
            </li>
          ))}
        </ul>
        {guest && sum}
      </section>

      {!guest && (
        <section aria-labelledby="kit-servers">
          <header>
            <h2 id="kit-servers">{tr("MCP servers")}</h2>
            <button type="button" className="btn btn-outline" onClick={() => setOpen({ is: "add" })}>
              <IconPlus size={16} strokeWidth={2} /> {tr("Add a server")}
            </button>
          </header>
          <p className="cd-hint">{tr("Tools the model can use while it answers: documentation, repositories, search. It decides when to ask, and you see each question it sends.")}</p>
          {now.servers.length ? (
            <ul className="cd-kit-servers">
              {now.servers.map((s) => {
                const on = p.servers.includes(s.id);
                return (
                  <li key={s.id} data-on={on}>
                    <IconServer size={18} strokeWidth={1.75} />
                    <button type="button" className="cd-kit-name" onClick={() => setOpen({ is: "server", id: s.id })}>
                      <b>{s.name}</b>
                      <small>
                        {tr("{0} of {1} tools, {2}", s.tools.filter((t) => t.on).length, s.tools.length, s.at)}
                      </small>
                    </button>
                    <button type="button" role="switch" aria-checked={on} aria-label={s.name} onClick={() => flipServer(s.id)}>
                      <Switch on={on} />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="cd-none">{tr("None yet. DeepWiki works without a key and is a good first one.")}</p>
          )}
          {sum}
        </section>
      )}

      {open?.is === "skill" && <SkillSheet key={open.copy ? `copy-${open.copy.id}` : (open.skill?.id ?? "new")} skill={open.skill} copy={open.copy} onCopy={(s) => setOpen({ is: "skill", skill: null, copy: s })} onClose={() => setOpen(null)} />}
      {open?.is === "add" && <AddSheet onClose={() => setOpen(null)} onAdded={(id) => setOpen({ is: "server", id })} />}
      {server && <ServerSheet key={`${server.id}-${server.tools.length}`} server={server} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** One request at a time, with its error in the window that sent it. */
function useCall() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const call = async (f: () => Promise<{ ok: boolean; error?: string; passkey?: boolean; kit?: KitType; id?: string }>) => {
    setBusy(true);
    setError("");
    const r = await withPasskey(f).catch(() => ({ ok: false, error: tr("Couldn’t reach the site. Check your connection."), kit: undefined, id: undefined }));
    setBusy(false);
    if (r.kit) kit.set(r.kit);
    if (!r.ok) setError(say(r.error ?? "It didn’t work. Try again."));
    return r;
  };
  return { busy, error, setError, call };
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!box.current?.open) box.current?.showModal();
  }, []);
  return (
    <dialog ref={box} className="cd-sheet-window cd-kit-sheet" aria-label={title} onClose={(e) => e.target === e.currentTarget && onClose()} onPointerDown={(e) => e.target === e.currentTarget && box.current?.close()}>
      <div className="cd-kit-in">
        <header>
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label={tr("Close")} onClick={() => box.current?.close()}>
            <IconX size={18} strokeWidth={1.75} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
const Problem = ({ children }: { children: string }) =>
  children ? (
    <p className="cd-error" role="alert">
      {children}
    </p>
  ) : null;

function SkillSheet({ skill, copy, onCopy, onClose }: { skill: Skill | null; copy?: Skill; onCopy: (s: Skill) => void; onClose: () => void }) {
  const guest = useGuest();
  const from = skill ?? copy;
  const [name, setName] = useState(copy ? tr("{0}, mine", copy.name).slice(0, LIMIT.skillName) : (from?.name ?? ""));
  const [about, setAbout] = useState(from?.about ?? "");
  const [text, setText] = useState(from?.text ?? "");
  const pick = useRef<HTMLInputElement>(null);
  const { busy, error, setError, call } = useCall();
  if (skill && !skill.own)
    return (
      <Sheet title={tr(skill.name)} onClose={onClose}>
        <p className="cd-hint">
          {tr(skill.about)} {tr("Comes with Kroak Code,")} {say(sayTokens(tokensIn(skill.text.length)))}.
        </p>
        <pre className="cd-kit-text" tabIndex={0}>
          {skill.text}
        </pre>
        <footer>
          {!guest && (
            <button type="button" className="btn btn-light" onClick={() => onCopy(skill)}>
              {tr("Copy and change")}
            </button>
          )}
          <code>/{skill.id}</code>
        </footer>
      </Sheet>
    );
  return (
    <Sheet title={skill ? tr("Change the skill") : tr("New skill")} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await call(() => saveSkillAction({ id: skill?.id, name, about, text }));
          if (!r.ok) return;
          // A new one is wanted now, so it starts switched on.
          if (!skill && r.id) flipSkill(r.id);
          toast(skill ? tr("Saved") : tr("{0} is on", name));
          onClose();
        }}
      >
        {!skill && !copy && (
          <button type="button" className="btn btn-outline" onClick={() => pick.current?.click()}>
            <IconUpload size={16} strokeWidth={1.75} /> {tr("Open a SKILL.md")}
          </button>
        )}
        <input
          ref={pick}
          type="file"
          accept=".md,.txt,.mdc,text/markdown,text/plain"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            if (f.size > 200_000) return setError(tr("This file is too long for a skill."));
            const got = readSkillFile(await f.text(), f.name.replace(/\.\w+$/, ""));
            setName(got.name);
            setAbout(got.about);
            setText(got.text);
            setError(got.text.length >= LIMIT.skillText ? tr("Only the first {0} characters fit. Check where it ends.", LIMIT.skillText.toLocaleString(locale())) : "");
          }}
        />
        <label>
          {tr("Name")}
          <input className="field" value={name} maxLength={LIMIT.skillName} required onChange={(e) => setName(e.target.value)} placeholder={tr("Landing pages")} />
        </label>
        <label>
          {tr("What it is for")}
          <input className="field" value={about} maxLength={LIMIT.skillAbout} onChange={(e) => setAbout(e.target.value)} placeholder={tr("Short pages that sell one thing")} />
        </label>
        <label>
          {tr("Instructions")}
          <textarea className="field" rows={12} value={text} maxLength={LIMIT.skillText} required onChange={(e) => setText(e.target.value)} placeholder={tr("- One message per screen\n- The price stands next to the button")} />
        </label>
        <Problem>{error}</Problem>
        <footer>
          <button type="submit" className="btn btn-light" disabled={busy || !name.trim() || text.trim().length < 10}>
            {busy ? <Working /> : null} {skill ? tr("Save") : tr("Add the skill")}
          </button>
          {skill && (
            <Hold
              labels={{ label: tr("Delete"), hint: tr("Hold to delete it"), doneLabel: tr("Deleted") }}
              onConfirm={async () => {
                if ((await call(() => dropSkillAction(skill.id))).ok) onClose();
              }}
            />
          )}
        </footer>
      </form>
    </Sheet>
  );
}

function AddSheet({ onClose, onAdded }: { onClose: () => void; onAdded: (id: string) => void }) {
  const have = kit.use().servers;
  const [preset, setPreset] = useState<Preset | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [key, setKey] = useState("");
  const [header, setHeader] = useState("");
  const { busy, error, setError, call } = useCall();
  return (
    <Sheet title={tr("Add a server")} onClose={onClose}>
      <ul className="cd-kit-presets">
        {PRESETS.map((x) => (
          <li key={x.name}>
            <button
              type="button"
              aria-pressed={preset?.name === x.name}
              disabled={have.some((s) => s.name === x.name)}
              onClick={() => {
                setPreset(x);
                setName(x.name);
                setUrl(x.url);
                setHeader("");
                setError("");
              }}
            >
              <b>{x.name}</b>
              <small>{have.some((s) => s.name === x.name) ? tr("Added") : `${tr(x.about)}${x.key === "no" ? "" : x.key === "maybe" ? ` ${tr("Works without a key, better with one.")}` : ` ${tr("Needs a token.")}`}`}</small>
            </button>
          </li>
        ))}
      </ul>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await call(() => addServerAction({ name, url, key, header, reads: preset?.url === url && preset.reads }));
          if (!r.ok || !r.id) return;
          flipServer(r.id);
          toast(tr("{0} is connected", name));
          onAdded(r.id);
        }}
      >
        <label>
          {tr("Name")}
          <input className="field" value={name} maxLength={40} required onChange={(e) => setName(e.target.value)} placeholder={tr("My server")} />
        </label>
        <label>
          {tr("Address")}
          <input className="field" type="url" inputMode="url" value={url} maxLength={400} required onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/mcp" spellCheck={false} />
        </label>
        <label>
          {tr("Key or token")}{preset?.key !== "yes" && tr(", if it wants one")}
          <input className="field" type="password" autoComplete="off" value={key} maxLength={4000} onChange={(e) => setKey(e.target.value)} />
        </label>
        <details>
          <summary>{tr("The key goes in another header")}</summary>
          <label>
            {tr("Header")}
            <input className="field" value={header} maxLength={40} onChange={(e) => setHeader(e.target.value)} placeholder="X-Api-Key" spellCheck={false} />
          </label>
        </details>
        <p className="cd-hint">{tr("The key stays on the site and is never sent to this page again. The server gets to read what the model asks it, so add only ones you trust.")}</p>
        <Problem>{error}</Problem>
        <footer>
          <button type="submit" className="btn btn-light" disabled={busy || !name.trim() || !url.trim()}>
            {busy ? <Working /> : null} {busy ? tr("Connecting") : tr("Connect")}
          </button>
        </footer>
      </form>
    </Sheet>
  );
}

function ServerSheet({ server: s, onClose }: { server: McpServer; onClose: () => void }) {
  const [on, setOn] = useState(() => s.tools.filter((t) => t.on).map((t) => t.name));
  const [key, setKey] = useState("");
  const { busy, error, call } = useCall();
  const changed = s.tools.some((t) => t.on !== on.includes(t.name));
  return (
    <Sheet title={s.name} onClose={onClose}>
      <p className="cd-hint">
        {s.at}{tr(". Tools that can change something start switched off: once on, the model uses them without asking you first.")}
      </p>
      <ul className="cd-kit-tools">
        {s.tools.map((t) => {
          const is = on.includes(t.name);
          return (
            <li key={t.name}>
              <button type="button" role="switch" aria-checked={is} className="cd-set" onClick={() => setOn(is ? on.filter((n) => n !== t.name) : [...on, t.name])}>
                <span>
                  {t.name}
                  <small>
                    {t.reads ? `${tr("Only reads.")} ` : ""}
                    {t.about}
                  </small>
                </span>
                <Switch on={is} />
              </button>
            </li>
          );
        })}
      </ul>
      <details>
        <summary>
          <IconKey size={15} strokeWidth={1.75} /> {s.key ? tr("Change the key") : tr("Add a key")}
        </summary>
        <label>
          {tr("Key or token")}
          <input className="field" type="password" autoComplete="off" value={key} maxLength={4000} onChange={(e) => setKey(e.target.value)} />
        </label>
      </details>
      <Problem>{error}</Problem>
      <footer>
        <button
          type="button"
          className="btn btn-light"
          disabled={busy || !changed}
          onClick={async () => {
            if ((await call(() => setToolsAction(s.id, on))).ok) toast(tr("Saved"));
          }}
        >
          {busy ? <Working /> : null} {tr("Save the tools")}
        </button>
        <button
          type="button"
          className="btn btn-outline"
          disabled={busy}
          onClick={async () => {
            const r = await call(() => lookAgainAction(s.id, key));
            if (!r.ok) return;
            setKey("");
            toast(key ? tr("The new key works") : tr("The list of tools is current"));
          }}
        >
          <IconRefresh size={15} strokeWidth={1.75} /> {key ? tr("Try the new key") : tr("Look for new tools")}
        </button>
        <Hold
          labels={{ label: tr("Take it out"), hint: tr("Hold to take it out"), doneLabel: tr("Gone") }}
          onConfirm={async () => {
            if ((await call(() => dropServerAction(s.id))).ok) onClose();
          }}
        />
      </footer>
    </Sheet>
  );
}

