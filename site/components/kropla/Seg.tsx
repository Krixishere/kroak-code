"use client";

import Lift from "./Lift";
import { useKroplaMark } from "./useKroplaMark";

export type SegOption<T> = { value: T; label: React.ReactNode; count?: number; disabled?: boolean; alarm?: boolean };

/** One of a few. The drop marks the chosen one: press another, use the arrow keys, or hold the drop and slide it there. */
export default function Seg<T extends string | number>({
  label,
  value,
  options,
  onChange,
  tabs,
  wrap,
}: {
  label: string;
  value: T;
  options: readonly SegOption<T>[];
  onChange: (v: T) => void;
  /** It filters what's below, rather than setting a value. */
  tabs?: boolean;
  /** Long labels may run on to a second line. */
  wrap?: boolean;
}) {
  const { box, pill, lift } = useKroplaMark({ active: 'button[data-on="true"]', links: "button", drag: true });
  const step = (e: React.KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const open = options.filter((o) => !o.disabled);
    const next = open[(open.findIndex((o) => o.value === value) + by + open.length) % open.length];
    if (!next) return;
    onChange(next.value);
    box.current?.querySelectorAll<HTMLElement>("button")[options.indexOf(next)]?.focus();
  };
  const known = options.some((o) => o.value === value);
  return (
    <div ref={box as React.Ref<HTMLDivElement>} className="kp-seg kp-row" data-wrap={wrap || undefined} role={tabs ? "tablist" : "radiogroup"} aria-label={label} onKeyDown={step}>
      <span ref={pill} className="kp-mark" aria-hidden="true" />
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role={tabs ? "tab" : "radio"}
            aria-selected={tabs ? on : undefined}
            aria-checked={tabs ? undefined : on}
            tabIndex={on || (!known && i === 0) ? 0 : -1}
            data-on={on}
            data-alarm={o.alarm || undefined}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
          >
            {o.label}
            {o.count !== undefined && <span className="kp-seg-count">{o.count}</span>}
          </button>
        );
      })}
      <Lift ref={lift} />
    </div>
  );
}
