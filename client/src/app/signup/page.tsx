'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Logo } from '@/components/common/Logo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslation } from '@/contexts/LanguageContext';
import { B2B_CITIES, getSubcitiesForCity } from '@/lib/b2bLocations';
import { useUserStore } from '@/store/useUserStore';
import type { City, Sector } from '@/types';

const SECTOR_OPTIONS: Sector[] = ['RESIDENTIAL', 'COMMERCIAL', 'LAND', 'VEHICLE'];

function isValidEthiopianPhone(input: string): boolean {
  const cleaned = input.trim().replace(/[\s\-().]/g, '');
  const stripped = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  return /^(251[79]\d{8}|0[79]\d{8}|[79]\d{8})$/.test(stripped);
}

export default function SignUpPage() {
  const router = useRouter();
  const { language, t } = useTranslation();
  const { registerBroker, isLoading } = useUserStore();

  const [name, setName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [operatingCity, setOperatingCity] = useState<City>('ADDIS_ABABA');
  const [operatingZones, setOperatingZones] = useState<string[]>([]);
  const [sectors, setSectors] = useState<Sector[]>(['RESIDENTIAL']);
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const subcities = useMemo(() => getSubcitiesForCity(operatingCity), [operatingCity]);

  const handleCityChange = (nextCity: City) => {
    setOperatingCity(nextCity);
    setOperatingZones([]);
  };

  const toggleZone = (zone: string) => {
    setOperatingZones((prev) =>
      prev.includes(zone) ? prev.filter((item) => item !== zone) : [...prev, zone]
    );
  };

  const toggleSector = (sector: Sector) => {
    setSectors((prev) =>
      prev.includes(sector) ? prev.filter((item) => item !== sector) : [...prev, sector]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (name.trim().length < 2) {
      setFormError(t('auth.fullName'));
      return;
    }

    if (!isValidEthiopianPhone(phoneNumber)) {
      setFormError(t('auth.invalidPhone'));
      return;
    }

    if (sectors.length === 0) {
      setFormError(t('auth.selectSector'));
      return;
    }

    if (password.length < 6) {
      setFormError(t('auth.shortPassword'));
      return;
    }

    try {
      await registerBroker({
        name: name.trim(),
        phoneNumber,
        password,
        operatingCity,
        operatingZones,
        sectors,
      });
      toast.success(t('auth.signupSuccess'));
      router.push('/login');
    } catch (error: any) {
      setFormError(error?.message || t('auth.invalidPhone'));
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-[520px] flex-col justify-center px-4 py-8">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Logo />
        <LanguageSwitcher compact />
      </div>

      <section className="rounded-[8px] border-2 border-buna bg-surface p-6">
        <h1 className="text-[23px] font-bold text-buna">{t('auth.signupTitle')}</h1>
        <p className="mt-1 text-[14px] text-buna-muted">{t('auth.signupSubtitle')}</p>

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
            <Label htmlFor="signup-name" className="text-[14px] font-semibold text-buna">
              {t('auth.fullName')}
            </Label>
            <Input
              id="signup-name"
              type="text"
              required
              minLength={2}
              placeholder={t('auth.fullNamePlaceholder')}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="signup-phone" className="text-[14px] font-semibold text-buna">
              {t('auth.phoneLabel')}
            </Label>
            <Input
              id="signup-phone"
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
            <span className="block text-[14px] font-semibold text-buna">
              {t('auth.operatingCity')}
            </span>
            <div className="grid grid-cols-2 gap-2">
              {B2B_CITIES.map((city) => {
                const active = operatingCity === city.value;
                return (
                  <button
                    key={city.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleCityChange(city.value)}
                    className={`min-h-[44px] rounded-full border-2 px-4 text-[14px] font-semibold ${
                      active
                        ? 'border-buna bg-buna text-white'
                        : 'border-buna bg-surface text-buna hover:bg-chalk'
                    }`}
                  >
                    {language === 'am' ? city.labelAm : city.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[14px] font-semibold text-buna">
              {t('auth.operatingZones')}
            </span>
            <div className="flex flex-wrap gap-2">
              {subcities.map((zone) => {
                const active = operatingZones.includes(zone);
                return (
                  <button
                    key={zone}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleZone(zone)}
                    className={`min-h-[44px] rounded-full border px-3.5 text-[13px] font-semibold ${
                      active
                        ? 'border-taxi-blue bg-taxi-blue text-white'
                        : 'border-edge-subtle bg-surface text-buna hover:border-buna'
                    }`}
                  >
                    {zone}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[14px] font-semibold text-buna">{t('auth.sectors')}</span>
            <div className="flex flex-wrap gap-2">
              {SECTOR_OPTIONS.map((sector) => {
                const active = sectors.includes(sector);
                return (
                  <button
                    key={sector}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSector(sector)}
                    className={`min-h-[44px] rounded-full border px-4 text-[13px] font-semibold ${
                      active
                        ? 'border-taxi-blue bg-taxi-blue text-white'
                        : 'border-buna bg-surface text-buna hover:bg-chalk'
                    }`}
                  >
                    {t(`sectors.${sector}`)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="signup-password" className="text-[14px] font-semibold text-buna">
              {t('auth.password')}
            </Label>
            <Input
              id="signup-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="text-[13px] text-buna-muted">{t('auth.passwordHint')}</p>
          </div>

          <Button type="submit" disabled={isLoading} className="w-full">
            {isLoading ? t('auth.creatingAccount') : t('common.createAccount')}
          </Button>
        </form>

        <p className="mt-5 text-[14px] text-buna-muted">
          {t('auth.haveAccount')}{' '}
          <Link href="/login" className="font-semibold text-taxi-blue-ink underline">
            {t('common.signIn')}
          </Link>
        </p>
      </section>
    </main>
  );
}
