'use client';

import { useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from '@/contexts/LanguageContext';
import { B2B_CITIES, getSubcitiesForCity } from '@/lib/b2bLocations';
import { DEAL_TYPES, SECTORS } from '@/lib/constants';
import type { FeedFiltersState } from '@/store/useFeedStore';
import type { City, DealType, ListingType, Sector } from '@/types';

interface FeedFiltersProps {
  filters: FeedFiltersState;
  onFiltersChange: (partial: Partial<FeedFiltersState>) => void;
  onResetFilters: () => void;
}

export function FeedFilters({
  filters,
  onFiltersChange,
  onResetFilters,
}: FeedFiltersProps) {
  const { language, t } = useTranslation();
  const [showMore, setShowMore] = useState(false);
  const [minDraft, setMinDraft] = useState(filters.priceMin);
  const [maxDraft, setMaxDraft] = useState(filters.priceMax);

  const subcities = useMemo(() => {
    if (filters.city === 'ALL') return [];
    return getSubcitiesForCity(filters.city);
  }, [filters.city]);

  const hasExtraFilters = Boolean(
    filters.city !== 'ALL' ||
      filters.category !== 'ALL' ||
      filters.dealType !== 'ALL' ||
      filters.subcity ||
      filters.priceMin ||
      filters.priceMax
  );

  const handleApplyPrice = (e: React.FormEvent) => {
    e.preventDefault();
    onFiltersChange({ priceMin: minDraft, priceMax: maxDraft });
  };

  const handleClear = () => {
    setMinDraft('');
    setMaxDraft('');
    onResetFilters();
  };

  return (
    <section className="w-full max-w-[480px] space-y-3">
      {/* Bilateral side tabs: አለኝ (SUPPLY) vs እፈልጋለሁ (DEMAND) */}
      <Tabs
        value={filters.type}
        onValueChange={(val) => onFiltersChange({ type: val as ListingType })}
        className="w-full"
      >
        <TabsList className="grid h-auto w-full grid-cols-2 rounded-[8px] border-2 border-buna bg-surface p-1">
          <TabsTrigger
            value="SUPPLY"
            className="min-h-[44px] gap-2 rounded-[6px] text-[15px] font-bold data-[state=active]:bg-buna data-[state=active]:text-white"
          >
            <span>አ</span>
            <span>
              {language === 'am'
                ? t('side.supplyAm')
                : `${t('side.supplyAm')} — ${t('side.supply')}`}
            </span>
          </TabsTrigger>
          <TabsTrigger
            value="DEMAND"
            className="min-h-[44px] gap-2 rounded-[6px] text-[15px] font-bold data-[state=active]:border-2 data-[state=active]:border-buna data-[state=active]:bg-chalk data-[state=active]:text-buna"
          >
            <span>እ</span>
            <span>
              {language === 'am'
                ? t('side.demandAm')
                : `${t('side.demandAm')} — ${t('side.demand')}`}
            </span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* City chips */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onFiltersChange({ city: 'ALL' })}
          aria-pressed={filters.city === 'ALL'}
          className={cn(
            'min-h-[44px] rounded-full border px-3.5 text-[13px] font-semibold',
            filters.city === 'ALL'
              ? 'border-taxi-blue bg-taxi-blue text-white'
              : 'border-buna bg-surface text-buna hover:bg-chalk'
          )}
        >
          {t('common.all')}
        </button>
        {B2B_CITIES.map((city) => {
          const active = filters.city === city.value;
          return (
            <button
              key={city.value}
              type="button"
              onClick={() => onFiltersChange({ city: city.value as City })}
              aria-pressed={active}
              className={cn(
                'min-h-[44px] rounded-full border px-3.5 text-[13px] font-semibold',
                active
                  ? 'border-taxi-blue bg-taxi-blue text-white'
                  : 'border-buna bg-surface text-buna hover:bg-chalk'
              )}
            >
              {language === 'am' ? city.labelAm : city.labelEn}
            </button>
          );
        })}
      </div>

      {/* Sector chips */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onFiltersChange({ category: 'ALL' })}
          aria-pressed={filters.category === 'ALL'}
          className={cn(
            'min-h-[44px] rounded-full border px-3.5 text-[13px] font-semibold',
            filters.category === 'ALL'
              ? 'border-buna bg-buna text-white'
              : 'border-edge-subtle bg-surface text-buna hover:border-buna'
          )}
        >
          {t('common.all')}
        </button>
        {SECTORS.map((sector) => {
          const active = filters.category === sector;
          return (
            <button
              key={sector}
              type="button"
              onClick={() => onFiltersChange({ category: sector as Sector })}
              aria-pressed={active}
              className={cn(
                'min-h-[44px] rounded-full border px-3.5 text-[13px] font-semibold',
                active
                  ? 'border-buna bg-buna text-white'
                  : 'border-edge-subtle bg-surface text-buna hover:border-buna'
              )}
            >
              {t(`sectors.${sector}`)}
            </button>
          );
        })}
      </div>

      {/* Deal type chips + toggle for subcity & price */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onFiltersChange({ dealType: 'ALL' })}
            aria-pressed={filters.dealType === 'ALL'}
            className={cn(
              'min-h-[44px] rounded-full border px-3.5 text-[13px] font-semibold',
              filters.dealType === 'ALL'
                ? 'border-buna bg-buna text-white'
                : 'border-edge-subtle bg-surface text-buna hover:border-buna'
            )}
          >
            {t('common.all')}
          </button>
          {DEAL_TYPES.map((deal) => {
            const active = filters.dealType === deal;
            return (
              <button
                key={deal}
                type="button"
                onClick={() => onFiltersChange({ dealType: deal as DealType })}
                aria-pressed={active}
                className={cn(
                  'min-h-[44px] rounded-full border px-3.5 text-[13px] font-semibold',
                  active
                    ? 'border-buna bg-buna text-white'
                    : 'border-edge-subtle bg-surface text-buna hover:border-buna'
                )}
              >
                {t(`deals.${deal}`)}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowMore((prev) => !prev)}
          aria-expanded={showMore}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-buna bg-surface px-3.5 text-[13px] font-semibold text-buna hover:bg-chalk"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>{showMore ? t('feed.hideFilters') : t('feed.moreFilters')}</span>
        </button>
      </div>

      {/* Optional subcity + price filter drawer */}
      {showMore ? (
        <form
          onSubmit={handleApplyPrice}
          className="space-y-3 rounded-[8px] border border-buna bg-surface p-3"
        >
          {subcities.length > 0 ? (
            <div className="space-y-1">
              <label
                htmlFor="feed-subcity"
                className="block text-[13px] font-semibold text-buna"
              >
                {t('feed.subcityFilter')}
              </label>
              <select
                id="feed-subcity"
                value={filters.subcity}
                onChange={(e) => onFiltersChange({ subcity: e.target.value })}
                className="min-h-[44px] w-full rounded-[8px] border border-buna bg-surface px-3 text-[14px] text-buna"
              >
                <option value="">{t('feed.allSubcities')}</option>
                {subcities.map((sc) => (
                  <option key={sc} value={sc}>
                    {sc}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="feed-min-price"
                className="block text-[13px] font-semibold text-buna"
              >
                {t('feed.minPrice')}
              </label>
              <Input
                id="feed-min-price"
                type="number"
                min={0}
                inputMode="numeric"
                value={minDraft}
                onChange={(e) => setMinDraft(e.target.value)}
                className="mt-1 tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="feed-max-price"
                className="block text-[13px] font-semibold text-buna"
              >
                {t('feed.maxPrice')}
              </label>
              <Input
                id="feed-max-price"
                type="number"
                min={0}
                inputMode="numeric"
                value={maxDraft}
                onChange={(e) => setMaxDraft(e.target.value)}
                className="mt-1 tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm">
              {t('feed.applyFilters')}
            </Button>
            {hasExtraFilters ? (
              <Button type="button" variant="outline" size="sm" onClick={handleClear}>
                {t('feed.clearFilters')}
              </Button>
            ) : null}
          </div>
        </form>
      ) : null}
    </section>
  );
}
