import { create } from 'zustand';
import { api, API_ROUTES } from '@/lib/api';
import type { PricingConfig, UnlockResult, WalletSummary } from '@/types';

interface WalletState {
  wallet: WalletSummary | null;
  pricing: PricingConfig;
  isLoading: boolean;
  isUnlocking: boolean;
  error: string | null;
  fetchPublicConfig: () => Promise<PricingConfig>;
  fetchWallet: () => Promise<WalletSummary | null>;
  unlockListing: (listingId: string) => Promise<UnlockResult>;
  initiateDeposit: (
    amountETB: number,
    returnUrl?: string
  ) => Promise<{ checkoutUrl: string; txRef: string }>;
  verifyDeposit: (txRef: string) => Promise<{
    success: boolean;
    alreadyProcessed?: boolean;
    creditedETB?: number;
    newBalanceETB?: number;
    message?: string;
  }>;
  subscribeVipPass: () => Promise<void>;
  resetWallet: () => void;
}

const DEFAULT_PRICING: PricingConfig = {
  isMonetizationActive: false,
  unlockCostETB: 50,
  monthlySubCostETB: 400,
  freeTrialUnlocks: 5,
  listingDurationDays: 14,
};

export const useWalletStore = create<WalletState>((set, get) => ({
  wallet: null,
  pricing: DEFAULT_PRICING,
  isLoading: false,
  isUnlocking: false,
  error: null,

  fetchPublicConfig: async () => {
    try {
      const res = await api.get(`${API_ROUTES.LISTINGS}/config`);
      const pricing: PricingConfig = res.data?.pricing ?? DEFAULT_PRICING;
      set({ pricing });
      return pricing;
    } catch {
      return get().pricing;
    }
  },

  fetchWallet: async () => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.get(API_ROUTES.WALLET);
      const wallet: WalletSummary = res.data.wallet;
      set({
        wallet,
        pricing: wallet.pricing ?? get().pricing,
        isLoading: false,
      });
      return wallet;
    } catch (error: any) {
      const message = error.response?.data?.error || 'Could not load wallet.';
      set({ error: message, isLoading: false });
      return null;
    }
  },

  unlockListing: async (listingId: string) => {
    set({ isUnlocking: true, error: null });
    try {
      const res = await api.post(`${API_ROUTES.LISTINGS}/${listingId}/unlock`);
      const result: UnlockResult = res.data;
      // Refresh wallet balances in background after successful unlock
      get().fetchWallet().catch(() => {});
      set({ isUnlocking: false });
      return result;
    } catch (error: any) {
      const message = error.response?.data?.error || 'Could not unlock contact.';
      const status = error.response?.status;
      set({ error: message, isUnlocking: false });
      const err = new Error(message) as Error & { statusCode?: number };
      err.statusCode = status;
      throw err;
    }
  },

  initiateDeposit: async (amountETB: number, returnUrl?: string) => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.post(`${API_ROUTES.WALLET}/deposit`, {
        amountETB,
        returnUrl,
      });
      set({ isLoading: false });
      return {
        checkoutUrl: res.data.checkoutUrl,
        txRef: res.data.txRef,
      };
    } catch (error: any) {
      const message = error.response?.data?.error || 'Could not start Chapa top-up.';
      set({ error: message, isLoading: false });
      throw new Error(message);
    }
  },

  verifyDeposit: async (txRef: string) => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.get(`${API_ROUTES.PAYMENTS}/verify/${encodeURIComponent(txRef)}`);
      await get().fetchWallet().catch(() => {});
      set({ isLoading: false });
      return {
        success: true,
        alreadyProcessed: res.data.alreadyProcessed,
        creditedETB: res.data.creditedETB,
        newBalanceETB: res.data.newBalanceETB,
        message: res.data.message,
      };
    } catch (error: any) {
      const message = error.response?.data?.error || 'Could not verify payment.';
      set({ error: message, isLoading: false });
      return {
        success: false,
        message,
      };
    }
  },

  subscribeVipPass: async () => {
    set({ isLoading: true, error: null });
    try {
      await api.post(`${API_ROUTES.WALLET}/subscribe-vip`);
      await get().fetchWallet();
      set({ isLoading: false });
    } catch (error: any) {
      const message = error.response?.data?.error || 'Could not activate VIP pass.';
      set({ error: message, isLoading: false });
      throw new Error(message);
    }
  },

  resetWallet: () => {
    set({ wallet: null, error: null });
  },
}));
