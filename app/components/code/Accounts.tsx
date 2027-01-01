import { useEffect, useRef, useState } from "react";
import Account from "./Account";
import { AiLogo } from "@/components/brand-logos";
import { IconExternalLink, IconEye, IconShieldLock } from "@/components/keyline";
import { Action, Hold } from "@/components/ui/Buttons";
import { accounts, check, checkShared, connect, connectShared, disconnect, disconnectShared, setAccounts, signIn, signOut, wakeChatGpt, type Accounts as All, type Service } from "@/lib/accounts";
import { lookAtLimits } from "@/lib/claude-limits";
import { billedByTokens, findClaude, leaveClaude, planName, useClaude as takeClaude } from "@/lib/claude-plan";
import { account as member } from "@/lib/sync";
import { native, type ClaudeFound } from "@/lib/native";
import { hostOf, SHARED_SERVICES } from "@/lib/shared-models";
import { hidePop, showPop } from "@/lib/pop";
import { toast } from "@/lib/toast";
import { say, tr } from "@/lib/code/i18n";
import { when } from "./bits";
import { Limits, useShares } from "./PlanLimits";
import { percent } from "./Room";

export const USAGE = "https://chatgpt.com/settings/usage";
export const CLAUDE_USAGE = "https://claude.ai/settings/usage";
const GET_CLAUDE = "https://code.claude.com/docs/en/setup";

const words = (e: unknown) => say(e instanceof Error ? e.message : String(e));

export default function Accounts() {
  const { now } = accounts.use();
  return (
    <>
      <Account />
      <section>
        <h3>{tr("Connect an AI")}</h3>
        <p className="cd-hint">{tr("Best with an official account, ChatGPT or Claude. What you write then goes straight to the company that makes the model, and nobody stands in between.")}</p>
      </section>
      <ChatGpt account={now.chatgpt} />
      <Claude account={now.claudePlan} />
      <Privacy />
      <section>
        <h3>{tr("Your own keys")}</h3>
        <p className="cd-hint">{tr("Each one adds its models. A key is kept with the passwords of this computer and goes only to the service it is from.")}</p>
        <p className="ap-trust">
          <IconEye size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>
            <b>{tr("Use other providers only if you trust them")}</b>
            {tr("Services that pass your questions on to the models of others, such as OneProvider, TomDaCat AI or OpenRouter, can watch the requests and read what you write to the AI.")}
          </span>
        </p>
        {SERVICES.map((s) => (
          <Key key={s.id} service={s} now={now[s.id]} connect={(key, id) => connect(s.id, key, id)} check={() => check(s.id)} disconnect={() => disconnect(s.id)} />
        ))}
      </section>
      <section>
        <h3>{tr("Added by the community")}</h3>
        <p className="cd-hint">
          {tr("Every service here is a file that somebody added to the project. Your key goes only to the address you see.")}{" "}
          <a className="ap-link" href={ADD} target="_blank" rel="noreferrer">
            {tr("Add one")}
          </a>
        </p>
        {SHARED_SERVICES.map((s) => (
          <Key key={s.id} service={{ id: s.id, name: s.name, note: s.about, link: s.keys, to: "Make a key there", like: "", host: hostOf(s) }} now={now.shared?.[s.id]} connect={(key) => connectShared(s.id, key)} check={() => checkShared(s.id)} disconnect={() => disconnectShared(s.id)} />
        ))}
      </section>
    </>
  );
}

const Recommended = () => <span className="ap-tag">{tr("Recommended")}</span>;

/** What stays with the person, and what can't be promised. */
function Privacy() {
  const { user } = member.use();
  return (
    <section>
      <h3>{tr("What is private")}</h3>
      <p className="ap-trust">
        <IconShieldLock size={18} strokeWidth={1.75} aria-hidden="true" />
        <span>
          <b>{tr("Your keys and conversations are only yours")}</b>
          {tr("They are kept on this computer, and we can’t see them. A key goes only to the service it is from.")}{" "}
          {user ? tr("You are signed in to krixishere.dev, so a copy of your conversations is there too, never of your keys. The owner of that site could technically read it. You can delete the copies above.") : tr("If you sign in to krixishere.dev, a copy of your conversations is kept there too, never of your keys. The owner of that site could technically read it.")}
        </span>
      </p>
      <p className="ap-trust">
        <IconEye size={18} strokeWidth={1.75} aria-hidden="true" />
        <span>
          <b>{tr("What you write to an AI isn’t private")}</b>
          {tr("Every question goes to the service of the model you pick, with the files and earlier messages it needs. That is so with official ones too. We can’t promise what a service does with it, so don’t send anything that has to stay secret.")}
        </span>
      </p>
    </section>
  );
}

