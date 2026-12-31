import { emptyAnswer as fromTomdacat, type Empty } from "@site/lib/refund";
import { isChatGpt } from "./accounts";
import { isShared } from "./shared-models";

export * from "@site/lib/refund";

export const emptyAnswer = (...list: Empty[]): { message: string; details?: string } => ([isChatGpt, isShared].some((is) => is(list[list.length - 1].model)) ? { message: "The model sent back an empty answer. Try again." } : fromTomdacat(...list));
