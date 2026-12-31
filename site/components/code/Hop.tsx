"use client";

import { useEffect, useRef, useState } from "react";
import { IconX } from "@/components/keyline";
import { hopGame, type HopGame } from "@/lib/code/hop-game";
import { many, tr } from "@/lib/code/i18n";
import { calm } from "@/lib/settings";

// Something to do while an answer is being written: hold to gather strength, let go to jump to the next lily pad.

const best = () => {
  try {
    return Number(localStorage.getItem("krix-hop")) || 0;
  } catch {
    return 0;
  }
};

export default function Hop({ onClose }: { onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<HopGame | null>(null);
  const [score, setScore] = useState(0);
  const [top, setTop] = useState(best);
  /** Set once it is in the water: whether nobody got this far before. */
  const [over, setOver] = useState<{ record: boolean } | null>(null);

  useEffect(() => {
    const el = canvas.current!;
    el.focus({ preventScroll: true });
    const g = (game.current = hopGame(
      el,
      {
        perfect: tr("Perfect"),
        score: (n) => {
          setScore(n);
          setOver(null);
        },
        over: (n) => {
          const record = n > best();
          setOver({ record });
          if (!record) return;
          setTop(n);
          try {
            localStorage.setItem("krix-hop", String(n));
          } catch {
            /* only the record is lost */
          }
        },
      },
      calm(),
    ));
    return () => g.stop();
  }, []);

  return (
    <div className="cd-hop">
      <header>
        <b key={score}>{score}</b>
        <span>{tr("Best")} {top}</span>
        <button type="button" className="icon-btn" aria-label={tr("Close the game")} onClick={onClose}>
          <IconX size={16} strokeWidth={2} />
        </button>
      </header>
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-label={tr("Frog hop. Hold space to gather strength, let go to jump.")}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          game.current?.down();
        }}
        onPointerUp={() => game.current?.up()}
        onPointerCancel={() => game.current?.up()}
        onBlur={() => game.current?.up()}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            return onClose();
          }
          if (e.key !== " " && e.key !== "Enter") return;
          e.preventDefault();
          if (!e.repeat) game.current?.down();
        }}
        onKeyUp={(e) => (e.key === " " || e.key === "Enter") && game.current?.up()}
      />
      <p aria-live="polite">{over ? tr(over.record ? "A new record: {0}. Press to try again." : "Splash. {0}. Press to try again.", many(score, "point")) : tr("Hold, then let go to jump. The middle of a pad and the flies count for more.")}</p>
    </div>
  );
}
