// What the chat route sends to the panel, one JSON object per line. Types only: shared by both sides.

import type { Usage } from "./ai";
import type { ChangeCard } from "./kroak-actions";
import type { Cost, Tally } from "./tally";

/** Something Kroak looked up, shown as a line above the answer. */
export type Step = { id: string; label: string; state: "run" | "done" | "fail"; note?: string };

/** Something shown next to an answer on the public page. */
export type ShowCard =
  | { kind: "projects"; items: { title: string; line: string; url?: string; cover?: string }[] }
  | { kind: "email"; to: string; subject: string; body: string }
  | { kind: "section"; at: string; label: string };

export type ChatErrorCode = "limit" | "disabled" | "not_configured" | "unavailable" | "refusal" | "failed" | "empty";

export type ChatEvent =
  /** Who answers, and its price when known (admin only). */
  | { t: "meta"; model: string; cost?: Cost }
  /** A round starts: about this many tokens go in (admin only). */
  | { t: "read"; tokens: number }
  | { t: "phase"; phase: "thinking" | "working" }
  | { t: "text"; v: string }
  | { t: "reasoning"; v: string }
  | { t: "step"; step: Step }
  | { t: "change"; card: ChangeCard }
  | { t: "show"; card: ShowCard }
  /** The hour so far. `tally`: what the answer took, admin only. */
  | { t: "usage"; usage: Usage; tally?: Tally }
  | { t: "done" }
  /** Nothing new, still there. */
  | { t: "wait" }
  /** `details`: for tomdacat's support, admin only. */
  | { t: "error"; code: ChatErrorCode; message: string; details?: string };
