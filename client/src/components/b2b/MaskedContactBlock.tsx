'use client';

import { Copy, KeyRound, Lock, Phone, Send } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/contexts/LanguageContext';

interface MaskedContactBlockProps {
  isUnlocked: boolean;
  isOwner?: boolean;
  brokerName?: string | null;
  phoneNumber?: string | null;
  telegramUsername?: string | null;
  unlockCostLabel?: string;
  justUnlocked?: boolean;
  onUnlockClick?: () => void;
  className?: string;
}

export function MaskedContactBlock({
  isUnlocked,
  isOwner = false,
  brokerName,
  phoneNumber,
  telegramUsername,
  unlockCostLabel,
  justUnlocked = false,
  onUnlockClick,
  className,
}: MaskedContactBlockProps) {
  const { t } = useTranslation();
  const canView = isUnlocked || isOwner;

  const handleCopy = async () => {
    if (!phoneNumber || typeof navigator === 'undefined') return;
    try {
      await navigator.clipboard.writeText(phoneNumber);
      toast.success(t('actions.copied'));
    } catch {
      toast.error(t('actions.copyNumber'));
    }
  };

  if (!canView) {
    return (
      <div
        className={cn(
          'space-y-3 rounded-[8px] border border-edge-subtle bg-chalk p-3',
          className
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-buna bg-surface text-buna">
              <Lock className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold text-buna">
                {t('unlock.lockedPlaceholder')}
              </p>
              <p className="text-[13px] text-buna-muted">
                {t('unlock.lockedNumber')}
              </p>
            </div>
          </div>

          {unlockCostLabel ? (
            <span className="shrink-0 rounded-full border border-buna bg-surface px-2.5 py-1 text-[13px] font-semibold text-buna tabular-nums">
              {unlockCostLabel}
            </span>
          ) : null}
        </div>

        {onUnlockClick ? (
          <Button
            type="button"
            className="w-full justify-center"
            onClick={(e) => {
              e.stopPropagation();
              onUnlockClick();
            }}
          >
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-adey-yellow text-adey-ink">
              <KeyRound className="h-3.5 w-3.5" />
            </span>
            <span>{t('actions.getPhoneNumber')}</span>
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'space-y-3 rounded-[8px] border-2 border-buna bg-surface p-3',
        justUnlocked && 'unlock-reveal-flash',
        className
      )}
    >
      <div className="space-y-0.5">
        <p className="text-[16px] font-bold text-buna">
          {brokerName || t('unlock.lockedPlaceholder')}
        </p>
        <p className="text-[19px] font-bold text-buna tabular-nums">
          {phoneNumber || ''}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {phoneNumber ? (
          <Button asChild className="flex-1 min-w-[110px]">
            <a href={`tel:${phoneNumber}`} onClick={(e) => e.stopPropagation()}>
              <Phone className="h-4 w-4" />
              <span>{t('actions.call')}</span>
            </a>
          </Button>
        ) : null}

        {telegramUsername ? (
          <Button asChild variant="outline" className="flex-1 min-w-[110px]">
            <a
              href={`https://t.me/${telegramUsername.replace(/^@/, '')}`}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
            >
              <Send className="h-4 w-4" />
              <span>{t('actions.telegram')}</span>
            </a>
          </Button>
        ) : null}

        {phoneNumber ? (
          <Button
            type="button"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              handleCopy();
            }}
          >
            <Copy className="h-4 w-4" />
            <span>{t('actions.copyNumber')}</span>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
