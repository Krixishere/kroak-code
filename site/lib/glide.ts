import { calm } from "@/lib/settings";

export type Spot = { x: number; y: number };

/** A sent message lifts out of the field (or the suggestion) and glides to its place, becoming a bubble on the way. */
export function glide(el: HTMLElement, from: Spot) {
  if (calm()) return;
  const to = el.getBoundingClientRect();
  el.animate(
    [
      { transform: `translate(${from.x - to.left}px, ${from.y - to.top}px)`, backgroundColor: "rgb(255 255 255 / 0)", color: "#fff" },
      { offset: 0.4, backgroundColor: "#fff", color: "#000" },
      { transform: "none", backgroundColor: "#fff", color: "#000" },
    ],
    { duration: 460, easing: "cubic-bezier(0.32, 0.72, 0, 1)" },
  );
}
