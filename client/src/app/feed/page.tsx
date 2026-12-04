'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/contexts/LanguageContext';
import { AUTH_TOKEN_KEY } from '@/lib/api';
import { useFeedStore } from '@/store/useFeedStore';
import { FeedFilters } from '@/components/b2b/FeedFilters';
import { LeadCard } from '@/components/b2b/LeadCard';
import { LeadDetailPane } from '@/components/b2b/LeadDetailPane';
import { LeadSkeleton } from '@/components/b2b/LeadSkeleton';
import type { Listing } from '@/types';

export default function FeedPage() {
  const router = useRouter();
  const { t } = useTranslation();
  const {
    listings,
    selectedListing,
    filters,
    page,
    total,
    totalPages,
    isLoading,
    isLoadingMore,
    isOfflineFallback,
    error,
    renewingIds,
    closingIds,
    setFilters,
    resetFilters,
    fetchFeed,
    fetchListingDetail,
    selectListing,
    renewListing,
    closeListing,
  } = useFeedStore();

  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  useEffect(() => {
    fetchFeed(1);
  }, [fetchFeed]);

  const handleSelectListing = (listing: Listing) => {
    selectListing(listing);
    fetchListingDetail(listing.id);
    setMobileDetailOpen(true);
  };

  const handleUnlockRequest = (listing: Listing) => {
    const hasToken =
      typeof window !== 'undefined' && Boolean(window.localStorage.getItem(AUTH_TOKEN_KEY));
    if (!hasToken) {
      toast.info(t('unlock.signInToUnlock'));
      router.push('/login');
      return;
    }
    selectListing(listing);
    setMobileDetailOpen(true);
  };

  const handleRenew = async (listing: Listing) => {
    try {
      await renewListing(listing.id);
      toast.success(t('feed.renewSuccess'));
    } catch (err: any) {
      toast.error(err?.message || t('common.retry'));
    }
  };

  const handleCloseListing = async (listing: Listing) => {
    try {
      await closeListing(listing.id);
      setMobileDetailOpen(false);
      toast.success(t('feed.closeSuccess'));
    } catch (err: any) {
      toast.error(err?.message || t('common.retry'));
    }
  };

  return (
    <main className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-[28px] font-bold text-buna">{t('nav.feed')}</h1>
        <p className="text-[13px] font-semibold text-buna-muted tabular-nums">
          {t('common.resultsCount', { count: total })}
        </p>
      </div>

      {isOfflineFallback ? (
        <div className="flex max-w-[480px] items-center justify-between gap-3 rounded-[8px] border-2 border-buna bg-surface px-3 py-2 text-[13px] font-medium text-buna">
          <span>{t('common.offlineBanner')}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => fetchFeed(1)}>
            {t('common.retry')}
          </Button>
        </div>
      ) : null}

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Left column (~480px): filters + lead cards */}
        <div
          className={`w-full space-y-4 lg:w-[480px] lg:shrink-0 ${
            mobileDetailOpen ? 'hidden lg:block' : 'block'
          }`}
        >
          <FeedFilters
            filters={filters}
            onFiltersChange={(partial) => {
              setFilters(partial);
            }}
            onResetFilters={() => {
              resetFilters();
            }}
          />

          {error && listings.length === 0 ? (
            <div className="w-full max-w-[480px] space-y-3 rounded-[8px] border-2 border-chili bg-surface p-5">
              <p className="text-[16px] font-medium text-chili-ink">{error}</p>
              <Button type="button" onClick={() => fetchFeed(1)}>
                {t('common.retry')}
              </Button>
            </div>
          ) : null}

          {isLoading && listings.length === 0 ? <LeadSkeleton count={3} /> : null}

          {!isLoading && !error && listings.length === 0 ? (
            <div className="w-full max-w-[480px] space-y-4 rounded-[8px] border-2 border-buna bg-surface p-6">
              <p className="text-[16px] text-buna">{t('empty.feed')}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => resetFilters()}>
                  {t('feed.clearFilters')}
                </Button>
                <Button asChild>
                  <Link href="/post">{t('actions.postLead')}</Link>
                </Button>
              </div>
            </div>
          ) : null}

          {listings.length > 0 ? (
            <div className="space-y-4">
              {listings.map((listing) => (
                <LeadCard
                  key={listing.id}
                  listing={listing}
                  isSelected={selectedListing?.id === listing.id}
                  isRenewing={Boolean(renewingIds[listing.id])}
                  onSelect={handleSelectListing}
                  onUnlockClick={handleUnlockRequest}
                  onRenewClick={handleRenew}
                />
              ))}

              {page < totalPages ? (
                <div className="max-w-[480px]">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isLoadingMore}
                    onClick={() => fetchFeed(page + 1)}
                    className="w-full"
                  >
                    {isLoadingMore ? t('common.loading') : t('actions.loadMore')}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Right column: detail pane */}
        <div
          className={`min-w-0 flex-1 lg:sticky lg:top-6 ${
            mobileDetailOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <LeadDetailPane
            listing={selectedListing}
            isRenewing={Boolean(selectedListing && renewingIds[selectedListing.id])}
            isClosing={Boolean(selectedListing && closingIds[selectedListing.id])}
            onBack={() => setMobileDetailOpen(false)}
            onUnlockClick={handleUnlockRequest}
            onRenewClick={handleRenew}
            onCloseListingClick={handleCloseListing}
          />
        </div>
      </div>
    </main>
  );
}
