export type StepUpResult = { ok: boolean; error?: string; passkey?: boolean };
export const withPasskey = <T extends StepUpResult>(run: () => Promise<T>): Promise<T> => run();
