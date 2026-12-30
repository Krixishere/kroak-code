import { calm } from "@/lib/settings";

// What is deleted falls apart into the site's dots and its place closes; what comes back is put together from them.
// The dots are in ui/feedback.css.

const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

/** Which way the place closes: rows fold up, chips fold sideways, tiles in a grid just go. */
type Fold = "y" | "x" | "none";

const size = (el: HTMLElement, fold: Fold): Keyframe[] => {
  const s = getComputedStyle(el);
  if (fold === "none") return [{ scale: 1 }, { scale: 0.94 }];
  const [side, a, b] = fold === "y" ? (["height", "Top", "Bottom"] as const) : (["width", "Left", "Right"] as const);
  const now: Keyframe = { [side]: `${el.getBoundingClientRect()[side]}px` };
  const gone: Keyframe = { [side]: "0px" };
  for (const p of ["margin", "padding"] as const)
    for (const at of [a, b]) {
      const k = `${p}${at}` as const;
      now[k] = s[k];
      gone[k] = "0px";
    }
  // What a flex or grid parent keeps between its children closes too.
  const parent = el.parentElement && getComputedStyle(el.parentElement);
  const gap = parent && /flex|grid/.test(parent.display) ? parseFloat(fold === "y" ? parent.rowGap : parent.columnGap) || 0 : 0;
  if (gap) gone[`margin${a}`] = `${-gap}px`;
  return [now, gone];
};

/**
 * Lets `el` go, then runs `commit`, which takes it off the page. If it is still there afterwards, it comes back.
 * `wait` is for lists the server sends again (router.refresh): it stays gone for as long as that may take.
 */
export async function vanish(el: Element | null | undefined, commit: () => unknown, { fold = "y", wait = false }: { fold?: Fold; wait?: boolean } = {}): Promise<void> {
  if (!(el instanceof HTMLElement) || calm() || "gone" in el.dataset) return void (await commit());
  el.dataset.gone = "";
  const closing = el.animate(size(el, fold), { duration: 260, delay: 170, easing: EASE, fill: "forwards" });
  await closing.finished.catch(() => {});
  await commit();
  const back = () => {
    closing.cancel();
    delete el.dataset.gone;
  };
  if (wait) setTimeout(back, 5000);
  // Two frames: React has taken it away by then, unless the deletion failed.
  else requestAnimationFrame(() => requestAnimationFrame(back));
}

/** Something put back: its place opens and the dots gather. Call it once the element is on the page. */
export function appear(el: Element | null | undefined, fold: Fold = "y") {
  if (!(el instanceof HTMLElement) || calm()) return;
  el.dataset.back = "";
  el.animate(size(el, fold).reverse(), { duration: 300, easing: EASE }).finished.catch(() => {}).finally(() => delete el.dataset.back);
}

/** The same, for something that is about to be rendered. */
export const appearSoon = (find: () => Element | null | undefined, fold?: Fold) => requestAnimationFrame(() => requestAnimationFrame(() => appear(find(), fold)));
