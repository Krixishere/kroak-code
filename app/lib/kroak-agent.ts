import { tomdacatBrain as fromTomdacat, type Brain } from "@site/lib/kroak-agent";
import { isChatGpt } from "./accounts";
import { chatGptBrain } from "./chatgpt-brain";

export * from "@site/lib/kroak-agent";

/** A model of the ChatGPT plan answers in its own way; the name says which one it is. */
export const tomdacatBrain = (opts: Parameters<typeof fromTomdacat>[0]): Brain => (isChatGpt(opts.model) ? chatGptBrain(opts) : fromTomdacat(opts));
