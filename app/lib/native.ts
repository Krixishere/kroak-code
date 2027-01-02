import { Channel, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

// What the Rust side does for the page. Keys and tokens only ever go in: there is no call that gives one back.

export type ChatGptUser = { name: string; email: string; /** The plan may be used, not only the name. */ plan: boolean };
/** What Claude Code on this computer says about itself. */
export type ClaudeFound = { version: string; signed: boolean; email: string; plan: string; how: string };
/** A limit of the plan: "hours", "week" or the name of a model, how much of it is used in percent, and when it starts anew. */
export type ClaudeShare = { of: string; used: number; resets: string };
export type ClaudeModel = { id: string; model: string; name: string; about: string; efforts: string[] };
/** What is heard of an answer of Claude Code, see claude.rs. */
export type ClaudeNews =
  | { is: "message"; id: string }
  | { is: "text" | "thought"; text: string }
  | { is: "busy"; tool: string }
  | { is: "call"; id: string; name: string; args: string }
  | { is: "turn"; stop: string; usage: Record<string, unknown> }
  | { is: "limit"; status: string; resets: number | null }
  | { is: "end"; failed: boolean; kind: string; status: number | null; said: string; stop: string; /** How much the model that answered reads at once. */ room: number | null };
type ClaudeAsk = { model: string; effort?: string; system: string; text: string; pictures: { media: string; data: string }[]; tools: { name: string; description: string; input_schema: unknown }[] };
/** Somebody signed in at krixishere.dev. */
export type Member = { id: string; name: string; via: "google" | "github" | "discord" | "claude" | "clerk" };
export type System = { os: "macos" | "windows" | "linux"; version: string; commit: string; built: string; arch: string; /** The version of the system itself. */ on: string; engine: string; tauri: string };
export type SystemControl = {
  id: number;
  kind: "switch" | "slider" | "row";
  x: number;
  y: number;
  w: number;
  h: number;
  value: number;
  min: number;
  max: number;
  /** Of a row: the words of each part, and its width. */
  parts: [string, number][];
  /** The part of the page it can be seen in: left, top, width, height. */
  seen: [number, number, number, number];
};
export type Update = { version: string; notes: string };

export const native = {
  system: () => invoke<System>("system"),
  /** The switches, sliders and rows of the system that lie on the page now (system-controls.ts). Null: it has none of glass. */
  controls: (list: SystemControl[]) => invoke<{ switch: [number, number]; slider: number } | null>("controls", { list }),
  onControl: (f: (said: { id: number; value: number; done: boolean }) => void) => listen<{ id: number; value: number; done: boolean }>("control", (e) => f(e.payload)),
  /** A menu of the system over a button whose words stand at `at.x`. Gives the line that was picked. */
  choose: (list: { label: string; note?: string }[], chosen: number, at: { x: number; y: number; w: number; h: number }) => invoke<number | null>("choose", { list, chosen, ...at }),
  /** The bar at the top of a Mac, in the language of the page. */
  menu: (polish: boolean) => invoke<void>("menu", { polish }),
  onMenu: (f: (what: string) => void) => listen<string>("menu", (e) => f(e.payload)),
  /** Keeps a key. From then on `stand` in a header of a request to `host` becomes the key itself. */
  keep: (name: string, stand: string, host: string, value: string) => invoke<void>("secret_keep", { name, stand, host, value }),
  drop: (name: string) => invoke<void>("secret_drop", { name }),

  chatgpt: () => invoke<ChatGptUser | null>("chatgpt"),
  signIn: (another: boolean, consent: boolean) => invoke<ChatGptUser>("chatgpt_sign_in", { another, consent }),
  stopSignIn: () => invoke<void>("chatgpt_stop"),
  /** False: this computer forgot it, but ChatGPT didn't confirm it. */
  signOut: () => invoke<boolean>("chatgpt_sign_out"),

  /** Claude Code on this computer. Null: it isn't here. */
  claude: () => invoke<ClaudeFound | null>("claude"),
  /** Claude Code opens the browser and signs in by itself. */
  claudeIn: (console: boolean) => invoke<ClaudeFound>("claude_in", { console }),
  claudeInStop: () => invoke<void>("claude_in_stop"),
  claudeModels: () => invoke<ClaudeModel[]>("claude_models"),
  claudeUsage: () => invoke<ClaudeShare[]>("claude_usage"),
  claudeAsk: (ask: ClaudeAsk, hear: (news: ClaudeNews) => void) => {
    const id = ++count;
    return { id, done: invoke<void>("claude_ask", { id, ask, on: new Channel<ClaudeNews>(hear) }) };
  },
  /** What a tool gave that it asked for. */
  claudeResult: (id: number, call: string, output: string, failed: boolean) => void invoke("claude_result", { id, call, output, failed }).catch(() => {}),
  claudeStop: (id: number) => void invoke("claude_stop", { id }).catch(() => {}),

  account: () => invoke<Member | null>("account"),
  accountIn: (polish: boolean) => invoke<Member>("account_in", { polish }),
  accountStop: () => invoke<void>("account_stop"),
  accountOut: () => invoke<void>("account_out"),

  open: (url: string) => invoke<void>("open_link", { url }),
  /** Asks where to, and says whether it was saved. */
  save: (name: string, bytes: Uint8Array) => invoke<boolean>("save_file", bytes, { headers: { name: encodeURIComponent(name) } }),
  /** Straight into the Pictures folder. Gives the name it got. */
  savePicture: (name: string, bytes: Uint8Array) => invoke<string>("save_picture", bytes, { headers: { name: encodeURIComponent(name) } }),

  /** Looks for a newer version and fetches it. Null: this is the newest. */
  update: () => invoke<Update | null>("update_get"),
  /** Puts the fetched version in and starts it. */
  restart: () => invoke<void>("update_use"),
  onProgress: (f: (share: number) => void) => listen<number>("update", (e) => f(e.payload)),
};

type Head = { status: number; headers: [string, string][] };
type Piece = { head: Head } | { end: true } | { error: string } | ArrayBuffer;
let count = 0;

/** One request, made by the Rust side and read as it comes in. */
export function send(url: string, init: { method: string; headers: [string, string][]; body?: string; body64?: string; signal?: AbortSignal | null }): Promise<Response> {
  const { signal, ...rest } = init;
  return new Promise((resolve, reject) => {
    const id = ++count;
    let to: ReadableStreamDefaultController<Uint8Array> | undefined;
    let over = false;
    const stop = () => void invoke("http_stop", { id }).catch(() => {});
    const leave = () => {
      if (over) return;
      stop();
      fail(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    const finish = () => {
      over = true;
      signal?.removeEventListener("abort", leave);
    };
    const fail = (e: unknown) => {
      if (over) return;
      finish();
      if (to) to.error(e);
      else reject(e);
    };
    const on = new Channel<Piece>((piece) => {
      if (over) return;
      if (piece instanceof ArrayBuffer) to?.enqueue(new Uint8Array(piece));
      else if ("head" in piece) {
        const { status, headers } = piece.head;
        const body = new ReadableStream<Uint8Array>({
          start: (c) => void (to = c),
          cancel: () => {
            if (over) return;
            finish();
            stop();
          },
        });
        resolve(new Response([204, 205, 304].includes(status) ? null : body, { status, headers }));
      } else if ("end" in piece) {
        finish();
        to?.close();
      } else fail(new TypeError(piece.error));
    });
    if (signal?.aborted) return fail(signal.reason);
    signal?.addEventListener("abort", leave);
    invoke("http", { id, url, ...rest, on }).catch((e) => fail(new TypeError(String(e))));
  });
}
