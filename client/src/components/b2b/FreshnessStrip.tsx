'use client';

import { RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/contexts/LanguageContext';
import { LISTING_LIFECYCLE_DAYS } from '@/lib/constants';
import { formatRelativeDaysLeft, getListingLifecycle } from '@/lib/formatters';
import type { ListingStatus } from '@/types';

interface FreshnessStripProps {
  createdAt: string;
  expiresAt: string;
  status?: ListingStatus;
  isOwner?: boolean;
  isRenewing?: boolean;
  onRenew?: () => void;
  className?: string;
}

export function FreshnessStrip({
  createdAt,
  expiresAt,
  status = 'ACTIVE',
  isOwner = false,
  isRenewing = false,
  onRenew,
  className,
}: FreshnessStripProps) {
  const { language, t } = useTranslation();
  const lifecycle = getListingLifecycle(createdAt, expiresAt, LISTING_LIFECYCLE_DAYS);
  const isClosed = status === 'CLOSED';
  const isExpired = lifecycle.isExpired || status === 'EXPIRED';
  const isUrgent = !isClosed && (lifecycle.isExpiringSoon || isExpired);

  const filledCount = isClosed || isExpired ? 0 : Math.min(LISTING_LIFECYCLE_DAYS, lifecycle.daysRemaining);
  const relativeText = isClosed
    ? t('status.CLOSED')
    : formatRelativeDaysLeft(expiresAt, language);

  const showRenewButton = Boolean(isOwner && onRenew && !isClosed && (isUrgent || lifecycle.daysRemaining <= 4));

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            'text-[13px] font-semibold tabular-nums',
            isUrgent ? 'text-chili-ink' : 'text-buna-muted'
          )}
        >
          {relativeText}
        </span>

        {showRenewButton ? (
          <Button
            type="button"
            variant={isUrgent ? 'destructive' : 'outline'}
            size="sm"
            disabled={isRenewing}
            onClick={(e) => {
              e.stopPropagation();
              onRenew?.();
            }}
          >
            <RefreshCw className={cn('h-4 w-4', isRenewing && 'animate-spin')} />
            <span>{t('actions.renew')}</span>
          </Button>
        ) : (
          <Badge variant={isUrgent ? 'warning' : 'subtle'}>
            {isUrgent && !isExpired ? t('time.expiringSoon') : t(`status.${status}`)}
          </Badge>
        )}
      </div>

      {/* 14 daily freshness ticks draining with age; turns Chili in final 48 hours */}
      <div
        role="img"
        aria-label={relativeText}
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${LISTING_LIFECYCLE_DAYS}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: LISTING_LIFECYCLE_DAYS }, (_, index) => {
          const isRemaining = index < filledCount;
          return (
            <span
              key={index}
              className={cn(
                'h-2 rounded-[2px]',
                isRemaining
                  ? isUrgent
                    ? 'bg-chili'
                    : 'bg-eucalyptus'
                  : 'bg-edge-subtle'
              )}
            />
          );
        })}
      </div>
    </div>
  );
}
