"use client";

import { createContext, useContext } from "react";
import type { Lang } from "@/lib/code/i18n";

/** Somebody the owner added under People: Kroak Code is all they see of the admin. */
export type Guest = { id: string; email: string; signOut: () => Promise<void> };

/** Who sits here, and the language it is in. */
export const Place = createContext<{ guest: Guest | null; lang: Lang; onLang: (l: Lang) => void }>({ guest: null, lang: "en", onLang: () => {} });
export const usePlace = () => useContext(Place);
export const useGuest = () => useContext(Place).guest;
