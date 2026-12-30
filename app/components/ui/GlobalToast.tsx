import { useEffect, useRef, useState } from "react";
import Kropla from "@/components/kropla/Kropla";
import { TOAST_EVENT, type ToastDetail, type ToastType } from "@/lib/toast";
import { tr } from "@/lib/code/i18n";

/** Drawn on a grid of 24. */
const ICONS: Record<ToastType, string> = {
  success: "M5.5 12.6l4.2 4.2 8.8-9.3",
  error: "M7.5 7.5l9 9M16.5 7.5l-9 9",
  info: "M12 11v6.2M12 6.9h.01",
  warning: "M12 6.4v6.6M12 17.2h.01",
};
const STAYS = 3600;
const STAYS_WITH_UNDO = 6500;

/** One word of news at the bottom, raised with toast() from anywhere. The next one takes its place. */
export default function GlobalToast() {
  const [now, setNow] = useState<ToastDetail & { n: number }>();
  const [on, setOn] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const leave = (ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOn(false), ms);
  };
  useEffect(() => {
    const show = (e: Event) => {
      const detail = (e as CustomEvent<ToastDetail>).detail;
      setNow((was) => ({ ...detail, n: (was?.n ?? 0) + 1 }));
      setOn(true);
      // Shown again, it comes to lie over a window that was opened meanwhile.
      if (box.current?.matches(":popover-open")) box.current.hidePopover();
      box.current?.showPopover();
      leave(detail.undo ? STAYS_WITH_UNDO : Math.max(STAYS, detail.message.length * 70));
    };
    addEventListener(TOAST_EVENT, show);
    return () => {
      removeEventListener(TOAST_EVENT, show);
      clearTimeout(timer.current);
    };
  }, []);
  return (
    <div ref={box} popover="manual" className="ap-toast" role="status" aria-live="polite" data-on={on} onPointerEnter={() => clearTimeout(timer.current)} onPointerLeave={() => leave(1500)}>
      {now && (
        <div className="kp-seen">
          <Kropla blur={8} />
          <svg key={now.n} viewBox="0 0 24 24" data-type={now.type} aria-hidden="true">
            <path d={ICONS[now.type]} pathLength={1} />
          </svg>
          <p>{now.message}</p>
          {now.undo && (
            <button
              type="button"
              tabIndex={on ? 0 : -1}
              onClick={() => {
                now.undo?.();
                setOn(false);
              }}
            >
              {tr("Undo")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
