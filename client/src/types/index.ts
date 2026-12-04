/**
 * Central B2B type definitions for the DelalaNetwork web client.
 * Matches server/prisma/schema.prisma and server/src/controllers/* responses.
 */

export type Role = 'BROKER' | 'ADMIN';
export type City = 'ADDIS_ABABA' | 'BAHIR_DAR';
export type Sector = 'RESIDENTIAL' | 'COMMERCIAL' | 'LAND' | 'VEHICLE';
export type ListingType = 'SUPPLY' | 'DEMAND';
export type DealType = 'FOR_SALE' | 'FOR_RENT';
export type CommissionSplit = 'FIFTY_FIFTY' | 'NEGOTIABLE';
export type ListingStatus = 'ACTIVE' | 'MATCHED' | 'CLOSED' | 'EXPIRED';
export type MatchStatus = 'ACTIVE' | 'VIEWED' | 'CLOSED';
export type FeedbackRating = 'VERIFIED_LEAD' | 'FAKE_OR_STALE' | 'NO_ANSWER';
export type WalletTxType = 'DEPOSIT' | 'UNLOCK_SPEND' | 'REFUND' | 'ADMIN_ADJUSTMENT';
export type UnlockPaymentSource =
  | 'FREE_LAUNCH_MODE'
  | 'VIP_SUBSCRIPTION'
  | 'FREE_TRIAL_CREDIT'
  | 'WALLET_BALANCE'
  | 'ALREADY_UNLOCKED'
  | 'OWNER';

export interface WalletRecord {
  id: string;
  userId: string;
  balance: number;
  freeUnlocksRemaining: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface WalletTransactionItem {
  id: string;
  walletId: string;
  amount: number;
  type: WalletTxType;
  reference?: string | null;
  description: string;
  createdAt: string;
}

export interface ActiveSubscription {
  id: string;
  plan: 'VIP_MONTHLY';
  startDate: string;
  endDate: string;
  daysRemaining: number;
}

export interface PricingConfig {
  isMonetizationActive: boolean;
  unlockCostETB: number;
  monthlySubCostETB: number;
  freeTrialUnlocks?: number;
  listingDurationDays?: number;
}

export interface WalletSummary {
  walletId: string;
  balanceETB: number;
  freeUnlocksRemaining: number;
  activeSubscription: ActiveSubscription | null;
  pricing: PricingConfig;
  transactions: WalletTransactionItem[];
}

export interface BrokerUser {
  id: string;
  phoneNumber: string;
  name: string;
  email?: string | null;
  emailVerified?: boolean;
  role: Role;
  operatingCity: City;
  operatingZones: string[];
  sectors: Sector[];
  trustScore: number;
  isVerified: boolean;
  profileImage?: string | null;
  aboutMe?: string | null;
  telegramChatId?: string | null;
  telegramUsername?: string | null;
  wallet?: WalletRecord | null;
  _count?: {
    listings?: number;
    unlockedContacts?: number;
    unlockedByOthers?: number;
  };
  createdAt: string;
  updatedAt?: string;
}

export interface BrokerPublicBadge {
  id: string;
  name: string | null;
  operatingCity: City;
  trustScore: number;
  isVerified: boolean;
  telegramUsername?: string | null;
  phoneNumber: string;
  isContactMasked: boolean;
}

export interface Listing {
  id: string;
  type: ListingType;
  category: Sector;
  dealType: DealType;
  title: string;
  description?: string | null;
  city: City;
  subcity: string;
  zone?: string | null;
  priceMin: number;
  priceMax?: number | null;
  currency: string;
  commissionSplit: CommissionSplit;
  bedrooms?: number | null;
  bathrooms?: number | null;
  areaSqM?: number | null;
  vehicleMake?: string | null;
  vehicleModel?: string | null;
  vehicleYear?: number | null;
  transmission?: string | null;
  images: string[];
  status: ListingStatus;
  viewsCount: number;
  unlocksCount: number;
  expiresAt: string;
  createdAt: string;
  updatedAt?: string;
  brokerId: string;
  isOwner?: boolean;
  isUnlocked?: boolean;
  broker?: BrokerPublicBadge;
  daysRemaining?: number;
  isExpired?: boolean;
  matchesCount?: number;
}

export interface MatchScoreBreakdown {
  location: number;
  budget: number;
  commission: number;
}

export interface MatchItem {
  id: string;
  matchScore: number;
  scoreBreakdown: MatchScoreBreakdown;
  status: MatchStatus;
  createdAt: string;
  myListing: {
    id: string;
    type: ListingType;
    title: string;
    category: Sector;
    dealType: DealType;
    city: City;
    subcity: string;
    zone?: string | null;
    priceMin: number;
    priceMax?: number | null;
    commissionSplit: CommissionSplit;
    status: ListingStatus;
    createdAt: string;
    expiresAt: string;
  };
  counterpartListing: {
    id: string;
    type: ListingType;
    title: string;
    description?: string | null;
    category: Sector;
    dealType: DealType;
    city: City;
    subcity: string;
    zone?: string | null;
    priceMin: number;
    priceMax?: number | null;
    commissionSplit: CommissionSplit;
    images: string[];
    status: ListingStatus;
    createdAt: string;
    expiresAt: string;
    isUnlocked: boolean;
    broker: BrokerPublicBadge;
  };
}

export interface RevealedBrokerContact {
  id: string;
  name: string;
  phoneNumber: string;
  telegramUsername: string | null;
  operatingCity: City;
  trustScore: number;
  isVerified: boolean;
}

export interface UnlockResult {
  success?: boolean;
  message?: string;
  alreadyUnlocked: boolean;
  isOwner?: boolean;
  costETB: number;
  paymentSource: UnlockPaymentSource;
  unlock: {
    id: string;
    createdAt: string;
    costETB: number;
  } | null;
  contact: RevealedBrokerContact;
}

export interface UnlockHistoryItem {
  unlockId: string;
  unlockedAt: string;
  costETB: number;
  isRefunded: boolean;
  feedbackRating: FeedbackRating | null;
  feedbackComment?: string | null;
  feedbackSubmittedAt?: string | null;
  listing: {
    id: string;
    type: ListingType;
    category: Sector;
    dealType: DealType;
    title: string;
    city: City;
    subcity: string;
    zone?: string | null;
    priceMin: number;
    priceMax?: number | null;
    commissionSplit: CommissionSplit;
    status: ListingStatus;
  };
  contact: RevealedBrokerContact;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'MATCH_FOUND' | 'CONTACT_UNLOCKED' | 'EXPIRATION_WARNING' | 'SYSTEM' | string;
  read: boolean;
  link?: string | null;
  createdAt: string;
}

export interface SystemSettings {
  id: string;
  isMonetizationActive: boolean;
  unlockCostETB: number;
  monthlySubCostETB: number;
  freeTrialUnlocks: number;
  listingDurationDays: number;
  updatedAt?: string;
}

export interface AdminMetrics {
  generatedAt: string;
  brokers: {
    total: number;
    verified: number;
    averageTrustScore: number;
    byCity: Record<City, number>;
  };
  listings: {
    total: number;
    byStatus: Record<ListingStatus, number>;
    byType: Record<ListingType, number>;
    byCity: Record<City, number>;
    byCategory: Record<Sector, number>;
  };
  matchmaking: {
    totalMatches: number;
    averageMatchScore: number;
  };
  contactExchange: {
    totalUnlocks: number;
    refundedUnlocks: number;
    feedbackBreakdown: Record<string, number>;
  };
  revenue: {
    totalDepositsETB: number;
    depositTransactionsCount: number;
    activeVipSubscriptions: number;
  };
}
