import { emptyAnswer as fromTomdacat, type Empty } from "@site/lib/refund";
import { isChatGpt } from "./accounts";

export * from "@site/lib/refund";

export const emptyAnswer = (...list: Empty[]): { message: string; details?: string } => (isChatGpt(list[list.length - 1].model) ? { message: "The model sent back an empty answer. Try again." } : fromTomdacat(...list));
