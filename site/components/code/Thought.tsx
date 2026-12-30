"use client";

import { useState } from "react";
import { IconChevronDown } from "@/components/keyline";
import { Thoughts } from "@/components/site/KroakSteps";
import { CopyButton } from "@/components/ui/Feedback";
import { CLAUDE } from "@/lib/ai-models";
import { locale, say, tr } from "@/lib/code/i18n";
import type { Asked } from "@/lib/code/shared";
import { prefs } from "@/lib/code/store";
import { sayCredits } from "@/lib/tally";

type Behind = {
  /** Every request it took, and the name of the one still running. */
  asked?: Asked[];
  now?: string;
  model?: string;
  /** What the list calls that model. */
  name?: string;
  /** The ids of the conversation and of this answer in it. */
  chat?: string;
  answer?: string;
};

const took = (ms: number) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : tr("{0} min {1} s", Math.floor(s / 60), s % 60);
};
const count = (n: number) => n.toLocaleString(locale());
/** The API's own words for an end that says something. */
const ENDS: Record<string, string> = { length: "ran out of room", max_tokens: "ran out of room", tool_calls: "looked something up", tool_use: "looked something up", stopped: "stopped", "broke off": "broke off", content_filter: "turned down", refusal: "turned down" };

/** All of it as plain text, in English: it is what tomdacat's support reads. */
function sheet({ asked = [], now, model, chat, answer }: Behind): string {
  const line = (a: Asked, i: number) =>
    [
      `Request ${i + 1}: ${a.id ?? a.request ?? "no id"}`,
      a.id && a.request ? `  Server request: ${a.request}` : "",
      `  Time: ${new Date(a.at).toISOString().replace("T", " ").slice(0, 19)} UTC, ${(a.ms / 1000).toFixed(1)} s`,
      `  Tokens: ${a.read} in${a.cached ? ` (${a.cached} cached)` : ""}${a.stored ? ` (${a.stored} written to cache)` : ""}, ${a.wrote} out${a.thought ? ` (${a.thought} thinking)` : ""}${a.guess ? ", estimated" : ""}`,
      a.credits === undefined ? "" : `  Credits: ${a.guess ? "about " : ""}${a.credits.toFixed(4)}`,
      a.end ? `  Ended with: ${a.end}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  return [model && `Model: ${model.replace(CLAUDE, "")}`, chat && `Conversation: ${chat}`, answer && `Answer: ${answer}`, ...asked.map(line), now && `Running: ${now}`].filter(Boolean).join("\n");
}

const Id = ({ of, id }: { of: string; id: string }) => (
  <div>
    <dt>{of}</dt>
    <dd>
      <code>{id}</code>
      <CopyButton text={id} label={tr("Copy: {0}", of)} copied={tr("Copied")} size={14} />
    </dd>
  </div>
);

/** What stands behind an answer: the requests it took, what each of them cost, and the ids to look them up by. */
export function Behind(b: Behind) {
  const { numbers } = prefs.use();
  const { asked = [], now, model, name, chat, answer } = b;
  const facts = (a: Asked) => [
    [tr("Read"), count(a.read)],
    a.cached ? [tr("From memory"), count(a.cached)] : null,
    a.stored ? [tr("Kept in memory"), count(a.stored)] : null,
    [tr("Wrote"), count(a.wrote)],
    a.thought ? [tr("Of that, thinking"), count(a.thought)] : null,
    a.credits === undefined ? null : [tr("Credits"), a.credits >= 0.01 ? `${a.guess ? "≈ " : ""}${a.credits.toLocaleString(locale(), { maximumFractionDigits: 3 })}` : say(sayCredits(a.credits))],
  ];
  return (
    <div className="cd-behind">
      {asked.map((a, i) => (
        <section key={`${a.at}-${i}`}>
          <h4>
            {asked.length > 1 ? tr("Request {0}", i + 1) : tr("Request")}
            <small>{[new Date(a.at).toLocaleTimeString(locale()), took(a.ms), a.end && ENDS[a.end] && tr(ENDS[a.end])].filter(Boolean).join(", ")}</small>
          </h4>
          <dl className="cd-ids">
            {a.id && <Id of={tr("Request ID")} id={a.id} />}
            {a.request && a.request !== a.id && <Id of={tr("Server ID")} id={a.request} />}
          </dl>
          {numbers && (
            <dl className="cd-facts">
              {facts(a).map((f) => f && (
                <div key={f[0]}>
                  <dt>{f[0]}</dt>
                  <dd>{f[1]}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      ))}
      {numbers && asked.some((a) => a.guess) && <p>{tr("No exact count came with this answer, so its tokens and credits are an estimate. Thinking the model keeps to itself isn’t in it.")}</p>}
      <dl className="cd-ids">
        {now && <Id of={tr("Request ID")} id={now} />}
        {model && <Id of={name ?? tr("Model")} id={model.replace(CLAUDE, "")} />}
        {chat && <Id of={tr("Conversation")} id={chat} />}
        {answer && <Id of={tr("Answer")} id={answer} />}
      </dl>
      {!now && !asked.length && answer && <p>{tr("This answer is older than the list of requests.")}</p>}
      <CopyButton text={() => sheet(b)} className="cd-copy-all" copied={tr("Copied")} size={15}>
        {tr("Copy all of it")}
      </CopyButton>
    </div>
  );
}

/** How an answer came to be, folded into a line: its thoughts, and what stands behind it. */
export function Thought({ text, mused, ms, shown = false, ...behind }: Behind & { text?: string; /** Until its first word, and all of it. */ mused?: number; ms?: number; /** The thoughts stand open from the start. */ shown?: boolean }) {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? (shown && Boolean(text));
  const hidden = behind.asked?.reduce((n, a) => n + (a.thought ?? 0), 0) ?? 0;
  const mind = Boolean(text) || hidden > 0;
  const time = mind ? (mused ?? ms) : ms;
  return (
    <div className="cd-thought" data-open={open}>
      <button type="button" aria-expanded={open} onClick={() => setChosen(!open)}>
        <i className="cd-thought-dots" aria-hidden="true" />
        <span>{time ? tr(mind ? "Thought for {0}" : "Answered in {0}", took(time)) : mind ? tr("Thoughts") : tr("Details")}</span>
        <IconChevronDown size={14} />
      </button>
      <div className="collapse-y" data-open={open} inert={!open}>
        <div>
          {text ? <Thoughts text={text} /> : <p className="cd-thought-none">{hidden ? tr("It thought before it answered, but doesn’t show what.") : tr("It sent no thoughts along.")}</p>}
          <Behind {...behind} />
        </div>
      </div>
    </div>
  );
}
