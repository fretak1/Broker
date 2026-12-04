'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Logo } from '@/components/common/Logo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslation } from '@/contexts/LanguageContext';
import { useUserStore } from '@/store/useUserStore';

function isValidEthiopianPhone(input: string): boolean {
  const cleaned = input.trim().replace(/[\s\-().]/g, '');
  const stripped = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  return /^(251[79]\d{8}|0[79]\d{8}|[79]\d{8})$/.test(stripped);
}

export default function LoginPage() {
  const router = useRouter();
  const { t } = useTranslation();
  const { loginBroker, isLoading } = useUserStore();

  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!isValidEthiopianPhone(phoneNumber)) {
      setFormError(t('auth.invalidPhone'));
      return;
    }

    if (password.length < 6) {
      setFormError(t('auth.shortPassword'));
      return;
    }

    try {
      const broker = await loginBroker(phoneNumber, password);
      toast.success(t('auth.loginSuccess'));
      router.replace(broker.role === 'ADMIN' ? '/admin' : '/');
    } catch (error: any) {
      const msg = error?.message || t('auth.invalidPhone');
      setFormError(msg);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-[460px] flex-col justify-center px-4 py-8">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Logo />
        <LanguageSwitcher compact />
      </div>

      <section className="rounded-[8px] border-2 border-buna bg-surface p-6">
        <h1 className="text-[23px] font-bold text-buna">{t('auth.loginTitle')}</h1>
        <p className="mt-1 text-[14px] text-buna-muted">{t('auth.loginSubtitle')}</p>

        {formError ? (
          <div
            role="alert"
            className="mt-4 rounded-[8px] border-2 border-chili bg-chalk px-3 py-2.5 text-[14px] font-medium text-chili-ink"
          >
            {formError}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="login-phone" className="text-[14px] font-semibold text-buna">
              {t('auth.phoneLabel')}
            </Label>
            <Input
              id="login-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              placeholder={t('auth.phonePlaceholder')}
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              className="tabular-nums"
            />
            <p className="text-[13px] text-buna-muted">{t('auth.phoneHint')}</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="login-password" className="text-[14px] font-semibold text-buna">
              {t('auth.password')}
            </Label>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <Button type="submit" disabled={isLoading} className="w-full">
            {isLoading ? t('auth.signingIn') : t('common.signIn')}
          </Button>
        </form>

        <p className="mt-5 text-[14px] text-buna-muted">
          {t('auth.noAccount')}{' '}
          <Link href="/signup" className="font-semibold text-taxi-blue-ink underline">
            {t('common.createAccount')}
          </Link>
        </p>
      </section>
    </main>
  );
}
