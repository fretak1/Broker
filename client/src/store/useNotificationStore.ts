import { create } from 'zustand';
import { io, type Socket } from 'socket.io-client';
import { api, API_BASE_URL, API_ROUTES, AUTH_TOKEN_KEY } from '@/lib/api';
import type { NotificationItem } from '@/types';

interface NotificationState {
  notifications: NotificationItem[];
  unreadCount: number;
  matchUnreadCount: number;
  networkUnreadCount: number;
  loading: boolean;
  error: string | null;
  socket: Socket | null;
  fetchNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  connectSocket: () => void;
  disconnectSocket: () => void;
}

function computeUnreadCounts(items: NotificationItem[]) {
  const unread = items.filter((n) => !n.read);
  return {
    unreadCount: unread.length,
    matchUnreadCount: unread.filter(
      (n) => n.type === 'MATCH_FOUND' || n.type === 'EXPIRATION_WARNING'
    ).length,
    networkUnreadCount: unread.filter((n) => n.type === 'CONTACT_UNLOCKED').length,
  };
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  matchUnreadCount: 0,
  networkUnreadCount: 0,
  loading: false,
  error: null,
  socket: null,

  fetchNotifications: async () => {
    set({ loading: true, error: null });
    try {
      const response = await api.get(API_ROUTES.NOTIFICATIONS);
      const notifications: NotificationItem[] = Array.isArray(response.data) ? response.data : [];
      set({
        notifications,
        ...computeUnreadCounts(notifications),
        loading: false,
      });
    } catch {
      set({ error: 'Failed to load notifications', loading: false });
    }
  },

  markAsRead: async (id: string) => {
    try {
      await api.put(`${API_ROUTES.NOTIFICATIONS}/${id}/read`);
      const updated = get().notifications.map((n) => (n.id === id ? { ...n, read: true } : n));
      set({ notifications: updated, ...computeUnreadCounts(updated) });
    } catch {
      // ignore transient error
    }
  },

  markAllAsRead: async () => {
    try {
      await api.put(`${API_ROUTES.NOTIFICATIONS}/mark-all-read`);
      const updated = get().notifications.map((n) => ({ ...n, read: true }));
      set({ notifications: updated, ...computeUnreadCounts(updated) });
    } catch {
      // ignore transient error
    }
  },

  connectSocket: () => {
    if (typeof window === 'undefined') return;
    if (get().socket) return;

    const token = window.localStorage.getItem(AUTH_TOKEN_KEY);
    if (!token) return;

    const newSocket = io(API_BASE_URL, {
      withCredentials: true,
      auth: { token },
    });

    newSocket.on('new_notification', (notification: NotificationItem) => {
      set((state) => {
        if (state.notifications.some((n) => n.id === notification.id)) return state;
        const updated = [notification, ...state.notifications];
        return {
          notifications: updated,
          ...computeUnreadCounts(updated),
        };
      });
    });

    set({ socket: newSocket });
  },

  disconnectSocket: () => {
    const existing = get().socket;
    if (existing) {
      existing.disconnect();
      set({ socket: null });
    }
  },
}));
