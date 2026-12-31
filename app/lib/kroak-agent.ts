import { tomdacatBrain as fromTomdacat, type Brain } from "@site/lib/kroak-agent";
import { isChatGpt } from "./accounts";
import { chatGptBrain } from "./chatgpt-brain";
import { sharedBrain } from "./shared-brain";
import { isShared } from "./shared-models";

export * from "@site/lib/kroak-agent";

/** A model of the ChatGPT plan, or of a service in models/, answers in its own way; the name says which one it is. */
export const tomdacatBrain = (opts: Parameters<typeof fromTomdacat>[0]): Brain => (isChatGpt(opts.model) ? chatGptBrain(opts) : isShared(opts.model) ? sharedBrain(opts) : fromTomdacat(opts));
