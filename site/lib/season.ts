/** The days the site dresses up for. Which one it is follows the visitor's own calendar; nobody has to switch it on. */
export type SeasonId = "newyear" | "valentine" | "women" | "easter" | "halloween" | "nicholas" | "christmas";

export const WISHES: Record<SeasonId, string> = {
  newyear: "Happy New Year",
  valentine: "Happy Valentine’s Day",
  women: "Happy Women’s Day",
  easter: "Happy Easter",
  halloween: "Happy Halloween",
  nicholas: "St Nicholas Day",
  christmas: "Merry Christmas",
};

/** Easter Sunday of a year, as the number of the day in it counted from March 1st (Meeus, Jones and Butcher). */
function easter(y: number) {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  return new Date(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}

/** Dates as month × 100 + day, first and last day included. */
const DAYS: [number, number, SeasonId][] = [
  [101, 101, "newyear"],
  [102, 106, "christmas"], // the tree stays up until Epiphany
  [212, 214, "valentine"],
  [307, 308, "women"],
  [1024, 1031, "halloween"], // not a day longer: November 1st is for the graves
  [1205, 1206, "nicholas"],
  [1217, 1230, "christmas"],
  [1231, 1231, "newyear"],
];

export function seasonOf(day: Date): SeasonId | null {
  const sunday = easter(day.getFullYear());
  const from = Math.round((new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime() - sunday.getTime()) / 864e5);
  // From Good Friday to Easter Monday
  if (from >= -2 && from <= 1) return "easter";
  const at = (day.getMonth() + 1) * 100 + day.getDate();
  return DAYS.find(([a, b]) => at >= a && at <= b)?.[2] ?? null;
}

let asked: SeasonId | null | undefined;

/** Today's, or the one in the address: ?holiday=halloween shows any of them on any day, until the page is loaded anew. */
export function seasonNow(): SeasonId | null {
  if (asked === undefined) {
    const wish = new URLSearchParams(location.search).get("holiday");
    asked = wish && Object.hasOwn(WISHES, wish) ? (wish as SeasonId) : null;
  }
  return asked ?? seasonOf(new Date());
}

/** Around midnight a page that stays open changes with the day. */
export function onSeason(tell: () => void) {
  const id = setInterval(tell, 60_000);
  document.addEventListener("visibilitychange", tell);
  return () => {
    clearInterval(id);
    document.removeEventListener("visibilitychange", tell);
  };
}