function ChatGpt({ account }: { account: All["chatgpt"] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const go = async (another = false, consent = false) => {
    setBusy(true);
    setError("");
    try {
      await signIn(another, consent);
    } catch (e) {
      setError(words(e));
      // The sign-in itself may have worked, with only the list of models missing.
      await wakeChatGpt();
    }
    setBusy(false);
  };
  const leave = async () => {
    const sure = await signOut();
    if (!sure) toast.info(tr("Signed out here. ChatGPT couldn’t be told; you can disconnect the app in its settings too."));
  };
  const problem = error && (
    <p className="cd-error" role="alert">
      {error}
    </p>
  );
  const waiting = busy && (
    <p className="cd-hint" role="status">
      {tr("Your browser is open. Sign in there, then come back.")}{" "}
      <button type="button" className="ap-link" onClick={() => void native.stopSignIn()}>
        {tr("Cancel")}
      </button>
    </p>
  );
  if (!account)
    return (
      <section>
        <h3>
          <AiLogo brand="openai" size={20} /> {tr("Use your ChatGPT plan")} <Recommended />
        </h3>
        <p className="cd-hint">{tr("Answers then come from OpenAI’s models, with the usage in your ChatGPT plan or its credits. The app itself costs nothing.")}</p>
        <div className="cd-btns">
          <ChatGptButton onClick={() => void go()} busy={busy} />
        </div>
        {waiting}
        {problem}
      </section>
    );
  return (
    <section>
      <h3>
        <AiLogo brand="openai" size={20} /> ChatGPT
      </h3>
      <div className="cd-set">
        <span>
          {account.name || account.email || tr("Signed in")}
          {account.name && account.email && <small>{account.email}</small>}
        </span>
        <Hold labels={{ label: tr("Sign out"), hint: tr("Keep holding"), doneLabel: tr("Signed out") }} onConfirm={leave} />
      </div>
      {account.plan ? (
        <div className="cd-set">
          <span>
            {tr("Using ChatGPT plan")}
            <small>{account.models.length ? account.models.map((m) => m.label).join(", ") : tr("Its models aren’t here yet.")}</small>
          </span>
          <a className="btn btn-outline" href={USAGE} target="_blank" rel="noreferrer">
            {tr("Manage usage")}
          </a>
        </div>
      ) : (
        <div className="cd-set">
          <span>
            {tr("The plan isn’t in use")}
            <small>{tr("You signed in without allowing it. Allow it, or use a key of your own below.")}</small>
          </span>
          <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void go(false, true)}>
            {tr("Allow it")}
          </button>
        </div>
      )}
      <div className="cd-btns">
        {account.plan && <Action className="btn-outline" action={() => go()} labels={{ label: tr("Sign in again"), busyLabel: tr("In your browser"), doneLabel: tr("Signed in"), failLabel: tr("Not signed in") }} />}
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void go(true)}>
          {tr("Use another account")}
        </button>
      </div>
      {waiting}
      {problem}
    </section>
  );
}
/** A Claude account, through Claude Code. Signing in and out of it is Claude Code’s own business: the app only asks whether somebody is. */
function Claude({ account }: { account: All["claudePlan"] }) {
  /** undefined: still looking. */
  const [found, setFound] = useState<ClaudeFound | null>();
  const [busy, setBusy] = useState<"" | "browser" | "look">("");
  const [error, setError] = useState("");
  const look = async () => {
    setBusy("look");
    setError("");
    await findClaude().then(setFound, (e) => {
      setFound(null);
      setError(words(e));
    });
    setBusy("");
  };
  useEffect(() => {
    let on = true;
    void findClaude().then(
      (f) => on && setFound(f),
      (e) => on && (setFound(null), setError(words(e))),
    );
    return () => void (on = false);
  }, []);
  const since = account?.at;
  useEffect(() => {
    if (since) void lookAtLimits();
  }, [since]);
  const take = async (from: ClaudeFound | null, console = false) => {
    setBusy(from ? "look" : "browser");
    setError("");
    try {
      await takeClaude(from, console);
    } catch (e) {
      setError(words(e));
    }
    await findClaude().then(setFound, () => {});
    setBusy("");
  };
  const outside = account?.models.filter((m) => account.paid?.includes(m.id)) ?? [];
  const who = (a: { email: string; plan: string; how: string }) => a.email || (a.plan ? planName(a.plan) : tr(billedByTokens(a) ? "A Console account" : "Signed in"));
  const below = (
    <>
      {busy === "browser" && (
        <p className="cd-hint" role="status">
          {tr("Claude Code has opened your browser. Sign in there, then come back.")}{" "}
          <button type="button" className="ap-link" onClick={() => void native.claudeInStop()}>
            {tr("Cancel")}
          </button>
        </p>
      )}
      {error && (
        <p className="cd-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
  const ways = (
    <>
      <button type="button" className={account || found?.signed ? "btn btn-outline" : "btn btn-light"} disabled={Boolean(busy)} onClick={() => void take(null)}>
        {tr(account || found?.signed ? "Use another account" : "Sign in to Claude")}
      </button>
      <button type="button" className="btn btn-outline" disabled={Boolean(busy)} onClick={() => void take(null, true)}>
        {tr("Use a Console account")}
      </button>
    </>
  );
  if (account)
    return (
      <section className="ap-claude">
        <h3>
          <AiLogo brand="claude" size={20} /> Claude
        </h3>
        <div className="cd-set">
          <span>
            {who(account)}
            <small>{[account.email && account.plan && planName(account.plan), `Claude Code ${account.version}`].filter(Boolean).join(", ")}</small>
          </span>
          <Hold labels={{ label: tr("Stop using it"), hint: tr("Keep holding"), doneLabel: tr("Not in use") }} onConfirm={() => leaveClaude()} />
        </div>
        <div className="cd-set">
          <span>
            {tr("Using your Claude account")}
            <small>{account.models.filter((m) => !account.paid?.includes(m.id)).map((m) => m.label).join(", ")}</small>
            {outside.length > 0 && <small>{tr("Not in this plan: {0}", outside.map((m) => m.label).join(", "))}</small>}
          </span>
          <a className="btn btn-outline" href={CLAUDE_USAGE} target="_blank" rel="noreferrer">
            {tr("Manage usage")}
          </a>
        </div>
        <Limits />
        <div className="cd-btns">{ways}</div>
        <p className="cd-hint">{tr("Claude Code itself stays signed in when the app stops using it.")}</p>
        {below}
      </section>
    );
  return (
    <section className="ap-claude">
      <h3>
        <AiLogo brand="claude" size={20} /> {tr("Use your Claude account")} <Recommended />
      </h3>
      <p className="cd-hint">{tr("Claude answers through Claude Code, Anthropic’s own program on your computer, with what is in your plan. You sign in there. The app never sees your password or token.")}</p>
      {found === undefined ? (
        <p className="cd-hint" role="status">
          {tr("Looking for Claude Code")}
        </p>
      ) : found ? (
        <div className="cd-btns">
          {found.signed && (
            <button type="button" className="btn btn-light" disabled={Boolean(busy)} onClick={() => void take(found)}>
              {found.email ? tr("Use {0}", found.email) : tr("Use the account in Claude Code")}
            </button>
          )}
          {ways}
        </div>
      ) : (
        <>
          <p className="cd-hint">{tr("Claude Code isn’t on this computer yet. Install it, then look again.")}</p>
          <div className="cd-btns">
            <a className="btn btn-light" href={GET_CLAUDE} target="_blank" rel="noreferrer">
              <IconExternalLink size={16} strokeWidth={1.75} /> {tr("Get Claude Code")}
            </a>
            <button type="button" className="btn btn-outline" disabled={Boolean(busy)} onClick={() => void look()}>
              {tr("Look again")}
            </button>
          </div>
        </>
      )}
      {below}
    </section>
  );
}
export function ChatGptButton({ onClick, busy }: { onClick: () => void; busy?: boolean }) {
  return (
    <button type="button" className="btn ap-gpt" disabled={busy} onClick={onClick}>
      <AiLogo brand="openai" size={18} /> {tr("Continue with ChatGPT")}
    </button>
  );
}

const ADD = "https://github.com/Krixishere/kroak-code/tree/main/models";
type About = { id: string; /** Shown where the app doesn’t know the service by itself. */ host?: string; name: string; brand?: string; note: string; link: string; to: string; like: string };
const SERVICES: (About & { id: Service })[] = [
  { id: "claude", name: "Claude", brand: "claude", note: "Claude’s own models. Anthropic bills your Claude Console organization.", link: "https://platform.claude.com/keys/api-keys", to: "Make a key in the Claude Console", like: "sk-ant-api…" },
  { id: "oneprovider", name: "OneProvider", note: "Models of many makers. OneProvider bills your account there.", link: "https://app.oneprovider.dev/", to: "Open OneProvider", like: "sk-…" },
  { id: "tomdacat", name: "TomDaCat AI", note: "Models paid with its credits, some of them free.", link: "https://ai.tomdacat.com/", to: "Open TomDaCat AI", like: "tdc_…" },
  { id: "cloudflare", name: "Cloudflare", note: "Only for making pictures, with Workers AI. There is a free allowance every day.", link: "https://dash.cloudflare.com/?to=/:account/ai/workers-ai", to: "Open Workers AI", like: "" },
];

type KeyProps = { service: About; now?: { hint: string; at: number }; connect: (key: string, id: string) => Promise<void>; check: () => Promise<void>; disconnect: () => Promise<void> };
function Key({ service: s, now, connect, check, disconnect }: KeyProps) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const [id, setId] = useState("");
  const [error, setError] = useState("");
  const call = async (f: () => Promise<void>, said: string) => {
    setError("");
    try {
      await f();
    } catch (e) {
      setError(words(e));
      throw e;
    }
    setKey("");
    setOpen(false);
    toast(said);
  };
  return (
    <div className="ap-key" data-open={open}>
      <div className="cd-set">
        <span>
          <b>
            {s.brand && <AiLogo brand={s.brand} size={16} />} {s.name}
          </b>
          <small>{now ? `${now.hint}, ${tr("checked")} ${when(now.at)}` : tr(s.note)}</small>
          {s.host && <small>{s.host}</small>}
        </span>
        <button type="button" className="btn btn-outline" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? tr("Close") : now ? tr("Manage") : tr("Connect")}
        </button>
      </div>
      {open && now && (
        <div className="cd-btns">
          <Action className="btn-outline" action={() => call(check, tr("{0} answers", s.name))} labels={{ label: tr("Check the key"), busyLabel: tr("Asking"), doneLabel: tr("It works"), failLabel: tr("It doesn’t work") }} />
          <Hold labels={{ label: tr("Disconnect"), hint: tr("Keep holding"), doneLabel: tr("Disconnected") }} onConfirm={() => call(disconnect, tr("{0} disconnected", s.name)).catch(() => {})} />
        </div>
      )}
      {open && !now && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            e.currentTarget.querySelector<HTMLButtonElement>("button.act")?.click();
          }}
        >
          <a className="btn btn-outline" href={s.link} target="_blank" rel="noreferrer">
            <IconExternalLink size={16} strokeWidth={1.75} /> {tr(s.to)}
          </a>
          {s.id === "cloudflare" && (
            <label>
              {tr("Account ID")}
              <input className="field" autoComplete="off" spellCheck={false} value={id} maxLength={40} onChange={(e) => setId(e.target.value)} />
            </label>
          )}
          <label>
            {tr(s.id === "cloudflare" ? "API token" : "API key")}
            <input className="field" type="password" autoComplete="off" spellCheck={false} value={key} maxLength={400} placeholder={s.like} aria-invalid={Boolean(error)} onChange={(e) => setKey(e.target.value)} />
          </label>
          {s.id !== "claude" && s.id !== "cloudflare" && <p className="cd-hint">{tr("{0} can read what you send through it. Connect it only if you trust it.", s.name)}</p>}
          <Action action={() => call(() => connect(key, id), tr("{0} connected", s.name))} labels={{ label: tr("Connect"), busyLabel: tr("Asking"), doneLabel: tr("Connected"), failLabel: tr("Not connected") }} />
        </form>
      )}
      {error && (
        <p className="cd-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Beside the model while the plan pays, as OpenAI asks for. */
export function PlanNote({ claude }: { claude?: boolean }) {
  const shares = useShares();
  const [hours, week] = ["hours", "week"].map((of) => claude && shares.find((s) => s.of === of));
  return (
    <span className="ap-plan">
      <AiLogo brand={claude ? "claude" : "openai"} size={13} /> <span className={hours || week ? "ap-plan-words" : undefined}>{tr(claude ? "Using your Claude account" : "Using ChatGPT plan")}</span>
      {hours && <span>{tr("5 hours: {0}", percent(hours.used / 100))}</span>}
      {week && <span>{tr("week: {0}", percent(week.used / 100))}</span>}
      <a href={claude ? CLAUDE_USAGE : USAGE} target="_blank" rel="noreferrer">
        {tr("Manage usage")}
      </a>
    </span>
  );
}

/** Once, after the first sign-in with the plan. */
export function PlanWelcome() {
  const { now } = accounts.use();
  const box = useRef<HTMLDialogElement>(null);
  const yes = useRef<HTMLButtonElement>(null);
  const due = Boolean(now.chatgpt?.plan) && !now.told;
  useEffect(() => {
    if (!box.current) return;
    if (due) {
      showPop(box.current);
      yes.current?.focus();
    } else hidePop(box.current);
  }, [due]);
  const read = () => setAccounts({ told: true });
  return (
    <dialog ref={box} className="cd-prefs ap-welcome" aria-labelledby="ap-welcome-title" onClose={() => due && read()}>
      <div>
        <AiLogo brand="openai" size={40} />
        <h2 id="ap-welcome-title">{tr("You’re using your ChatGPT plan")}</h2>
        <p>{tr("Questions to OpenAI’s models in Kroak Code use your ChatGPT plan. You can manage that in the settings of ChatGPT.")}</p>
        <div className="cd-btns">
          <a className="btn btn-outline" href={USAGE} target="_blank" rel="noreferrer">
            {tr("Manage usage")}
          </a>
          <button type="button" ref={yes} className="btn btn-light" onClick={read}>
            {tr("Got it")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
