"use client";

import Lenis from "lenis";
import { useEffect } from "react";
import { SYSTEM_CALM } from "@/lib/settings";
import { useSettings, useSystem } from "@/lib/useSettings";

/** A link glides like a spring without a swing: off softly, soon under way, and it settles slowly. */
const settle = (t: number) => 1 - (1 + 9 * t + (9 * t) ** 2 / 2) * Math.exp(-9 * t);
const GLIDE = { offset: -40, easing: (t: number) => settle(t) / settle(1) };

/** Smooth scrolling, with the links in the bar gliding to their part of the page. Off with reduced motion.
 * Boxes that scroll by themselves (lists, menus, windows) keep their own. */
export default function SiteEffects() {
  const asked = useSettings().calm;
  const still = useSystem(SYSTEM_CALM) || asked;
  useEffect(() => {
    if (still) return;
    const lenis = new Lenis({ lerp: 0.1, allowNestedScroll: true, prevent: (el) => el.localName === "dialog" });
    // Its clock never leaps: after a frame that took long the page goes on from where it was, it doesn't catch up.
    let raf = 0;
    let last = performance.now();
    let clock = 0;
    const tick = (now: number) => {
      clock += Math.min(34, Math.max(0, now - last));
      last = now;
      lenis.raf(clock);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // The browser would jump to the place first and the glide would start from there, all the way back. So the jump is
    // ours. From the keyboard it stays the browser's: at once, and the focus goes along.
    const click = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.<HTMLAnchorElement>("a[href*='#']");
      if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.target === "_blank") return;
      if (e.isTrusted && !e.detail) return;
      const { origin, pathname, search, hash } = new URL(link.href);
      const place = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)));
      if (!place || origin !== location.origin || pathname !== location.pathname || search !== location.search) return;
      e.preventDefault();
      if (hash !== location.hash) history.pushState(null, "", hash);
      // Far away takes a little longer than next door.
      const far = Math.abs(place.getBoundingClientRect().top);
      lenis.scrollTo(place, { ...GLIDE, duration: Math.min(0.95, 0.6 + far / 8000) });
    };
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("click", click);
      cancelAnimationFrame(raf);
      lenis.destroy();
    };
  }, [still]);
  return null;
}
