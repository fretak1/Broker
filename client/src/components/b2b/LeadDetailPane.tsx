'use client';

import Image from 'next/image';
import { ArrowLeft, Handshake, MapPin, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/contexts/LanguageContext';
import { SECTOR_ICONS } from '@/lib/constants';
import { formatEtbRange, getCloudinaryThumbnailUrl } from '@/lib/formatters';
import { SideMark, getSideEdgeClass } from '@/components/b2b/SideMark';
import { FreshnessStrip } from '@/components/b2b/FreshnessStrip';
import { MaskedContactBlock } from '@/components/b2b/MaskedContactBlock';
import type { Listing } from '@/types';

interface LeadDetailPaneProps {
  listing: Listing | null;
  unlockCostLabel?: string;
  justUnlocked?: boolean;
  isRenewing?: boolean;
  isClosing?: boolean;
  onBack?: () => void;
  onUnlockClick?: (listing: Listing) => void;
  onRenewClick?: (listing: Listing) => void;
  onCloseListingClick?: (listing: Listing) => void;
}

export function LeadDetailPane({
  listing,
  unlockCostLabel,
  justUnlocked = false,
  isRenewing = false,
  isClosing = false,
  onBack,
  onUnlockClick,
  onRenewClick,
  onCloseListingClick,
}: LeadDetailPaneProps) {
  const { language, t } = useTranslation();

  if (!listing) {
    return (
      <aside className="hidden rounded-[8px] border border-edge-subtle bg-surface p-6 lg:block">
        <p className="text-[16px] text-buna-muted">{t('feed.selectLeadHint')}</p>
      </aside>
    );
  }

  const SectorIcon = SECTOR_ICONS[listing.category];
  const priceText = formatEtbRange(listing.priceMin, listing.priceMax, language);
  const areaText = listing.zone
    ? `${listing.subcity}, ${listing.zone}`
    : listing.subcity;
  const trustScore = listing.broker?.trustScore ?? 50;
  const isVerified = Boolean(listing.broker?.isVerified);

  const specRows: Array<{ label: string; value: string }> = [];
  if (listing.bedrooms !== null && listing.bedrooms !== undefined) {
    specRows.push({ label: t('feed.bedrooms'), value: String(listing.bedrooms) });
  }
  if (listing.bathrooms !== null && listing.bathrooms !== undefined) {
    specRows.push({ label: t('feed.bathrooms'), value: String(listing.bathrooms) });
  }
  if (listing.areaSqM !== null && listing.areaSqM !== undefined) {
    specRows.push({ label: t('feed.areaSqM'), value: String(listing.areaSqM) });
  }
  if (listing.vehicleMake || listing.vehicleModel || listing.vehicleYear) {
    const vehicleParts = [listing.vehicleMake, listing.vehicleModel, listing.vehicleYear]
      .filter(Boolean)
      .join(' ');
    specRows.push({ label: t('feed.vehicle'), value: vehicleParts });
  }
  if (listing.transmission) {
    specRows.push({ label: t('feed.transmission'), value: listing.transmission });
  }

  return (
    <aside
      className={`rounded-[8px] border-2 border-buna bg-surface p-5 ${getSideEdgeClass(
        listing.type,
        'left'
      )}`}
    >
      {onBack ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          className="mb-4 lg:hidden"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t('feed.backToList')}</span>
        </Button>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SideMark type={listing.type} />
        <div className="flex flex-wrap items-center gap-1.5">
          {listing.isOwner ? <Badge variant="secondary">{t('feed.yourLead')}</Badge> : null}
          <Badge variant="subtle">
            <SectorIcon className="h-3.5 w-3.5" />
            <span>{t(`sectors.${listing.category}`)}</span>
          </Badge>
          <Badge variant="outline">{t(`deals.${listing.dealType}`)}</Badge>
        </div>
      </div>

      <div className="mt-4 space-y-1">
        <p className="text-[28px] font-bold leading-tight text-buna tabular-nums">
          {priceText}
        </p>
        <h2 className="text-[19px] font-bold text-buna">{listing.title}</h2>
      </div>

      {/* Location, Commission, Trust slots */}
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-[8px] border border-edge-subtle bg-chalk px-3 py-2">
          <div className="flex items-center gap-1.5 text-[13px] text-buna-muted">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span>{t(`cities.${listing.city}`)}</span>
          </div>
          <p className="mt-0.5 text-[14px] font-semibold text-buna">{areaText}</p>
        </div>

        <div className="rounded-[8px] border border-edge-subtle bg-chalk px-3 py-2">
          <div className="flex items-center gap-1.5 text-[13px] text-buna-muted">
            <Handshake className="h-3.5 w-3.5 shrink-0" />
            <span>{t('match.commission')}</span>
          </div>
          <p className="mt-0.5 text-[14px] font-semibold text-buna">
            {t(`commission.${listing.commissionSplit}`)}
          </p>
        </div>

        <div className="rounded-[8px] border border-edge-subtle bg-chalk px-3 py-2">
          <div className="flex items-center gap-1.5 text-[13px] text-eucalyptus-ink">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>{isVerified ? t('trust.verified') : t('trust.unverified')}</span>
          </div>
          <p className="mt-0.5 text-[14px] font-semibold text-buna tabular-nums">
            {t('trust.score', { score: trustScore })}
          </p>
        </div>
      </div>

      {/* Photos (Supply) */}
      {listing.images && listing.images.length > 0 ? (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {listing.images.slice(0, 4).map((img, idx) => (
            <div
              key={`${listing.id}-img-${idx}`}
              className="relative h-36 overflow-hidden rounded-[8px] border border-edge-subtle bg-chalk"
            >
              <Image
                src={getCloudinaryThumbnailUrl(img, 480)}
                alt={`${listing.title} ${idx + 1}`}
                fill
                sizes="(max-width: 768px) 50vw, 240px"
                className="object-cover"
              />
            </div>
          ))}
        </div>
      ) : null}

      {/* Description */}
      {listing.description ? (
        <div className="mt-4 space-y-1 border-t border-edge-subtle pt-4">
          <h3 className="text-[14px] font-semibold text-buna-muted">
            {t('feed.description')}
          </h3>
          <p className="whitespace-pre-line text-[16px] text-buna">{listing.description}</p>
        </div>
      ) : null}

      {/* Dynamic Category Specs */}
      {specRows.length > 0 ? (
        <div className="mt-4 space-y-2 border-t border-edge-subtle pt-4">
          <h3 className="text-[14px] font-semibold text-buna-muted">{t('feed.specs')}</h3>
          <div className="grid grid-cols-2 gap-2">
            {specRows.map((row) => (
              <div
                key={row.label}
                className="rounded-[8px] border border-edge-subtle bg-chalk px-3 py-2"
              >
                <p className="text-[13px] text-buna-muted">{row.label}</p>
                <p className="text-[15px] font-semibold text-buna tabular-nums">
                  {row.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Freshness strip + own lead actions */}
      <FreshnessStrip
        createdAt={listing.createdAt}
        expiresAt={listing.expiresAt}
        status={listing.status}
        isOwner={listing.isOwner}
        isRenewing={isRenewing}
        onRenew={onRenewClick ? () => onRenewClick(listing) : undefined}
        className="mt-4 border-t border-edge-subtle pt-4"
      />

      {listing.isOwner && listing.status !== 'CLOSED' && onCloseListingClick ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={isClosing}
            onClick={() => onCloseListingClick(listing)}
          >
            {t('actions.closeDeal')}
          </Button>
        </div>
      ) : null}

      {/* Contact section */}
      <MaskedContactBlock
        isUnlocked={Boolean(listing.isUnlocked)}
        isOwner={Boolean(listing.isOwner)}
        brokerName={listing.broker?.name}
        phoneNumber={listing.broker?.phoneNumber}
        telegramUsername={listing.broker?.telegramUsername}
        unlockCostLabel={unlockCostLabel}
        justUnlocked={justUnlocked}
        onUnlockClick={onUnlockClick ? () => onUnlockClick(listing) : undefined}
        className="mt-4"
      />
    </aside>
  );
}
