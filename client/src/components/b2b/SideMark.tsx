'use client';

import { cn } from '@/lib/utils';
import { useTranslation } from '@/contexts/LanguageContext';
import type { ListingType } from '@/types';

interface SideMarkProps {
  type: ListingType;
  showLabel?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Leading edge indicator for cards:
 * - SUPPLY ('አለኝ'): solid Buna edge
 * - DEMAND ('እፈልጋለሁ'): outlined double edge (never relies on color alone)
 */
export function getSideEdgeClass(
  type: ListingType,
  edgeAlign: 'left' | 'right' = 'left'
): string {
  if (edgeAlign === 'right') {
    return type === 'SUPPLY'
      ? 'border-r-[6px] border-r-buna'
      : 'border-r-[6px] border-double border-r-buna';
  }
  return type === 'SUPPLY'
    ? 'border-l-[6px] border-l-buna'
    : 'border-l-[6px] border-double border-l-buna';
}

export function SideMark({
  type,
  showLabel = true,
  size = 'md',
  className,
}: SideMarkProps) {
  const { language, t } = useTranslation();
  const isSupply = type === 'SUPPLY';
  const glyph = isSupply ? t('side.supplyBadge') : t('side.demandBadge');
  const label = isSupply
    ? language === 'am'
      ? t('side.supplyAm')
      : `${t('side.supplyAm')} — ${t('side.supply')}`
    : language === 'am'
      ? t('side.demandAm')
      : `${t('side.demandAm')} — ${t('side.demand')}`;

  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-[6px] border-2 border-buna font-bold leading-none',
          size === 'sm' ? 'h-7 w-7 text-[14px]' : 'h-8 w-8 text-[16px]',
          isSupply ? 'bg-buna text-white' : 'bg-surface text-buna'
        )}
      >
        {glyph}
      </span>
      {showLabel ? (
        <span className="text-[14px] font-semibold text-buna">{label}</span>
      ) : null}
    </span>
  );
}
