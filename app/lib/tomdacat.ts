import { explainError as explain, type TomdacatError } from "@site/lib/tomdacat";

export * from "@site/lib/tomdacat";

/** What ChatGPT, Claude Code and the services in models/ say is put into words already (chatgpt-brain.ts, claude-brain.ts, shared-brain.ts). */
export const explainError = (e: TomdacatError): ReturnType<typeof explain> => (e.type === "chatgpt" || e.type === "told" ? { code: "failed", visitor: e.message, admin: e.message } : explain(e));
