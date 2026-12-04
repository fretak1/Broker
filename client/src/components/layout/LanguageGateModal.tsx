"use client";

import { useState } from "react";
import { useTranslation } from "@/contexts/LanguageContext";
import type { Language } from "@/lib/i18n";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function LanguageGateModal() {
  const { language, hasChosenLanguage, isHydrated, setLanguage } = useTranslation();
  const [selected, setSelected] = useState<Language>(language);

  if (!isHydrated || hasChosenLanguage) {
    return null;
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          setLanguage(selected);
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="max-w-[420px] rounded-[20px] border-2 border-buna bg-surface p-6 text-buna shadow-none"
      >
        <DialogHeader className="text-left">
          <p className="text-[13px] font-semibold text-buna-muted">DelalaNetwork</p>
          <DialogTitle className="text-[23px] font-bold leading-snug text-buna">
            Choose language / ቋንቋ ይምረጡ
          </DialogTitle>
          <DialogDescription className="text-[14px] text-buna-muted">
            Switch anytime in Me. / በማንኛውም ጊዜ ከ «እኔ» ክፍል መቀየር ይችላሉ።
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-3">
          <button
            type="button"
            onClick={() => setSelected("am")}
            aria-pressed={selected === "am"}
            className={`flex min-h-[52px] items-center justify-between rounded-[8px] border-2 px-4 text-left text-[17px] font-semibold ${
              selected === "am"
                ? "border-taxi-blue bg-chalk text-buna"
                : "border-edge-subtle bg-surface text-buna"
            }`}
          >
            <span>አማርኛ</span>
            <span className="text-[14px] text-buna-muted">Amharic</span>
          </button>

          <button
            type="button"
            onClick={() => setSelected("en")}
            aria-pressed={selected === "en"}
            className={`flex min-h-[52px] items-center justify-between rounded-[8px] border-2 px-4 text-left text-[16px] font-semibold ${
              selected === "en"
                ? "border-taxi-blue bg-chalk text-buna"
                : "border-edge-subtle bg-surface text-buna"
            }`}
          >
            <span>English</span>
            <span className="text-[13px] text-buna-muted">እንግሊዝኛ</span>
          </button>
        </div>

        <Button
          type="button"
          onClick={() => setLanguage(selected)}
          className="w-full"
        >
          {selected === "am" ? "ቀጥል" : "Continue"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
