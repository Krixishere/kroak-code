"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Kropla from "@/components/kropla/Kropla";
import Select from "@/components/kropla/Select";
import { AiLogo } from "@/components/brand-logos";
import { AI_LOGOS } from "@/components/brand-logos.data";
import { IconBookOpen, IconBrain, IconEye } from "@/components/keyline";
import { isChatGpt } from "@/lib/accounts";
import { stopHelp, stopLine, stopped } from "@/lib/claude-limits";
import { isClaudePlan } from "@/lib/claude-plan";
import { isShared, sharedPrice } from "@/lib/shared-models";
import { byFamily, fitEffort, isClaude, isOneProvider, type ModelInfo } from "@/lib/ai-models";
import type { Prefs } from "@/lib/code/store";
import { limitsOf, tokens } from "@/lib/model-limits";
import { locale, said, tr } from "@/lib/code/i18n";
import { providerOf } from "@/lib/code/provider";
import { useGuest } from "./place";

const credits = (n: number) => n.toLocaleString(locale());
/** What a model takes: nothing, or credits for its tokens. In a few words for a list, and as a sentence. */
export function price(m: ModelInfo, guest = false): { note: string; title: string } {
  if (isOneProvider(m.id)) {
    const dollars = (n: number) => n.toLocaleString(locale(), { style: "currency", currency: "USD", minimumFractionDigits: 0 });
    if (!m.usd) return { note: tr("Billed by OneProvider"), title: tr("Billed by OneProvider") };
    const [read, wrote] = [dollars(m.usd.in), dollars(m.usd.out)];
    return { note: tr("{0} in, {1} out", read, wrote), title: tr("OneProvider bills {0} for a million tokens it reads, {1} for a million it writes. Thinking counts as writing.", read, wrote) };
  }
  if (isClaude(m.id)) return guest ? { note: tr("Claude"), title: tr("Claude") } : { note: tr("Paid by tokens, to Anthropic"), title: tr("Paid: Anthropic bills its tokens to your own Claude key.") };
  if (isChatGpt(m.id)) return { note: tr("ChatGPT plan"), title: tr("Uses what is included in your ChatGPT plan, or its credits.") };
  const no = stopped(m.id);
  if (no?.why === "plan") return { note: tr("Not in {0}", no.plan), title: [stopLine(no), stopHelp(no)].join(" ") };
  if (isClaudePlan(m.id)) return { note: tr("Claude account"), title: tr("Uses what is included in your Claude plan, or is billed to your Console organization if you signed in with it.") };
  if (isShared(m.id)) return sharedPrice(m);
  if (m.free || (m.cost && !m.cost.in && !m.cost.out)) return { note: tr("Free"), title: tr("Free: takes no credits.") };
  if (!m.cost) return { note: tr("Paid by tokens"), title: tr("Paid by tokens. tomdacat doesn’t list its price.") };
  const [read, wrote] = [credits(m.cost.in), credits(m.cost.out)];
  return { note: tr("Paid by tokens: {0} in, {1} out", read, wrote), title: tr("Paid: {0} credits for a million tokens it reads, {1} for a million it writes. Thinking counts as writing.", read, wrote) };
}

/** What it takes and what it can, in one line: the room for tokens, whether it thinks and whether it sees. */
function ModelNote({ model: m, price }: { model: ModelInfo; price: string }) {
  const { context } = limitsOf(m);
  return (
    <span className="cd-model-note">
      {price}
      {context && (
        <span>
          <IconBookOpen size={13} strokeWidth={1.75} aria-hidden="true" /> {tokens(context)}
          <span className="sr-only"> {tr("tokens")}</span>
        </span>
      )}
      {m.thinking && (
        <span>
          <IconBrain size={13} strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">{tr("Thinks")}</span>
        </span>
      )}
      {m.vision && (
        <span>
          <IconEye size={13} strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">{tr("Sees pictures")}</span>
        </span>
      )}
    </span>
  );
}

/** Which model answers: under the name of who made it, whichever service it comes from. */
export function ModelPick({ models, value, onChange, label = tr("Model") }: { models: ModelInfo[]; value: string; onChange: (id: string) => void; label?: string }) {
  const guest = Boolean(useGuest());
  return <Select label={label} value={value} onChange={onChange} className="cd-pick" options={byFamily(models).flatMap((f) => {
    const group = { id: f.id, label: tr(f.name), note: f.known, icon: f.brand in AI_LOGOS ? <AiLogo brand={f.brand} size={16} /> : undefined };
    // From more than one service, each says which.
    const many = !guest && new Set(f.models.map((m) => providerOf(m.id).id)).size > 1;
    return f.models.map((m) => {
      const { note, title } = price(m, guest);
      const by = providerOf(m.id).name;
      return { value: m.id, label: m.label, title, group, note: <ModelNote model={m} price={many && !note.includes(by) ? `${by}, ${note[0].toLowerCase()}${note.slice(1)}` : note} />, icon: <AiLogo brand={m.brand || f.brand} size={15} /> };
    });
  })} />;
}

