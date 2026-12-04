'use client';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/contexts/LanguageContext';
import { MIN_SAVED_MATCH_SCORE, STRONG_MATCH_THRESHOLD } from '@/lib/constants';
import type { MatchScoreBreakdown } from '@/types';

interface MatchBarProps {
  matchScore: number;
  scoreBreakdown?: MatchScoreBreakdown;
  className?: string;
}

export function MatchBar({ matchScore, scoreBreakdown, className }: MatchBarProps) {
  const { t } = useTranslation();

  // Matches under 70% are never persisted or shown
  if (matchScore < MIN_SAVED_MATCH_SCORE) {
    return null;
  }

  const isStrong = matchScore >= STRONG_MATCH_THRESHOLD;
  const locationPts = scoreBreakdown?.location ?? Math.round(matchScore * 0.4);
  const budgetPts = scoreBreakdown?.budget ?? Math.round(matchScore * 0.4);
  const commissionPts = scoreBreakdown?.commission ?? Math.max(0, matchScore - locationPts - budgetPts);

  const locationPct = Math.min(100, Math.max(0, Math.round((locationPts / 40) * 100)));
  const budgetPct = Math.min(100, Math.max(0, Math.round((budgetPts / 40) * 100)));
  const commissionPct = Math.min(100, Math.max(0, Math.round((commissionPts / 20) * 100)));

  const fillColor = isStrong ? 'bg-eucalyptus' : 'bg-taxi-blue';

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center justify-between gap-3">
        {/* Three segments sized 40 / 40 / 20 for location, price, commission */}
        <div
          className="flex flex-1 items-center gap-1.5"
          aria-label={`${matchScore}%`}
        >
          <div className="h-3 flex-[40] overflow-hidden rounded-[4px] bg-edge-subtle">
            <div
              className={cn('h-full', fillColor)}
              style={{ width: `${locationPct}%` }}
            />
          </div>
          <div className="h-3 flex-[40] overflow-hidden rounded-[4px] bg-edge-subtle">
            <div
              className={cn('h-full', fillColor)}
              style={{ width: `${budgetPct}%` }}
            />
          </div>
          <div className="h-3 flex-[20] overflow-hidden rounded-[4px] bg-edge-subtle">
            <div
              className={cn('h-full', fillColor)}
              style={{ width: `${commissionPct}%` }}
            />
          </div>
        </div>

        <span className="text-[19px] font-bold text-buna tabular-nums">
          {matchScore}%
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-[13px] text-buna-muted tabular-nums">
          <span>
            {t('match.location')} {locationPts}/40
          </span>
          <span>
            {t('match.price')} {budgetPts}/40
          </span>
          <span>
            {t('match.commission')} {commissionPts}/20
          </span>
        </div>

        {isStrong ? (
          <Badge variant="trusted">{t('match.strong')}</Badge>
        ) : null}
      </div>
    </div>
  );
}
