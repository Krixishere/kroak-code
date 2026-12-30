/** What each visitor sets for themselves in the bar's settings. Kept in their browser, never sent anywhere. */
export type Settings = {
  /** The panes are glass. Off: solid. */
  glass: boolean;
  /** 0 runs like water, 1 is frozen. NATURAL is how the site was drawn. */
  ice: number;
  /** The glass bends light: as long as the device keeps up with it, or always. */
  lens: "adaptive" | "full";
  /** The moving background: as sharp as the device can keep up with, always at its best, standing still, or not there. */
  scene: "adaptive" | "full" | "still" | "off";
  calm: boolean;
  contrast: boolean;
  /** Size of the text, times a tenth: 0, 1 or 2. */
  text: 0 | 1 | 2;
  /** More room between letters, words and lines. */
  loose: boolean;
  /** Every link in a text is underlined. */
  links: boolean;
  /** The site dresses up on holidays (lib/season). */
  decor: boolean;
};

export const NATURAL = 0.3;
export const DEFAULTS: Settings = { glass: true, ice: NATURAL, lens: "adaptive", scene: "adaptive", calm: false, contrast: false, text: 0, loose: false, links: false, decor: true };

const KEY = "krix-settings";
const EVENT = "krix-settings";

/** Writes them on <html>, where the stylesheets read them (app/settings.css). As text it also runs before the first
 *  paint, so it may use nothing from outside itself, and holds no functions: a bundler would wrap those in its own. */
function put(s: Partial<Settings>, natural: number) {
  const d = document.documentElement;
  const ice = typeof s.ice === "number" ? Math.min(1, Math.max(0, s.ice)) : natural;
  const marks = {
    glass: s.glass === false && "off",
    calm: s.calm && "on",
    contrast: s.contrast && "on",
    text: s.text && String(s.text),
    loose: s.loose && "on",
    links: s.links && "on",
    feel: ice < natural ? "liquid" : ice > natural && "ice",
  };
  for (const [name, v] of Object.entries(marks)) {
    if (v) d.dataset[name] = v;
    else delete d.dataset[name];
  }
  d.style.setProperty("--melt", String(Math.max(0, (natural - ice) / natural)));
  d.style.setProperty("--frost", String(Math.max(0, (ice - natural) / (1 - natural))));
}

/** Black on white, see site/InvertSwitch. */
export const INVERT_KEY = "krix-invert";

/** Runs before the first paint (in the root layout), so nothing changes in front of the visitor's eyes. */
export const SETTINGS_SCRIPT = `try{if(localStorage.getItem("${INVERT_KEY}")==="1")document.documentElement.dataset.invert=""}catch{}try{(${put.toString()})(JSON.parse(localStorage.getItem("${KEY}")||"{}")||{},${NATURAL})}catch{}`;

let now: Settings | null = null;

export function getSettings(): Settings {
  if (now || typeof window === "undefined") return now ?? DEFAULTS;
  let saved: Partial<Settings> = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) || "{}") || {};
  } catch {
    /* nothing kept, or nothing we can read */
  }
  // Only values of the right kind: anyone can write anything into their own storage.
  const ok = Object.entries(DEFAULTS).map(([k, v]) => [k, typeof saved[k as keyof Settings] === typeof v ? saved[k as keyof Settings] : v]);
  now = Object.fromEntries(ok) as Settings;
  now.ice = Math.min(1, Math.max(0, now.ice));
  if (!["adaptive", "full", "still", "off"].includes(now.scene)) now.scene = DEFAULTS.scene;
  if (!["adaptive", "full"].includes(now.lens)) now.lens = DEFAULTS.lens;
  if (![0, 1, 2].includes(now.text)) now.text = 0;
  return now;
}

function apply(next: Settings) {
  now = next;
  put(next, NATURAL);
  window.dispatchEvent(new Event(EVENT));
}

/** What SETTINGS_SCRIPT does, for a page the browser draws by itself: no script of the document runs there. */
export function putSaved() {
  try {
    if (localStorage.getItem(INVERT_KEY) === "1") document.documentElement.dataset.invert = "";
  } catch {
    /* no storage: the site as it was drawn */
  }
  put(getSettings(), NATURAL);
}

export function setSettings(change: Partial<Settings>) {
  apply({ ...getSettings(), ...change });
  try {
    localStorage.setItem(KEY, JSON.stringify(now));
  } catch {
    /* private window: they last until the page closes */
  }
}

/** Tells when they change, in this tab or another one. */
export function onSettings(tell: () => void) {
  const other = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    now = null;
    apply(getSettings());
  };
  window.addEventListener(EVENT, tell);
  window.addEventListener("storage", other);
  return () => {
    window.removeEventListener(EVENT, tell);
    window.removeEventListener("storage", other);
  };
}

const asks = (query: string) => typeof window !== "undefined" && window.matchMedia(query).matches;
export const SYSTEM_CALM = "(prefers-reduced-motion: reduce)";
export const SYSTEM_CONTRAST = "(prefers-contrast: more)";

/** Less motion: the visitor asked for it here or in their system. */
export const calm = () => getSettings().calm || asks(SYSTEM_CALM);

/** Whether the panes may be glass at all. */
export const glassy = () => getSettings().glass && !getSettings().contrast && !asks("(prefers-reduced-transparency: reduce)") && !asks(SYSTEM_CONTRAST);