export const THINK = [
  { value: "off", label: "No thinking" },
  { value: "low", label: "Think briefly" },
  { value: "medium", label: "Think" },
  { value: "high", label: "Think hard" },
  { value: "xhigh", label: "Think harder" },
  { value: "max", label: "Think the most" },
] as const;
/** How hard it thinks: the levels this model has. One it doesn't have shows as the one it gets instead. */
export function ThinkPick({ value, model, onChange, small }: { /** In the box, where only the mark is left once room gets scarce. */ small?: boolean; value: Prefs["think"]; model?: ModelInfo; onChange: (v: Prefs["think"]) => void }) {
  const has = said(THINK).filter((x) => x.value === "off" || fitEffort(x.value, model) === x.value);
  return <Select label={tr("Thinking")} value={value === "off" ? value : fitEffort(value, model)} onChange={onChange} className={small ? "cd-pick cd-think" : "cd-pick"} options={small ? has.map((x) => ({ ...x, title: x.label, icon: <IconBrain size={16} strokeWidth={1.75} /> })) : has} />;
}

/**
 * A small menu under a button: a pane of glass that closes on a choice, Escape or a click elsewhere. As a "dialog" it
 * holds something to read, and closes on what says data-close.
 */
export function Menu({ label, icon, className = "icon-btn", children, text, role = "menu", wide, onOpen }: { label: string; icon: React.ReactNode; text?: React.ReactNode; className?: string; children: React.ReactNode; role?: "menu" | "dialog"; wide?: boolean; onOpen?: () => void }) {
  const pane = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  // Where it opens is decided once it holds its choices and has its size.
  useLayoutEffect(() => {
    const m = pane.current;
    if (!m || !open || !button.current) return;
    const at = button.current;
    const place = () => {
      const r = at.getBoundingClientRect();
      const w = m.offsetWidth;
      const h = m.offsetHeight;
      const up = r.bottom + h + 16 > innerHeight && r.top > innerHeight - r.bottom;
      // Under its button, to the side where there is room; the tools of the box and of an answer stand on the left.
      const right = Boolean(at.closest(".cd-box, .cd-it > footer"));
      m.style.left = `${Math.max(8, Math.min(right ? r.left : r.right - w, innerWidth - w - 8))}px`;
      m.dataset.right = String(right);
      m.style.top = `${up ? Math.max(8, r.top - h - 8) : r.bottom + 8}px`;
      m.dataset.up = String(up);
    };
    place();
    // Its words may change while it is open.
    const grows = new ResizeObserver(place);
    grows.observe(m);
    return () => grows.disconnect();
  }, [open]);
  useEffect(() => {
    const m = pane.current;
    if (!m) return;
    const f = (e: Event) => setOpen((e as ToggleEvent).newState === "open");
    m.addEventListener("toggle", f);
    return () => m.removeEventListener("toggle", f);
  }, []);
  return (
    <>
      <button ref={button} type="button" className={className} aria-label={text ? undefined : label} title={text ? undefined : label} aria-haspopup={role} aria-expanded={open} onClick={() => {
          if (open) return;
          onOpen?.();
          pane.current?.showPopover();
        }}
      >
        {icon}
        {text}
      </button>
      <div ref={pane} popover="auto" className="cd-menu kp-seen" data-wide={wide || undefined} role={role} aria-label={label} onClick={(e) => (e.target as Element).closest('[role^="menuitem"], [data-close]') && e.currentTarget.hidePopover()}>
        <Kropla rim={16} bend={16} blur={3} />
        <div className="cd-menu-in">{open && children}</div>
      </div>
    </>
  );
}

export const Item = ({ icon, act, danger, children }: { icon: React.ReactNode; act: () => void; danger?: boolean; children: React.ReactNode }) => (
  <button type="button" role="menuitem" data-danger={danger || undefined} onClick={act}>
    {icon} <span>{children}</span>
  </button>
);

/** A name that can be written over in its place. */
export function Rename({ value, label, onSave, onDone }: { value: string; label: string; onSave: (v: string) => string | null | void; onDone: () => void }) {
  const [v, setV] = useState(value);
  const [bad, setBad] = useState("");
  const over = useRef(false);
  const save = (leave: boolean) => {
    if (over.current) return;
    const why = v.trim() && v.trim() !== value ? onSave(v.trim()) : null;
    if (why && !leave) return setBad(why);
    over.current = true;
    onDone();
  };
  return (
    <span className="cd-rename">
      <input
        autoFocus
        className="field"
        value={v}
        aria-label={label}
        aria-invalid={Boolean(bad)}
        maxLength={120}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setV(e.target.value);
          setBad("");
        }}
        onBlur={() => save(true)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") save(false);
          if (e.key === "Escape") {
            over.current = true;
            onDone();
          }
        }}
      />
      {bad && <em role="alert">{bad}</em>}
    </span>
  );
}

export function when(at: number): string {
  const ago = new Intl.RelativeTimeFormat(locale(), { numeric: "auto", style: "short" });
  const s = (at - Date.now()) / 1000;
  if (s > -60) return tr("now");
  if (s > -3600) return ago.format(Math.round(s / 60), "minute");
  if (s > -86400) return ago.format(Math.round(s / 3600), "hour");
  if (s > -7 * 86400) return ago.format(Math.round(s / 86400), "day");
  return new Date(at).toLocaleDateString(locale(), { month: "short", day: "numeric" });
}

export { default as Working } from "@/components/ui/Working";
