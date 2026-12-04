import type { Language } from '@/lib/i18n';

/**
 * Formats an ETB price or budget range using compact million abbreviations
 * paired with tabular numerals:
 * - en: "3.2–3.8M ETB" or "45,000 ETB"
 * - am: "3.2–3.8 ሚሊዮን ብር" or "45,000 ብር"
 */
function formatMillionValue(value: number): string {
  const millions = value / 1_000_000;
  const rounded = Math.round(millions * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatStandardNumber(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

export function formatEtbRange(
  priceMin: number,
  priceMax: number | null | undefined,
  language: Language
): string {
  const hasRange = typeof priceMax === 'number' && priceMax > priceMin;
  const unitEtb = language === 'am' ? 'ብር' : 'ETB';

  if (priceMin >= 1_000_000 && (!hasRange || (priceMax ?? 0) >= 1_000_000)) {
    const minText = formatMillionValue(priceMin);
    if (hasRange && priceMax) {
      const maxText = formatMillionValue(priceMax);
      const rangeText = minText === maxText ? minText : `${minText}–${maxText}`;
      return language === 'am'
        ? `${rangeText} ሚሊዮን ${unitEtb}`
        : `${rangeText}M ${unitEtb}`;
    }
    return language === 'am'
      ? `${minText} ሚሊዮን ${unitEtb}`
      : `${minText}M ${unitEtb}`;
  }

  const minText = formatStandardNumber(priceMin);
  if (hasRange && priceMax) {
    const maxText = formatStandardNumber(priceMax);
    return `${minText}–${maxText} ${unitEtb}`;
  }
  return `${minText} ${unitEtb}`;
}

export function formatEtbAmount(amount: number, language: Language): string {
  const unitEtb = language === 'am' ? 'ብር' : 'ETB';
  return `${formatStandardNumber(amount)} ${unitEtb}`;
}

export interface LifecycleSummary {
  totalDays: number;
  daysRemaining: number;
  daysElapsed: number;
  hoursRemaining: number;
  isExpired: boolean;
  isExpiringSoon: boolean;
}

export function getListingLifecycle(
  createdAtInput: string | Date,
  expiresAtInput: string | Date,
  totalDays = 14
): LifecycleSummary {
  const nowMs = Date.now();
  const expiresMs = new Date(expiresAtInput).getTime();
  const createdMs = new Date(createdAtInput).getTime();
  const remainingMs = Math.max(0, expiresMs - nowMs);
  const hoursRemaining = Math.ceil(remainingMs / (60 * 60 * 1000));
  const daysRemaining = remainingMs === 0 ? 0 : Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
  const elapsedRaw = Math.floor(Math.max(0, nowMs - createdMs) / (24 * 60 * 60 * 1000));
  const daysElapsed = Math.min(totalDays, elapsedRaw);

  return {
    totalDays,
    daysRemaining,
    daysElapsed,
    hoursRemaining,
    isExpired: remainingMs <= 0,
    isExpiringSoon: remainingMs > 0 && remainingMs <= 48 * 60 * 60 * 1000,
  };
}

/**
 * Relative expiry text so Ethiopian vs Gregorian calendar conversions are never needed.
 */
export function formatRelativeDaysLeft(
  expiresAtInput: string | Date,
  language: Language
): string {
  const nowMs = Date.now();
  const remainingMs = new Date(expiresAtInput).getTime() - nowMs;

  if (remainingMs <= 0) {
    return language === 'am' ? 'ጊዜው አልፏል' : 'Expired';
  }

  const hours = Math.max(1, Math.ceil(remainingMs / (60 * 60 * 1000)));
  if (hours < 24) {
    return language === 'am' ? `${hours} ሰዓት ቀርቷል` : `${hours}h left`;
  }

  const days = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
  if (days === 1) {
    return language === 'am' ? '1 ቀን ቀርቷል' : '1 day left';
  }
  return language === 'am' ? `${days} ቀናት ቀርተዋል` : `${days} days left`;
}

/**
 * Computes remaining time inside the 2-hour post-unlock auto-refund window.
 */
export function getRefundWindowCountdown(unlockedAtInput: string | Date): {
  isActive: boolean;
  formatted: string;
  remainingMs: number;
} {
  const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
  const deadlineMs = new Date(unlockedAtInput).getTime() + TWO_HOURS_MS;
  const remainingMs = Math.max(0, deadlineMs - Date.now());

  if (remainingMs <= 0) {
    return { isActive: false, formatted: '00:00:00', remainingMs: 0 };
  }

  const totalSec = Math.floor(remainingMs / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  return {
    isActive: true,
    formatted: `${pad(h)}:${pad(m)}:${pad(s)}`,
    remainingMs,
  };
}

/**
 * Injects lightweight Cloudinary transformations for low-bandwidth thumbnail delivery.
 */
export function getCloudinaryThumbnailUrl(url: string, width = 480): string {
  if (!url || !url.includes('res.cloudinary.com') || !url.includes('/image/upload/')) {
    return url;
  }
  const marker = '/image/upload/';
  const [prefix, rest] = url.split(marker);
  if (!rest || rest.startsWith('w_') || rest.startsWith('c_') || rest.startsWith('f_')) {
    return url;
  }
  return `${prefix}${marker}w_${width},c_fill,f_auto,q_auto/${rest}`;
}
