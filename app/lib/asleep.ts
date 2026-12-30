import { useSyncExternalStore } from "react";

/** Nobody looks or does anything: another window is in front, or nothing was touched for a while. What moves only for its
 *  looks holds still then, so that an app left open costs nothing. */
const AFTER = 25e3;
let asleep = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const heard = new Set<() => void>();
const set = (to: boolean) => {
  if (to === asleep) return;
  asleep = to;
  heard.forEach((f) => f());
};
const stir = () => {
  clearTimeout(timer);
  timer = setTimeout(() => set(true), AFTER);
  set(false);
};
for (const e of ["pointermove", "pointerdown", "keydown", "wheel", "focus"]) addEventListener(e, stir, { capture: true, passive: true });
addEventListener("blur", () => {
  // Into the frame of a project it only went one step further, the window is still in front.
  if (!document.hasFocus()) set(true);
});
stir();

export const useAsleep = () =>
  useSyncExternalStore(
    (f) => {
      heard.add(f);
      return () => heard.delete(f);
    },
    () => asleep,
  );
