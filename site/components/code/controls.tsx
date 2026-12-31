"use client";

import { useSyncExternalStore } from "react";
import OurSlider from "@/components/kropla/Slider";
import OurSwitch from "@/components/kropla/Switch";

/*
 * The switch and the slider of Kroak Code. On a Mac, an iPhone and an iPad they are the system's own, drawn by the
 * system: WebKit has a switch for pages, https://webkit.org/blog/15054/an-html-switch-control/. Elsewhere there is none,
 * and the site's glass ones stand in.
 */
const never = () => () => {};
export const useNative = () => useSyncExternalStore(never, () => /Mac|iPhone|iPad/.test(navigator.platform) && "switch" in HTMLInputElement.prototype, () => false);

type FlipProps = { on: boolean; onFlip: () => void; className?: string } & ({ children: React.ReactNode; label?: undefined } | { /** Its name, where none stands beside it. */ label: string; children?: undefined });
/** A switch, with what it switches beside it: a press on the words counts too. */
export function Flip({ on, onFlip, children, label, className = children ? "cd-set" : undefined }: FlipProps) {
  if (useNative())
    return (
      <label className={className} data-flip="">
        {children}
        <input type="checkbox" {...{ switch: "" }} checked={on} aria-label={label} onChange={onFlip} />
      </label>
    );
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={className} data-flip="" onClick={onFlip}>
      {children}
      <OurSwitch on={on} />
    </button>
  );
}

export function Slider(props: React.ComponentProps<typeof OurSlider>) {
  if (!useNative()) return <OurSlider {...props} />;
  const { value, min = 0, max = 100, step = 1, label, text, disabled, onChange } = props;
  return <input className="cd-range" type="range" min={min} max={max} step={step} value={value} disabled={disabled} aria-label={label} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} />;
}
