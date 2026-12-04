"use client";

import { cn } from "@/lib/utils";
import { type Language } from "@/lib/i18n";
import { useTranslation } from "@/contexts/LanguageContext";

interface LanguageSwitcherProps {
  className?: string;
  compact?: boolean;
}

const languageOptions: Array<{ value: Language; shortLabel: string; fullLabel: string }> = [
  { value: "en", shortLabel: "EN", fullLabel: "English" },
  { value: "am", shortLabel: "አማ", fullLabel: "አማርኛ" },
];

export function LanguageSwitcher({ className, compact = false }: LanguageSwitcherProps) {
  const { language, setLanguage, t } = useTranslation();

  return (
    <div
      role="group"
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-buna bg-surface p-1",
        className
      )}
      aria-label={t("common.language")}
    >
      {languageOptions.map((option) => {
        const isActive = language === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => setLanguage(option.value)}
            className={cn(
              "min-h-[44px] min-w-[44px] rounded-full px-3 text-[13px] font-semibold transition-colors",
              isActive
                ? "bg-taxi-blue text-white"
                : "text-buna hover:bg-chalk"
            )}
            title={option.fullLabel}
            aria-pressed={isActive}
          >
            {compact ? option.shortLabel : option.fullLabel}
          </button>
        );
      })}
    </div>
  );
}
