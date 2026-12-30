"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { IconArrowDown, IconArrowLeft, IconArrowRight, IconArrowUp, IconCheck, IconCrosshair, IconDeviceDesktop, IconDeviceMobile, IconGauge, IconKeyboard, IconLaptop, IconMaximize, IconRotate, IconTablet, type Icon } from "@/components/keyline";
import { prefs, setPrefs } from "@/lib/code/store";
import { Menu } from "./bits";
import type { Remote } from "./Preview";
import { tr } from "@/lib/code/i18n";

/** `w` and `h` as CSS counts them on the real thing; `bar`: what the system keeps for itself at the top. */
const DEVICES: { id: string; name: string; note: string; icon: Icon; w: number; h: number; round: number; bar: number; eye?: "island" | "hole" }[] = [
  { id: "iphone", name: "iPhone", note: "402 × 874", icon: IconDeviceMobile, w: 402, h: 874, round: 56, bar: 56, eye: "island" },
  { id: "android", name: "Small Android", note: "360 × 740", icon: IconDeviceMobile, w: 360, h: 740, round: 32, bar: 34, eye: "hole" },
  { id: "ipad", name: "iPad", note: "820 × 1180", icon: IconTablet, w: 820, h: 1180, round: 30, bar: 26 },
  { id: "laptop", name: "Laptop", note: "1440 × 900", icon: IconLaptop, w: 1440, h: 900, round: 14, bar: 0 },
];
const EDGE = 11;

/**
 * The page on a device: as wide as it is there, made smaller as a whole when there is less room. The page inside stays
 * the same element whatever it is shown on, so changing the device doesn't start it over.
 */
export default function Device({ turned, children }: { turned: boolean; children: React.ReactNode }) {
  const room = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const { device } = prefs.use();
  const d = DEVICES.find((x) => x.id === device);
  useLayoutEffect(() => {
    if (!room.current) return;
    const seen = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    seen.observe(room.current);
    return () => seen.disconnect();
  }, []);
  const [w, h] = d ? (turned ? [d.h, d.w] : [d.w, d.h]) : [0, 0];
  const k = d ? Math.min(1, (size.w - 28) / (w + 2 * EDGE), (size.h - 28) / (h + 2 * EDGE)) : 1;
  return (
    <div ref={room} className="cd-room-for">
      <div className="cd-device" data-on={d?.id} data-turned={turned} style={d ? { width: w, height: h, borderRadius: d.round, transform: `translate(-50%, -50%) scale(${Math.max(0.1, k)})` } : undefined}>
        {d && d.bar > 0 && (
          <div className="cd-device-bar" data-eye={d.eye} style={{ flexBasis: d.bar }} aria-hidden="true">
            <span>9:41</span>
            {d.eye && <i />}
          </div>
        )}
        <div className="cd-device-page">{children}</div>
      </div>
      {d && <small className="cd-scale">{`${w} × ${h}${k < 0.995 ? tr(", shown at {0}%", Math.round(k * 100)) : ""}`}</small>}
    </div>
  );
}

export type Aids = { keys: boolean; fps: boolean; pick: boolean };

