/** How well this device keeps up: the background and the glass draw less when frames come late. */

const LATE = 24; // ms: under about 42 frames a second

/** Tells about once a second whether frames came late, until `tell` answers that it has heard enough. */
export function watchFrames(tell: (late: boolean) => boolean) {
  let raf = 0;
  let last = 0;
  let sum = 0;
  let gaps: number[] = [];
  const tick = (t: number) => {
    const gap = t - last;
    // The first seconds belong to the page arriving; a long gap is a hidden tab.
    if (last && gap < 1000 && t > 2500) {
      gaps.push(gap);
      sum += gap;
    }
    last = t;
    if (sum >= 1000) {
      const middle = gaps.sort((a, b) => a - b)[gaps.length >> 1];
      gaps = [];
      sum = 0;
      if (tell(middle > LATE)) return;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}

// ---------- the glass ----------
let slow = false;
let settled = false;
let stop: (() => void) | null = null;
const told = new Set<() => void>();

function look() {
  if (stop || settled) return;
  let late = 0;
  let good = 0;
  stop = watchFrames((was) => {
    if (was) late++;
    else good++;
    // The background gives way first, in three steps (site/Scene). Late even after that: the glass is next.
    settled = late === 5 || good === 4;
    if (!settled) return false;
    stop = null;
    slow = late === 5;
    if (slow) told.forEach((f) => f());
    return true;
  });
}

/** The device turned out too slow for glass that bends light. */
export const isSlow = () => slow;

/** Tells when that changes. */
export function onPace(tell: () => void) {
  told.add(tell);
  look();
  return () => {
    told.delete(tell);
    if (told.size) return;
    stop?.();
    stop = null;
  };
}

/** Another chance: the visitor asked for the best and then went back to adaptive. */
export function askAgain() {
  stop?.();
  stop = null;
  slow = settled = false;
  told.forEach((f) => f());
  if (told.size) look();
}
