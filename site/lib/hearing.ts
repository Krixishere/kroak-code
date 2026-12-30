/**
 * Listening for the chat's microphone: the browser's own speech recognition (free, no key), plus a level for the meter.
 * It checks the microphone first and says in one word what is wrong, notices by itself when the talking has stopped,
 * and hands over the words when asked to stop.
 */

export type HearingProblem = "unsupported" | "blocked" | "missing" | "offline" | "silent";
export type HearingState = "ready" | "asking" | "on";
export type Hearing = {
  /** How loud it is right now, 0 to 1. */
  level: () => number;
  /** Ends listening and gives the words, the last ones included. */
  stop: () => Promise<string>;
  /** Ends it and forgets the words. */
  cancel: () => void;
};
type Options = {
  lang: string;
  /** Dictation: pauses to think are fine, and it goes on until it is stopped or nothing was said for half a minute. */
  long?: boolean;
  onState: (state: HearingState) => void;
  onWords: (words: string) => void;
  /** The talking has stopped: time to call stop(). */
  onQuiet: () => void;
  onProblem: (problem: HearingProblem) => void;
};

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onspeechstart: (() => void) | null;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

/** Quiet for this long after the last word: done. */
const QUIET_MS = 1800;
/** Sound without words holds it open this much longer at most, so a noisy room doesn't keep it running. */
const NOISE_MS = 4000;
/** Not a word in this time: nothing is coming. */
const SILENT_MS = 9000;
/** Both, for dictation. */
const LONG_MS = { quiet: 30_000, silent: 20_000 };

const PROBLEMS: Record<string, HearingProblem> = {
  "not-allowed": "blocked",
  "service-not-allowed": "blocked",
  "audio-capture": "missing",
  network: "offline",
  "language-not-supported": "unsupported",
};

export function hear({ lang, long = false, onState, onWords, onQuiet, onProblem }: Options): Hearing {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const Engine = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  // Phones hand the microphone to one listener at a time: there the recogniser gets it alone, without a level.
  const phone = matchMedia("(pointer: coarse)").matches;

  let words = "";
  /** What earlier rounds heard: the browser ends one on its own now and then, and starts the next from nothing. */
  let kept = "";
  let over = false;
  let told = false;
  let on = 0;
  let wordAt = 0;
  let soundAt = 0;
  let loud = 0;
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let samples: Float32Array<ArrayBuffer> | null = null;
  let rec: Recognition | null = null;
  let settle: (() => void) | null = null;

  // Only worth saying when the browser is really asking, not in the blink before it starts.
  const asking = setTimeout(() => !over && !on && onState("asking"), 500);

  const close = () => {
    over = true;
    clearTimeout(asking);
    clearInterval(watch);
    stream?.getTracks().forEach((t) => t.stop());
    ctx?.close().catch(() => {});
    stream = ctx = analyser = null;
  };
  const drop = () => {
    if (!rec) return;
    rec.onstart = rec.onend = rec.onerror = rec.onresult = rec.onspeechstart = null;
    try {
      rec.abort();
    } catch {
      /* it never started */
    }
    rec = null;
  };
  const fail = (problem: HearingProblem) => {
    if (over) return;
    // It broke off in the middle of a dictation: what was said by then counts.
    if (long && words) return quiet();
    close();
    drop();
    words = "";
    onProblem(problem);
  };
  const quiet = () => {
    if (over || told) return;
    told = true;
    onQuiet();
  };

  const watch = setInterval(() => {
    if (over || !on) return;
    const now = performance.now();
    if (loud > 0.2) soundAt = now;
    if (!words) {
      if (now - on > (long ? LONG_MS.silent : SILENT_MS)) fail("silent");
    } else if (long) {
      if (now - Math.max(wordAt, soundAt) > LONG_MS.quiet) quiet();
    } else if (now - wordAt > QUIET_MS && (now - soundAt > QUIET_MS / 2 || now - wordAt > NOISE_MS)) quiet();
  }, 150);

  const begin = () => {
    if (!Engine || over) return;
    rec = new Engine();
    rec.lang = lang;
    rec.interimResults = true;
    // Phones repeat themselves in the long mode; one sentence at a time is enough there.
    rec.continuous = !phone;
    rec.onstart = () => {
      if (on || over) return;
      on = performance.now();
      onState("on");
    };
    rec.onspeechstart = () => {
      soundAt = performance.now();
    };
    rec.onresult = (e) => {
      const next = [kept, ...Array.from(e.results, (r) => r[0]?.transcript.trim() ?? "")].filter(Boolean).join(" ");
      if (!next || next === words) return;
      words = next;
      wordAt = soundAt = performance.now();
      if (!over) onWords(words);
    };
    rec.onerror = ({ error }) => {
      const problem = PROBLEMS[error];
      if (problem) fail(problem);
    };
    rec.onend = () => {
      if (settle) return settle();
      if (over) return;
      if (words && !long) return quiet();
      kept = words;
      // It gave up before anything was said, or in a pause: keep it open until our own limit.
      setTimeout(() => {
        try {
          if (!over) rec?.start();
        } catch {
          /* already running */
        }
      }, 120);
    };
    try {
      rec.start();
    } catch {
      fail("unsupported");
    }
  };

  const open = async () => {
    const state = await navigator.permissions?.query({ name: "microphone" as PermissionName }).then((p) => p.state, () => null);
    if (state === "denied") return fail("blocked");
    try {
      const got = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (over) return got.getTracks().forEach((t) => t.stop());
      stream = got;
      ctx = new AudioContext();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      samples = new Float32Array(analyser.fftSize);
      ctx.createMediaStreamSource(got).connect(analyser);
    } catch (e) {
      const name = e instanceof Error ? e.name : "";
      if (name === "NotAllowedError") return fail("blocked");
      if (name === "NotFoundError") return fail("missing");
      // Anything else only costs the meter; the recogniser may still work.
    }
    begin();
  };

  if (!Engine) setTimeout(() => fail("unsupported"), 0);
  else if (phone) begin();
  else void open();

  return {
    level() {
      if (over) return 0;
      let now = 0;
      if (analyser && samples) {
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (const s of samples) sum += s * s;
        now = Math.min(1, Math.sqrt(sum / samples.length) * 7);
      } else if (performance.now() - soundAt < 500) now = 0.6;
      // Up at once, down softly.
      loud = now > loud ? now : loud + (now - loud) * 0.25;
      return loud;
    },
    stop() {
      if (over || !rec) {
        close();
        drop();
        return Promise.resolve(words);
      }
      return new Promise((done) => {
        const finish = () => {
          clearTimeout(late);
          settle = null;
          drop();
          done(words);
        };
        // The last words come between stop() and the end; don't wait for them forever.
        const late = setTimeout(finish, 1200);
        settle = finish;
        close();
        rec?.stop();
      });
    },
    cancel() {
      close();
      drop();
      words = "";
    },
  };
}
