'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { useUserStore } from '@/store/useUserStore';
import type { BrokerUser } from '@/types';

interface AuthContextType {
  user: BrokerUser | null;
  login: (phoneNumber: string, password: string) => Promise<BrokerUser>;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { currentUser, loginBroker, logout } = useUserStore();

  return (
    <AuthContext.Provider
      value={{
        user: currentUser,
        login: loginBroker,
        logout,
        isAuthenticated: Boolean(currentUser),
        isAdmin: currentUser?.role === 'ADMIN',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
