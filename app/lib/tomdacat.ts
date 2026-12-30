import { explainError as explain, type TomdacatError } from "@site/lib/tomdacat";

export * from "@site/lib/tomdacat";

/** What ChatGPT says is put into words already (chatgpt-brain.ts). */
export const explainError = (e: TomdacatError): ReturnType<typeof explain> => (e.type === "chatgpt" ? { code: "failed", visitor: e.message, admin: e.message } : explain(e));
