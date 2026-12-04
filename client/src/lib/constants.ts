import { Building2, CarFront, Home, Landmark } from 'lucide-react';
import type { CommissionSplit, DealType, ListingType, Sector } from '@/types';

export const LISTING_LIFECYCLE_DAYS = 14;
export const EXPIRY_WARNING_HOURS = 48;
export const MIN_SAVED_MATCH_SCORE = 70;
export const STRONG_MATCH_THRESHOLD = 75;
export const REFUND_WINDOW_HOURS = 2;
export const FEED_CARD_MAX_WIDTH = 480;

export const LISTING_TYPES: ListingType[] = ['SUPPLY', 'DEMAND'];
export const SECTORS: Sector[] = ['RESIDENTIAL', 'COMMERCIAL', 'LAND', 'VEHICLE'];
export const DEAL_TYPES: DealType[] = ['FOR_SALE', 'FOR_RENT'];
export const COMMISSION_SPLITS: CommissionSplit[] = ['FIFTY_FIFTY', 'NEGOTIABLE'];

export const SECTOR_ICONS: Record<Sector, typeof Home> = {
  RESIDENTIAL: Home,
  COMMERCIAL: Building2,
  LAND: Landmark,
  VEHICLE: CarFront,
};
