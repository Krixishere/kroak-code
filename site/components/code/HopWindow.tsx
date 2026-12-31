"use client";

import { makeState } from "@/lib/code/store";
import { tr } from "@/lib/code/i18n";
import Hop from "./Hop";

const hop = makeState({ open: false });
/** The frog among the lights of the thinking was pressed. */
export const openHop = () => hop.set({ open: true });

/** The game in a corner of its own, so that the answer can be watched behind it. */
export default function HopWindow() {
  const { open } = hop.use();
  if (!open) return null;
  return (
    <section className="cd-hop-win" aria-label={tr("Frog hop")}>
      <Hop onClose={() => hop.set({ open: false })} />
    </section>
  );
}
