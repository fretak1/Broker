'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Home,
  PlusSquare,
  GitCompareArrows,
  Users,
  UserCircle2,
  ShieldCheck,
  LogOut,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Logo } from '@/components/common/Logo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/contexts/LanguageContext';
import { useUserStore } from '@/store/useUserStore';

export interface NavBadgeCounts {
  matches?: number;
  network?: number;
}

interface AppShellProps {
  children: ReactNode;
  headerAccessSlot?: ReactNode;
  badges?: NavBadgeCounts;
}

interface NavDestination {
  key: 'feed' | 'post' | 'matches' | 'network' | 'me' | 'admin';
  href: string;
  labelKey: string;
  icon: typeof Home;
  badge?: number;
}

export function AppShell({ children, headerAccessSlot, badges }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useTranslation();
  const { currentUser, logout } = useUserStore();

  const destinations: NavDestination[] = [
    { key: 'feed', href: '/', labelKey: 'nav.feed', icon: Home },
    { key: 'post', href: '/post', labelKey: 'nav.post', icon: PlusSquare },
    {
      key: 'matches',
      href: '/matches',
      labelKey: 'nav.matches',
      icon: GitCompareArrows,
      badge: badges?.matches,
    },
    {
      key: 'network',
      href: '/network',
      labelKey: 'nav.network',
      icon: Users,
      badge: badges?.network,
    },
    { key: 'me', href: '/me', labelKey: 'nav.me', icon: UserCircle2 },
  ];

  const isAdmin = currentUser?.role === 'ADMIN';
  const railItems: NavDestination[] = isAdmin
    ? [...destinations, { key: 'admin', href: '/admin', labelKey: 'nav.admin', icon: ShieldCheck }]
    : destinations;

  const isActivePath = (href: string) => {
    if (href === '/') {
      return pathname === '/' || pathname.startsWith('/feed');
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleSignOut = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <div className="flex min-h-screen bg-chalk text-buna">
      {/* Desktop left rail */}
      <aside
        aria-label="Primary navigation"
        className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-[236px] md:shrink-0 md:flex-col md:justify-between md:border-r md:border-edge-subtle md:bg-surface md:p-4"
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <Logo />
          </div>

          <nav className="space-y-1">
            {railItems.map((item) => {
              const active = isActivePath(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-[44px] items-center justify-between rounded-[8px] border px-3 text-[16px] transition-colors',
                    active
                      ? 'border-taxi-blue bg-chalk font-semibold text-buna'
                      : 'border-transparent font-medium text-buna-muted hover:bg-chalk hover:text-buna'
                  )}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-5 w-5 shrink-0" />
                    <span>{t(item.labelKey)}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="inline-flex min-w-[24px] items-center justify-center rounded-full bg-taxi-blue px-2 py-0.5 text-[13px] font-bold text-white tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-edge-subtle pt-4">
          {headerAccessSlot ? <div>{headerAccessSlot}</div> : null}

          <LanguageSwitcher compact className="w-fit" />

          {currentUser ? (
            <div className="space-y-2 rounded-[8px] border border-edge-subtle bg-chalk p-3">
              <p className="truncate text-[16px] font-semibold text-buna">
                {currentUser.name}
              </p>
              <p className="text-[13px] font-medium text-eucalyptus-ink tabular-nums">
                {t('trust.score', { score: currentUser.trustScore })}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSignOut}
                className="w-full justify-start"
              >
                <LogOut className="h-4 w-4" />
                <span>{t('common.signOut')}</span>
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <Button asChild className="w-full">
                <Link href="/login">{t('common.signIn')}</Link>
              </Button>
              <Button asChild variant="outline" className="w-full">
                <Link href="/signup">{t('common.createAccount')}</Link>
              </Button>
            </div>
          )}
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact mobile top bar */}
        <header className="sticky top-0 z-30 flex min-h-[56px] items-center justify-between gap-2 border-b border-edge-subtle bg-surface px-4 py-2 md:hidden">
          <Logo />
          <div className="flex items-center gap-2">
            {headerAccessSlot}
            {isAdmin ? (
              <Link
                href="/admin"
                className="inline-flex min-h-[44px] items-center rounded-[8px] border border-buna px-3 text-[13px] font-semibold text-buna"
              >
                {t('nav.admin')}
              </Link>
            ) : null}
            <LanguageSwitcher compact />
          </div>
        </header>

        <div className="flex-1 px-4 py-4 pb-24 sm:px-6 md:px-8 md:py-6 md:pb-8">
          {children}
        </div>
      </div>

      {/* Mobile bottom tabs */}
      <nav
        aria-label="Mobile tabs"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t-2 border-buna bg-surface md:hidden"
      >
        {destinations.map((item) => {
          const active = isActivePath(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[12px]',
                active
                  ? 'border-t-4 border-taxi-blue font-bold text-taxi-blue-ink'
                  : 'border-t-4 border-transparent font-medium text-buna-muted'
              )}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate">{t(item.labelKey)}</span>
              {item.badge && item.badge > 0 ? (
                <span className="absolute top-1.5 right-3 inline-flex min-w-[18px] items-center justify-center rounded-full bg-taxi-blue px-1 text-[11px] font-bold text-white tabular-nums">
                  {item.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
