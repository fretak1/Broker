import { create } from 'zustand';
import { api, API_ROUTES } from '@/lib/api';
import type {
  City,
  DealType,
  Listing,
  ListingType,
  RevealedBrokerContact,
  Sector,
} from '@/types';

const FEED_CACHE_KEY = 'delalanetwork-cached-feed-v1';

export interface FeedFiltersState {
  type: ListingType;
  city: City | 'ALL';
  category: Sector | 'ALL';
  dealType: DealType | 'ALL';
  subcity: string;
  priceMin: string;
  priceMax: string;
}

const DEFAULT_FILTERS: FeedFiltersState = {
  type: 'SUPPLY',
  city: 'ALL',
  category: 'ALL',
  dealType: 'ALL',
  subcity: '',
  priceMin: '',
  priceMax: '',
};

interface CachedFeedPayload {
  type: ListingType;
  listings: Listing[];
  savedAt: number;
}

function writeCachedFeed(type: ListingType, listings: Listing[]) {
  if (typeof window === 'undefined') return;
  try {
    const payload: CachedFeedPayload = {
      type,
      listings: listings.slice(0, 30),
      savedAt: Date.now(),
    };
    window.localStorage.setItem(FEED_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

function readCachedFeed(type: ListingType): Listing[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FEED_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CachedFeedPayload;
    if (!Array.isArray(parsed.listings)) return [];
    return parsed.listings.filter((item) => item.type === type);
  } catch {
    return [];
  }
}

interface FeedState {
  listings: Listing[];
  selectedListing: Listing | null;
  filters: FeedFiltersState;
  page: number;
  total: number;
  totalPages: number;
  isLoading: boolean;
  isLoadingMore: boolean;
  isOfflineFallback: boolean;
  error: string | null;
  renewingIds: Record<string, boolean>;
  closingIds: Record<string, boolean>;
  setFilters: (partial: Partial<FeedFiltersState>) => Promise<void>;
  resetFilters: () => Promise<void>;
  fetchFeed: (page?: number) => Promise<void>;
  fetchListingDetail: (id: string) => Promise<Listing | null>;
  selectListing: (listing: Listing | null) => void;
  renewListing: (id: string) => Promise<Listing>;
  closeListing: (id: string) => Promise<Listing>;
  applyUnlockedContact: (listingId: string, contact: RevealedBrokerContact) => void;
}

export const useFeedStore = create<FeedState>((set, get) => ({
  listings: [],
  selectedListing: null,
  filters: DEFAULT_FILTERS,
  page: 1,
  total: 0,
  totalPages: 1,
  isLoading: false,
  isLoadingMore: false,
  isOfflineFallback: false,
  error: null,
  renewingIds: {},
  closingIds: {},

  setFilters: async (partial) => {
    const prev = get().filters;
    const next: FeedFiltersState = {
      ...prev,
      ...partial,
      // Clear subcity when switching cities so stale subcity filters don't hide results
      subcity:
        partial.city && partial.city !== prev.city ? '' : (partial.subcity ?? prev.subcity),
    };
    set({ filters: next });
    await get().fetchFeed(1);
  },

  resetFilters: async () => {
    const currentType = get().filters.type;
    set({
      filters: {
        ...DEFAULT_FILTERS,
        type: currentType,
      },
    });
    await get().fetchFeed(1);
  },

  fetchFeed: async (targetPage = 1) => {
    const { filters, listings: existing } = get();
    const isLoadMore = targetPage > 1;

    set({
      isLoading: !isLoadMore,
      isLoadingMore: isLoadMore,
      error: null,
    });

    try {
      const params: Record<string, string | number> = {
        type: filters.type,
        page: targetPage,
        limit: 20,
      };
      if (filters.city !== 'ALL') params.city = filters.city;
      if (filters.category !== 'ALL') params.category = filters.category;
      if (filters.dealType !== 'ALL') params.dealType = filters.dealType;
      if (filters.subcity.trim()) params.subcity = filters.subcity.trim();
      if (filters.priceMin.trim()) params.priceMin = filters.priceMin.trim();
      if (filters.priceMax.trim()) params.priceMax = filters.priceMax.trim();

      const res = await api.get(API_ROUTES.LISTINGS, { params });
      const fetched: Listing[] = Array.isArray(res.data?.listings) ? res.data.listings : [];
      const merged = isLoadMore ? [...existing, ...fetched] : fetched;

      if (!isLoadMore) {
        writeCachedFeed(filters.type, fetched);
      }

      const currentSelected = get().selectedListing;
      const nextSelected = currentSelected
        ? merged.find((item) => item.id === currentSelected.id) ?? merged[0] ?? null
        : merged[0] ?? null;

      set({
        listings: merged,
        selectedListing: nextSelected,
        page: res.data?.page ?? targetPage,
        total: res.data?.total ?? merged.length,
        totalPages: res.data?.totalPages ?? 1,
        isLoading: false,
        isLoadingMore: false,
        isOfflineFallback: false,
      });
    } catch (error: any) {
      const cached = !isLoadMore ? readCachedFeed(filters.type) : [];
      if (cached.length > 0) {
        set({
          listings: cached,
          selectedListing: cached[0] ?? null,
          isLoading: false,
          isLoadingMore: false,
          isOfflineFallback: true,
          error: null,
        });
        return;
      }

      const message = error.response?.data?.error || 'Could not load leads. Check connection and try again.';
      set({
        isLoading: false,
        isLoadingMore: false,
        isOfflineFallback: false,
        error: message,
      });
    }
  },

  fetchListingDetail: async (id: string) => {
    try {
      const res = await api.get(`${API_ROUTES.LISTINGS}/${encodeURIComponent(id)}`);
      const detail: Listing | undefined = res.data?.listing;
      if (!detail) return null;

      set((state) => ({
        selectedListing: detail,
        listings: state.listings.some((l) => l.id === detail.id)
          ? state.listings.map((l) => (l.id === detail.id ? detail : l))
          : [detail, ...state.listings],
      }));
      return detail;
    } catch {
      return null;
    }
  },

  selectListing: (listing) => {
    set({ selectedListing: listing });
  },

  renewListing: async (id: string) => {
    set((state) => ({
      renewingIds: { ...state.renewingIds, [id]: true },
    }));
    try {
      const res = await api.post(`${API_ROUTES.LISTINGS}/${encodeURIComponent(id)}/renew`);
      const renewed: Listing = res.data.listing;
      set((state) => ({
        listings: state.listings.map((item) =>
          item.id === id ? { ...item, status: renewed.status, expiresAt: renewed.expiresAt } : item
        ),
        selectedListing:
          state.selectedListing?.id === id
            ? {
                ...state.selectedListing,
                status: renewed.status,
                expiresAt: renewed.expiresAt,
              }
            : state.selectedListing,
        renewingIds: { ...state.renewingIds, [id]: false },
      }));
      return renewed;
    } catch (error: any) {
      set((state) => ({
        renewingIds: { ...state.renewingIds, [id]: false },
      }));
      throw new Error(error.response?.data?.error || 'Could not renew listing.');
    }
  },

  closeListing: async (id: string) => {
    set((state) => ({
      closingIds: { ...state.closingIds, [id]: true },
    }));
    try {
      const res = await api.post(`${API_ROUTES.LISTINGS}/${encodeURIComponent(id)}/close`);
      const closed: Listing = res.data.listing;
      set((state) => {
        const remaining = state.listings.filter((item) => item.id !== id);
        return {
          listings: remaining,
          selectedListing:
            state.selectedListing?.id === id ? (remaining[0] ?? null) : state.selectedListing,
          closingIds: { ...state.closingIds, [id]: false },
        };
      });
      return closed;
    } catch (error: any) {
      set((state) => ({
        closingIds: { ...state.closingIds, [id]: false },
      }));
      throw new Error(error.response?.data?.error || 'Could not close listing.');
    }
  },

  applyUnlockedContact: (listingId, contact) => {
    const mergeUnlock = (item: Listing): Listing => {
      if (item.id !== listingId) return item;
      return {
        ...item,
        isUnlocked: true,
        unlocksCount: (item.unlocksCount ?? 0) + (item.isUnlocked ? 0 : 1),
        broker: {
          id: contact.id,
          name: contact.name,
          phoneNumber: contact.phoneNumber,
          telegramUsername: contact.telegramUsername,
          operatingCity: contact.operatingCity,
          trustScore: contact.trustScore,
          isVerified: contact.isVerified,
          isContactMasked: false,
        },
      };
    };

    set((state) => ({
      listings: state.listings.map(mergeUnlock),
      selectedListing: state.selectedListing ? mergeUnlock(state.selectedListing) : null,
    }));
  },
}));
