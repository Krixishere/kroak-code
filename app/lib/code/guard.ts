import type { Coder } from "@/lib/coders";

/** Whoever sits at this computer may ask, as much as their accounts allow. */
export const whoCodes = async (..._: unknown[]): Promise<Response | { coder: Coder | null }> => ({ coder: null });
