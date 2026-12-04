import { create } from 'zustand';
import { api, API_ROUTES, AUTH_TOKEN_KEY } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import type { BrokerUser, City, Sector } from '@/types';

export interface RegisterBrokerPayload {
  name: string;
  phoneNumber: string;
  password: string;
  operatingCity: City;
  operatingZones?: string[];
  sectors?: Sector[];
  email?: string;
  aboutMe?: string;
}

export interface UpdateBrokerProfilePayload {
  name?: string;
  phoneNumber?: string;
  email?: string | null;
  operatingCity?: City;
  operatingZones?: string[];
  sectors?: Sector[];
  aboutMe?: string | null;
  currentPassword?: string;
  newPassword?: string;
}

interface UserState {
  currentUser: BrokerUser | null;
  isLoading: boolean;
  error: string | null;
  getMe: () => Promise<void>;
  loginBroker: (phoneNumber: string, password: string) => Promise<BrokerUser>;
  registerBroker: (payload: RegisterBrokerPayload) => Promise<BrokerUser>;
  updateProfile: (payload: UpdateBrokerProfilePayload | FormData) => Promise<BrokerUser>;
  logout: () => Promise<void>;
}

function syncRoleCookie(role?: string | null) {
  if (typeof document === 'undefined') return;
  if (!role) {
    document.cookie = 'user-role=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    return;
  }
  document.cookie = `user-role=${role.toUpperCase()}; path=/; max-age=2592000; SameSite=Lax`;
}

export const useUserStore = create<UserState>((set) => ({
  currentUser: null,
  isLoading: true,
  error: null,

  getMe: async () => {
    set({ isLoading: true, error: null });
    try {
      const token =
        typeof window !== 'undefined' ? window.localStorage.getItem(AUTH_TOKEN_KEY) : null;

      if (token) {
        const res = await api.get(`${API_ROUTES.AUTH}/me`);
        const broker: BrokerUser | undefined = res.data?.broker;
        if (broker) {
          syncRoleCookie(broker.role);
          set({ currentUser: broker, isLoading: false });
          return;
        }
      }

      // Fallback for BetterAuth cookie sessions (if any exist)
      const { data: session } = await authClient.getSession();
      if (session?.user) {
        const res = await api.get(`${API_ROUTES.USER}/me`);
        const broker: BrokerUser = res.data;
        syncRoleCookie(broker.role);
        set({ currentUser: broker, isLoading: false });
        return;
      }

      syncRoleCookie(null);
      set({ currentUser: null, isLoading: false });
    } catch {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(AUTH_TOKEN_KEY);
      }
      syncRoleCookie(null);
      set({ currentUser: null, isLoading: false });
    }
  },

  loginBroker: async (phoneNumber, password) => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.post(`${API_ROUTES.AUTH}/login-broker`, {
        phoneNumber,
        password,
      });

      const { token, broker } = res.data as { token: string; broker: BrokerUser };
      if (typeof window !== 'undefined' && token) {
        window.localStorage.setItem(AUTH_TOKEN_KEY, token);
      }
      syncRoleCookie(broker.role);
      set({ currentUser: broker, isLoading: false, error: null });
      return broker;
    } catch (error: any) {
      const message = error.response?.data?.error || 'Could not sign in. Check your phone and password.';
      set({ error: message, isLoading: false });
      throw new Error(message);
    }
  },

  registerBroker: async (payload) => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.post(`${API_ROUTES.AUTH}/register-broker`, payload);
      const broker: BrokerUser = res.data.broker;
      set({ isLoading: false, error: null });
      return broker;
    } catch (error: any) {
      const message = error.response?.data?.error || 'Could not create broker account.';
      set({ error: message, isLoading: false });
      throw new Error(message);
    }
  },

  updateProfile: async (payload) => {
    set({ isLoading: true, error: null });
    try {
      const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
      const res = await api.patch(`${API_ROUTES.USER}/me`, payload, {
        headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : undefined,
      });
      const updatedBroker: BrokerUser = res.data;
      syncRoleCookie(updatedBroker.role);
      set({ currentUser: updatedBroker, isLoading: false });
      return updatedBroker;
    } catch (error: any) {
      const message = error.response?.data?.error || 'Could not update profile.';
      set({ error: message, isLoading: false });
      throw new Error(message);
    }
  },

  logout: async () => {
    try {
      await authClient.signOut().catch(() => {});
    } finally {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(AUTH_TOKEN_KEY);
      }
      syncRoleCookie(null);
      set({ currentUser: null, error: null, isLoading: false });
    }
  },
}));
