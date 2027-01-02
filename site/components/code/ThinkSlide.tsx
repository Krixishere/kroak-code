"use client";

import { useEffect, useRef, useState } from "react";
import Slider from "@/components/kropla/Slider";
import { IconBrain, IconChevronDown } from "@/components/keyline";
import { fitEffort, type ModelInfo } from "@/lib/ai-models";
import { tr } from "@/lib/code/i18n";
import type { Prefs } from "@/lib/code/store";
import { calm } from "@/lib/settings";
import { levels, Menu } from "./bits";

type Level = Prefs["think"];
const ABOUT: Record<Level, string> = {
  off: "It answers right away. Good for small changes.",
  low: "A short look at the question before the answer.",
  medium: "A good measure for most questions.",
  high: "For features with many parts, and for faults that hide.",
  xhigh: "For hard problems. It takes longer and uses more tokens.",
  max: "All the model has. It is slow and takes the most tokens.",
};

/** How hard it thinks, behind one word beside the model: a slider over a field of lights, which wakes as far as it is pulled. */
export default function ThinkSlide({ value, model, onChange }: { value: Level; model?: ModelInfo; onChange: (v: Level) => void }) {
  const has = levels(model);
  const at = Math.max(0, has.findIndex((x) => x.value === (value === "off" ? value : fitEffort(value, model))));
  const now = has[at];
  return (
    <Menu
      label={tr("Thinking")}
      role="dialog"
      className="field kp-select cd-pick cd-think"
      icon={<IconBrain size={16} strokeWidth={1.75} />}
      text={
        <>
          <span>{now.label}</span>
          <IconChevronDown size={15} strokeWidth={2} aria-hidden="true" />
        </>
      }
    >
      <div className="cd-mind">
        <h4>
          {tr("Thinking")}
          <Roll text={now.label} at={at} />
        </h4>
        <div className="cd-mind-run">
          <Lights share={has.length > 1 ? at / (has.length - 1) : 0} />
          <Slider label={tr("Thinking")} min={0} max={has.length - 1} value={at} text={now.label} onChange={(i) => onChange(has[i].value)} />
        </div>
        <p className="cd-mind-ends" aria-hidden="true">
          <span>{tr("Faster")}</span>
          <span>{tr("Smarter")}</span>
        </p>
        <p>{tr(ABOUT[now.value])}</p>
      </div>
    </Menu>
  );
}

/** The name of the level. A new one comes from the side it was pulled to. */
function Roll({ text, at }: { text: string; at: number }) {
  const [was, setWas] = useState({ at, way: 0 });
  if (was.at !== at) setWas({ at, way: at > was.at ? 1 : -1 });
  return (
    <b key={at} data-way={was.way || undefined}>
      {text}
    </b>
  );
}

const STEP = 7;
const DOT = 2.6;
/** Dots behind the slider. Those the knob has passed glow like embers, and livelier the further it stands. */
function Lights({ share }: { share: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const to = useRef(share);
  const wake = useRef<() => void>(() => {});
  useEffect(() => {
    to.current = share;
    wake.current();
  }, [share]);
  useEffect(() => {
    const el = ref.current;
    const g = el?.getContext("2d");
    if (!el || !g) return;
    let frame = 0;
    let at = to.current;
    let before = 0;
    const draw = (t: number) => {
      frame = 0;
      const still = calm();
      const dt = Math.min(50, t - before || 16);
      before = t;
      at = still ? to.current : at + (to.current - at) * (1 - Math.exp(-dt / 90));
      const k = Math.min(3, devicePixelRatio || 1);
      const [w, h] = [el.clientWidth, el.clientHeight];
      if (el.width !== Math.round(w * k) || el.height !== Math.round(h * k)) [el.width, el.height] = [Math.round(w * k), Math.round(h * k)];
      g.setTransform(k, 0, 0, k, 0, 0);
      g.clearRect(0, 0, w, h);
      const cols = Math.floor(w / STEP);
      const rows = Math.floor(h / STEP);
      const [x0, y0] = [(w - (cols - 1) * STEP) / 2, (h - (rows - 1) * STEP) / 2];
      const edge = at * (cols - 1);
      for (let c = 0; c < cols; c++)
        for (let r = 0; r < rows; r++) {
          const noise = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
          const own = noise - Math.floor(noise);
          const pulse = still ? own : (Math.sin(t * (0.0016 + 0.0034 * at) + own * 40 + c * 0.35) + 1) / 2;
          const on = at < 0.01 ? 0 : Math.min(1, Math.max(0, (edge - c) / 3 + 0.5));
          const heat = on * (0.3 + (0.25 + 0.45 * at) * pulse);
          // From a dot that is out, over ember red, to nearly white.
          const red = 110 + 145 * Math.min(1, heat * 1.6);
          const rest = heat > 0.55 ? (heat - 0.55) * 2.2 : 0;
          g.fillStyle = on > 0.02 ? `rgb(${red} ${72 + 165 * rest} ${56 + 175 * rest} / ${0.16 + 0.84 * Math.min(1, heat * 1.5)})` : "rgb(255 255 255 / 0.16)";
          g.beginPath();
          g.arc(x0 + c * STEP, y0 + r * STEP, (DOT / 2) * (0.85 + 0.35 * heat), 0, 7);
          g.fill();
        }
      if (!still && (to.current > 0 || at > 0.002)) frame = requestAnimationFrame(draw);
    };
    wake.current = () => void (frame ||= requestAnimationFrame(draw));
    wake.current();
    const size = new ResizeObserver(() => wake.current());
    size.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      wake.current = () => {};
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" />;
}