/** What the page is shown in, and the small things that help to try it out. */
export function DeviceMenu({ turned, onTurn, aids, onAids, onFull }: { turned: boolean; onTurn: (v: boolean) => void; aids?: Aids; onAids?: (a: Aids) => void; onFull: () => void }) {
  const now = prefs.use().device;
  const Kind = DEVICES.find((d) => d.id === now)?.icon ?? IconDeviceDesktop;
  const pick = (id: string, name: string, note: string, Face: Icon) => (
    <button key={id} type="button" role="menuitemradio" aria-checked={id === now} onClick={() => setPrefs({ device: id })}>
      <Face size={16} strokeWidth={1.75} />
      <span>
        {name}
        <small>{note}</small>
      </span>
      {id === now && <IconCheck className="cd-menu-tick" size={14} strokeWidth={2.5} />}
    </button>
  );
  const aid = (which: keyof Aids, name: string, note: string, Face: Icon) =>
    aids && (
      <button type="button" role="menuitemcheckbox" aria-checked={aids[which]} onClick={() => onAids?.({ ...aids, [which]: !aids[which] })}>
        <Face size={16} strokeWidth={1.75} />
        <span>
          {name}
          <small>{note}</small>
        </span>
        {aids[which] && <IconCheck className="cd-menu-tick" size={14} strokeWidth={2.5} />}
      </button>
    );
  return (
    <Menu label={tr("Device and tools")} icon={<Kind size={16} strokeWidth={1.75} />}>
      <p>{tr("Show it on")}</p>
      {pick("", tr("All the room there is"), tr("As wide as this side"), IconDeviceDesktop)}
      {DEVICES.map((d) => pick(d.id, tr(d.name), tr(d.note), d.icon))}
      {now && (
        <button type="button" role="menuitem" onClick={() => onTurn(!turned)}>
          <IconRotate size={16} strokeWidth={1.75} /> <span>{turned ? tr("Stand it up") : tr("Turn it on its side")}</span>
        </button>
      )}
      <p>{tr("Try it out")}</p>
      {aid("pick", tr("Point at a part"), tr("Goes into your next message"), IconCrosshair)}
      {aid("keys", tr("Keys on the screen"), tr("Arrows and space, for games"), IconKeyboard)}
      {aid("fps", tr("Frames a second"), tr("How smoothly it draws"), IconGauge)}
      {document.fullscreenEnabled && (
        <button type="button" role="menuitem" onClick={onFull}>
          <IconMaximize size={16} strokeWidth={1.75} /> <span>{tr("Full screen")}</span>
        </button>
      )}
    </Menu>
  );
}

const KEYS = [
  { key: "ArrowLeft", code: "ArrowLeft", n: 37, name: "Left", face: <IconArrowLeft size={18} /> },
  { key: "ArrowUp", code: "ArrowUp", n: 38, name: "Up", face: <IconArrowUp size={18} /> },
  { key: "ArrowDown", code: "ArrowDown", n: 40, name: "Down", face: <IconArrowDown size={18} /> },
  { key: "ArrowRight", code: "ArrowRight", n: 39, name: "Right", face: <IconArrowRight size={18} /> },
  { key: " ", code: "Space", n: 32, name: "Space", face: "Space" },
  { key: "Enter", code: "Enter", n: 13, name: "Enter", face: "Enter" },
];
/** Keys to press with a thumb. Held down they repeat, as real ones do. */
export function Keys({ remote }: { remote: React.RefObject<Remote | null> }) {
  const held = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const up = (k: (typeof KEYS)[number]) => {
    if (!held.current.has(k.key)) return;
    clearTimeout(held.current.get(k.key));
    held.current.delete(k.key);
    remote.current?.tell({ key: k.key, code: k.code, n: k.n, type: "keyup" });
  };
  const down = (k: (typeof KEYS)[number]) => {
    if (held.current.has(k.key)) return;
    const press = (repeat: boolean) => {
      remote.current?.tell({ key: k.key, code: k.code, n: k.n, type: "keydown", repeat });
      held.current.set(k.key, setTimeout(() => press(true), repeat ? 40 : 380));
    };
    press(false);
  };
  return (
    <div className="cd-keys" role="group" aria-label={tr("Keys for the page")}>
      {KEYS.map((k) => (
        <button
          key={k.code}
          type="button"
          aria-label={tr(k.name)}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            down(k);
          }}
          onPointerUp={() => up(k)}
          onPointerCancel={() => up(k)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            down(k);
          }}
          onKeyUp={() => up(k)}
          onBlur={() => up(k)}
          onContextMenu={(e) => e.preventDefault()}
        >
          {k.face}
        </button>
      ))}
    </div>
  );
}
