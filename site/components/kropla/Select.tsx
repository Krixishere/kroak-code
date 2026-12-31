"use client";

import { IconCheck, IconChevronDown } from "@/components/keyline";
import { useEffect, useId, useRef, useState } from "react";
import Kropla from "./Kropla";

export type SelectOption<T extends string> = { value: T; label: string; icon?: React.ReactNode; /** A second line under it in the list. */ note?: React.ReactNode; /** Said by the button while this one is chosen. */ title?: string };

const GAP = 8;

/**
 * A list to choose from instead of the browser's menu. The pane is glass because it floats; the button and the choices
 * are plain and answer at once: nothing in a list is dragged, so nothing in it moves like a drop. It is a popover, so it lies above
 * windows too and closes on Escape or a click elsewhere. The keyboard works as in a native list: arrows, Home, End,
 * Enter, and typing the first letters.
 */
export default function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  className = "",
}: {
  label: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (v: T) => void;
  className?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const chosen = options.find((o) => o.value === value);

  // Asked of the page itself: the state follows a moment later, and quick fingers are faster than that.
  const isOpen = () => Boolean(menu.current?.matches(":popover-open"));
  const show = (keyed: boolean) => {
    const t = trigger.current;
    const m = menu.current;
    if (!t || !m || isOpen()) return;
    const r = t.getBoundingClientRect();
    const need = Math.min(340, options.length * (options[0]?.note ? 54 : 42) + 14);
    const below = innerHeight - r.bottom - GAP * 2;
    const up = below < need && r.top > below;
    const width = Math.max(r.width, 190);
    m.dataset.up = String(up);
    m.toggleAttribute("data-keyed", keyed);
    m.style.minWidth = `${width}px`;
    m.style.maxHeight = `${Math.max(120, Math.min(340, up ? r.top - GAP * 2 : below))}px`;
    m.style.maxWidth = `${innerWidth - GAP * 2}px`;
    m.style.top = up ? "auto" : `${r.bottom + GAP}px`;
    m.style.bottom = up ? `${innerHeight - r.top + GAP}px` : "auto";
    setAt(Math.max(0, options.findIndex((o) => o.value === value)));
    m.showPopover();
    // Its second lines can make it wider than its button: it moves over before it is seen.
    m.style.left = `${Math.max(GAP, Math.min(r.left, innerWidth - m.offsetWidth - GAP))}px`;
  };
  const hide = () => isOpen() && menu.current?.hidePopover();
  const pick = (i: number) => {
    hide();
    const o = options[i];
    if (o && o.value !== value) onChange(o.value);
  };

  // It hangs on its button: when the page moves under it, it goes.
  useEffect(() => {
    if (!open) return;
    const moved = (e: Event) => {
      if (!(e.target instanceof Node && menu.current?.contains(e.target))) menu.current?.hidePopover();
    };
    window.addEventListener("scroll", moved, { capture: true, passive: true });
    window.addEventListener("resize", moved);
    return () => {
      window.removeEventListener("scroll", moved, true);
      window.removeEventListener("resize", moved);
    };
  }, [open]);
  useEffect(() => {
    if (open) document.getElementById(`${id}-${at}`)?.scrollIntoView({ block: "nearest" });
  }, [open, at, id]);

  const find = (key: string) => {
    const t = typed.current;
    t.text = (performance.now() - t.at < 700 ? t.text : "") + key.toLowerCase();
    t.at = performance.now();
    return options.findIndex((o) => o.label.toLowerCase().startsWith(t.text));
  };
  const key = (e: React.KeyboardEvent) => {
    const last = options.length - 1;
    // A space chooses, unless it stands in the middle of a name being typed.
    const letter = e.key.length === 1 && (e.key !== " " || (typed.current.text !== "" && performance.now() - typed.current.at < 700)) && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (!isOpen()) {
      if (["ArrowDown", "ArrowUp", "Enter"].includes(e.key) || (e.key === " " && !letter)) {
        e.preventDefault();
        show(true);
      } else if (letter) {
        const i = find(e.key);
        if (i >= 0) pick(i);
      }
      return;
    }
    if (e.key === "Tab") return void hide();
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      return void hide();
    }
    if (e.key === "Enter" || (e.key === " " && !letter)) {
      e.preventDefault();
      return pick(at);
    }
    const to = e.key === "ArrowDown" ? Math.min(last, at + 1) : e.key === "ArrowUp" ? Math.max(0, at - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : letter ? find(e.key) : -1;
    if (to < 0) return;
    e.preventDefault();
    setAt(to);
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        className={`field kp-select ${className}`}
        aria-label={label}
        title={open ? undefined : chosen?.title}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${at}` : undefined}
        // The popover closes itself on this press; without this the click would open it again.
        onPointerDown={(e) => (e.currentTarget.dataset.was = String(open))}
        onClick={(e) => {
          if (e.detail && e.currentTarget.dataset.was === "true") return hide();
          show(false);
        }}
        onKeyDown={key}
      >
        {chosen?.icon}
        <span>{chosen?.label ?? ""}</span>
        <IconChevronDown size={15} strokeWidth={2} aria-hidden="true" />
      </button>
      <div
        ref={menu}
        popover="auto"
        className="kp-menu"
        onToggle={(e) => setOpen(e.newState === "open")}
        // Inside a <label> a click would go on to the button and open the list again.
        onClick={(e) => e.preventDefault()}
      >
        <Kropla rim={14} bend={20} blur={7} />
        <div id={`${id}-list`} role="listbox" aria-label={label} className="kp-menu-list" data-lenis-prevent>
          {options.map((o, i) => (
            <div key={o.value} id={`${id}-${i}`} role="option" aria-selected={o.value === value} data-at={i === at} onPointerMove={() => i !== at && setAt(i)} onClick={() => pick(i)}>
              {o.icon}
              <span>
                {o.label}
                {o.note && <small>{o.note}</small>}
              </span>
              {o.value === value && <IconCheck size={15} strokeWidth={2.2} aria-hidden="true" />}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
