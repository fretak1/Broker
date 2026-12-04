'use client';

import Image from 'next/image';
import { Handshake, MapPin, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/contexts/LanguageContext';
import { SECTOR_ICONS } from '@/lib/constants';
import { formatEtbRange, getCloudinaryThumbnailUrl } from '@/lib/formatters';
import { SideMark, getSideEdgeClass } from '@/components/b2b/SideMark';
import { FreshnessStrip } from '@/components/b2b/FreshnessStrip';
import { MaskedContactBlock } from '@/components/b2b/MaskedContactBlock';
import type { Listing } from '@/types';

interface LeadCardProps {
  listing: Listing;
  isSelected?: boolean;
  edgeAlign?: 'left' | 'right';
  unlockCostLabel?: string;
  justUnlocked?: boolean;
  isRenewing?: boolean;
  onSelect?: (listing: Listing) => void;
  onUnlockClick?: (listing: Listing) => void;
  onRenewClick?: (listing: Listing) => void;
  className?: string;
}

export function LeadCard({
  listing,
  isSelected = false,
  edgeAlign = 'left',
  unlockCostLabel,
  justUnlocked = false,
  isRenewing = false,
  onSelect,
  onUnlockClick,
  onRenewClick,
  className,
}: LeadCardProps) {
  const { language, t } = useTranslation();
  const SectorIcon = SECTOR_ICONS[listing.category];
  const priceText = formatEtbRange(listing.priceMin, listing.priceMax, language);
  const cityLabel = t(`cities.${listing.city}`);
  const areaLabel = listing.zone
    ? `${listing.subcity}, ${listing.zone}`
    : listing.subcity;
  const trustScore = listing.broker?.trustScore ?? 50;
  const isVerified = Boolean(listing.broker?.isVerified);
  const thumbnail = listing.images?.[0]
    ? getCloudinaryThumbnailUrl(listing.images[0], 480)
    : null;

  return (
    <article
      className={cn(
        'w-full max-w-[480px] rounded-[8px] border-2 bg-surface p-4 text-left transition-colors',
        isSelected ? 'border-taxi-blue' : 'border-buna',
        getSideEdgeClass(listing.type, edgeAlign),
        className
      )}
    >
      {/* Row 1: Side mark + Sector + Deal type */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SideMark type={listing.type} size="sm" />
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="subtle">
            <SectorIcon className="h-3.5 w-3.5" />
            <span>{t(`sectors.${listing.category}`)}</span>
          </Badge>
          <Badge variant="outline">{t(`deals.${listing.dealType}`)}</Badge>
        </div>
      </div>

      {/* Row 2: Price or budget is the headline */}
      {onSelect ? (
        <button
          type="button"
          onClick={() => onSelect(listing)}
          className="mt-3 block w-full rounded-[8px] text-left focus-visible:outline-2 focus-visible:outline-taxi-blue-ink focus-visible:outline-offset-2"
        >
          <p className="text-[23px] font-bold leading-tight text-buna tabular-nums">
            {priceText}
          </p>
          <h3 className="mt-1 text-[16px] font-semibold leading-snug text-buna underline-offset-4 hover:underline">
            {listing.title}
          </h3>
        </button>
      ) : (
        <div className="mt-3 space-y-1">
          <p className="text-[23px] font-bold leading-tight text-buna tabular-nums">
            {priceText}
          </p>
          <h3 className="text-[16px] font-semibold leading-snug text-buna">
            {listing.title}
          </h3>
        </div>
      )}

      {/* Optional low-bandwidth thumbnail */}
      {thumbnail ? (
        <div className="relative mt-3 h-40 w-full overflow-hidden rounded-[8px] border border-edge-subtle bg-chalk">
          <Image
            src={thumbnail}
            alt={listing.title}
            fill
            sizes="(max-width: 520px) 100vw, 480px"
            className="object-cover"
          />
        </div>
      ) : null}

      {/* Row 3: Separate slots for Area, Commission, and Poster Trust */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-[8px] border border-edge-subtle bg-chalk px-2.5 py-2">
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-buna-muted">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{cityLabel}</span>
          </div>
          <p className="mt-0.5 truncate text-[14px] font-semibold text-buna">
            {areaLabel}
          </p>
        </div>

        <div className="rounded-[8px] border border-edge-subtle bg-chalk px-2.5 py-2">
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-buna-muted">
            <Handshake className="h-3.5 w-3.5 shrink-0" />
            <span>{t('match.commission')}</span>
          </div>
          <p className="mt-0.5 truncate text-[14px] font-semibold text-buna">
            {t(`commission.${listing.commissionSplit}`)}
          </p>
        </div>

        <div className="rounded-[8px] border border-edge-subtle bg-chalk px-2.5 py-2">
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-eucalyptus-ink">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>{isVerified ? t('trust.verified') : t('trust.unverified')}</span>
          </div>
          <p className="mt-0.5 text-[14px] font-semibold text-buna tabular-nums">
            {t('trust.score', { score: trustScore })}
          </p>
        </div>
      </div>

      {/* Row 4: 14-day freshness strip */}
      <FreshnessStrip
        createdAt={listing.createdAt}
        expiresAt={listing.expiresAt}
        status={listing.status}
        isOwner={listing.isOwner}
        isRenewing={isRenewing}
        onRenew={onRenewClick ? () => onRenewClick(listing) : undefined}
        className="mt-3 border-t border-edge-subtle pt-3"
      />

      {/* Row 5: Masked contact or in-place revealed contact */}
      <MaskedContactBlock
        isUnlocked={Boolean(listing.isUnlocked)}
        isOwner={Boolean(listing.isOwner)}
        brokerName={listing.broker?.name}
        phoneNumber={listing.broker?.phoneNumber}
        telegramUsername={listing.broker?.telegramUsername}
        unlockCostLabel={unlockCostLabel}
        justUnlocked={justUnlocked}
        onUnlockClick={onUnlockClick ? () => onUnlockClick(listing) : undefined}
        className="mt-3"
      />
    </article>
  );
}
