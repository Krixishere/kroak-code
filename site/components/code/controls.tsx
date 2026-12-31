"use client";

import { useSyncExternalStore } from "react";
import OurSlider from "@/components/kropla/Slider";
import OurSwitch from "@/components/kropla/Switch";

/*
 * The switch and the slider of Kroak Code. On a Mac, an iPhone and an iPad they look and move as Apple's do. WebKit has
 * those of the system for pages, but without the drop of glass they turn into when held, so they are drawn here.
 */
const never = () => () => {};
const useApple = () => useSyncExternalStore(never, () => /Mac|iPhone|iPad/.test(navigator.platform), () => false);

type FlipProps = { on: boolean; onFlip: () => void; className?: string } & ({ children: React.ReactNode; label?: undefined } | { /** Its name, where none stands beside it. */ label: string; children?: undefined });
/** A switch, with what it switches beside it: a press on the words counts too. */
export function Flip({ on, onFlip, children, label, className = children ? "cd-set" : undefined }: FlipProps) {
  const apple = useApple();
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={className} data-flip="" onClick={onFlip}>
      {children}
      <OurSwitch key={String(apple)} on={on} apple={apple} />
    </button>
  );
}

export function Slider(props: Omit<React.ComponentProps<typeof OurSlider>, "apple">) {
  const apple = useApple();
  return <OurSlider key={String(apple)} {...props} apple={apple} />;
}
