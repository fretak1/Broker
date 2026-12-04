"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_CHOSEN_KEY,
  LANGUAGE_STORAGE_KEY,
  type Language,
  translate,
} from "@/lib/i18n";

interface LanguageContextValue {
  language: Language;
  hasChosenLanguage: boolean;
  isHydrated: boolean;
  setLanguage: (language: Language) => void;
  t: (key: string, variables?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

function readInitialLanguage(): { language: Language; chosen: boolean } {
  if (typeof window === "undefined") {
    return { language: DEFAULT_LANGUAGE, chosen: true };
  }

  const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  const chosenFlag = window.localStorage.getItem(LANGUAGE_CHOSEN_KEY);

  if (stored === "en" || stored === "am") {
    return { language: stored, chosen: true };
  }

  const browserLanguage = window.navigator.language.toLowerCase();
  const detected: Language = browserLanguage.startsWith("am") ? "am" : DEFAULT_LANGUAGE;

  return {
    language: detected,
    chosen: chosenFlag === "1",
  };
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(DEFAULT_LANGUAGE);
  const [hasChosenLanguage, setHasChosenLanguage] = useState<boolean>(true);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  useEffect(() => {
    const initial = readInitialLanguage();
    setLanguageState(initial.language);
    setHasChosenLanguage(initial.chosen);
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !isHydrated) {
      return;
    }

    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    document.documentElement.lang = language;
    document.documentElement.dir = "ltr";
  }, [language, isHydrated]);

  const setLanguage = useCallback((nextLanguage: Language) => {
    setLanguageState(nextLanguage);
    setHasChosenLanguage(true);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
      window.localStorage.setItem(LANGUAGE_CHOSEN_KEY, "1");
    }
  }, []);

  const t = useCallback(
    (key: string, variables?: Record<string, string | number>) => {
      return translate(language, key, variables);
    },
    [language]
  );

  const value = useMemo(
    () => ({
      language,
      hasChosenLanguage,
      isHydrated,
      setLanguage,
      t,
    }),
    [language, hasChosenLanguage, isHydrated, setLanguage, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useTranslation() {
  const context = useContext(LanguageContext);

  if (!context) {
    throw new Error("useTranslation must be used within a LanguageProvider");
  }

  return context;
}
