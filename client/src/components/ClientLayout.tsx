'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/contexts/AuthContext';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { LanguageGateModal } from '@/components/layout/LanguageGateModal';
import { AppShell } from '@/components/layout/AppShell';
import { useUserStore } from '@/store/useUserStore';
import { useWalletStore } from '@/store/useWalletStore';
import { useNotificationStore } from '@/store/useNotificationStore';

const AUTH_ROUTES = ['/login', '/signup'];

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { getMe, currentUser } = useUserStore();
  const { fetchPublicConfig, fetchWallet, resetWallet } = useWalletStore();
  const { fetchNotifications, connectSocket, disconnectSocket } = useNotificationStore();

  useEffect(() => {
    getMe();
    fetchPublicConfig();
  }, [getMe, fetchPublicConfig]);

  useEffect(() => {
    if (currentUser) {
      fetchWallet();
      fetchNotifications();
      connectSocket();
    } else {
      resetWallet();
      disconnectSocket();
    }
  }, [currentUser, fetchWallet, fetchNotifications, connectSocket, disconnectSocket, resetWallet]);

  const isAuthRoute = AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="min-h-screen bg-background text-foreground">
          {isAuthRoute ? children : <AppShell>{children}</AppShell>}
        </div>
        <LanguageGateModal />
        <Toaster position="bottom-right" />
      </AuthProvider>
    </LanguageProvider>
  );
}
