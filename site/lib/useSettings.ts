"use client";

import { useSyncExternalStore } from "react";
import { isSlow, onPace } from "@/lib/pace";
import { onSeason, seasonNow } from "@/lib/season";
import { DEFAULTS, getSettings, onSettings } from "@/lib/settings";

export const useSettings = () => useSyncExternalStore(onSettings, getSettings, () => DEFAULTS);

/** What the visitor's own system asks for. */
export const useSystem = (query: string) =>
  useSyncExternalStore(
    (tell) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", tell);
      return () => mq.removeEventListener("change", tell);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );

/** The device is too slow for the best glass. */
export const useSlow = () => useSyncExternalStore(onPace, isSlow, () => false);

/** The holiday it is where the visitor is, or null. */
export const useSeason = () => useSyncExternalStore(onSeason, seasonNow, () => null);
