// One toast for the whole site and the admin: call toast("Saved") from any client component.
// The Bluma toast itself lives in <GlobalToast /> (root layout), bottom centre.

/** What kind of news it is: sets the toast's icon and colour. */
export type ToastType = "success" | "error" | "info" | "warning";

export type ToastOptions = {
  /** success (green tick, the default), error (red cross), info (blue i), warning (amber !). */
  type?: ToastType;
  /** Shows Undo; runs when it is pressed. */
  undo?: () => void;
};

export type ToastDetail = { message: string; type: ToastType; undo?: () => void };

export const TOAST_EVENT = "krix:toast";

export function toast(message: string, options: ToastOptions = {}) {
  if (typeof window === "undefined") return;
  const detail: ToastDetail = { message, type: options.type ?? "success", undo: options.undo };
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail }));
}

toast.success = (message: string, options: Omit<ToastOptions, "type"> = {}) => toast(message, { ...options, type: "success" });
toast.error = (message: string, options: Omit<ToastOptions, "type"> = {}) => toast(message, { ...options, type: "error" });
toast.info = (message: string, options: Omit<ToastOptions, "type"> = {}) => toast(message, { ...options, type: "info" });
toast.warning = (message: string, options: Omit<ToastOptions, "type"> = {}) => toast(message, { ...options, type: "warning" });
