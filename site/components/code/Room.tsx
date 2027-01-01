"use client";

import type { ModelInfo } from "@/lib/ai-models";
import { locale, tr } from "@/lib/code/i18n";
import type { Asked } from "@/lib/code/shared";
import { limitsOf, tokens } from "@/lib/model-limits";
import { Menu } from "./bits";

/** How full something is: a line that fills up. */
export const Bar = ({ part }: { part: number }) => (
  <i className="cd-fill" data-full={part >= 0.9 || undefined} aria-hidden="true">
    <i style={{ transform: `scaleX(${Math.min(1, part)})` }} />
  </i>
);
/** Above nothing it is never said to be 0%. */
export const percent = (part: number) => (part > 0 && part < 0.01 ? "<1%" : `${Math.min(100, Math.round(part * 100))}%`);

const count = (n: number) => (n < 1000 ? n.toLocaleString(locale()) : tokens(n));
const AROUND = 2 * Math.PI * 7;

/**
 * A ring beside the model: how much of what it can read at once the conversation takes. The last request tells it, since
 * the next one brings all of that along. What else can run out goes inside as `children`.
 */
export default function Room({ last, model, children, onOpen }: { last?: Asked; model?: ModelInfo; children?: React.ReactNode; onOpen?: () => void }) {
  if (!last && !children) return null;
  const used = last ? last.read + last.wrote : 0;
  const all = model && limitsOf(model).context;
  const part = all ? used / all : 0;
  const about = last?.guess ? "≈ " : "";
  const label = all ? tr("Context: {0} full", percent(part)) : tr("Context");
  return (
    <Menu
      label={label}
      role="dialog"
      className="icon-btn cd-room"
      onOpen={onOpen}
      icon={
        <svg viewBox="0 0 18 18" width={18} height={18} data-full={part >= 0.9 || undefined} aria-hidden="true">
          <circle cx={9} cy={9} r={7} />
          {part > 0 && <circle cx={9} cy={9} r={7} strokeDasharray={`${Math.max(0.03, Math.min(1, part)) * AROUND} ${AROUND}`} />}
        </svg>
      }
    >
      <div className="cd-room-in">
        <section>
          <h4>
            {tr("Context")} {all && <b>{about + percent(part)}</b>}
          </h4>
          {all && <Bar part={part} />}
          <p>
            {all ? tr("{0} of {1} tokens", about + count(used), count(all)) : used ? tr("{0} tokens. This model doesn’t say how many it can read at once.", about + count(used)) : tr("Nothing was asked yet.")}
          </p>
          <p>{part >= 0.75 ? tr("It is getting full. Start a new project, or pick a model that can read more.") : tr("This is what the model reads with every question: the conversation, the files and its instructions.")}</p>
        </section>
        {children}
      </div>
    </Menu>
  );
}
