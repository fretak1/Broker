'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';

interface LogoProps {
  className?: string;
  compact?: boolean;
  href?: string;
}

export function Logo({ className, compact = false, href = '/' }: LogoProps) {
  const content = (
    <span className={cn('inline-flex items-center gap-2.5 text-buna', className)}>
      <span
        aria-hidden="true"
        className="inline-flex h-9 min-w-[36px] items-center justify-center rounded-[8px] border-2 border-buna bg-buna px-1.5 text-[15px] font-bold leading-none text-white"
      >
        አ·እ
      </span>
      {!compact ? (
        <span className="text-[19px] font-bold tracking-tight text-buna">
          DelalaNetwork
        </span>
      ) : null}
    </span>
  );

  if (!href) {
    return content;
  }

  return (
    <Link
      href={href}
      className="inline-flex min-h-[44px] items-center rounded-[8px] focus-visible:outline-2 focus-visible:outline-taxi-blue-ink focus-visible:outline-offset-2"
    >
      {content}
    </Link>
  );
}
