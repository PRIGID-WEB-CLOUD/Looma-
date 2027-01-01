export type MusicGenre =
  | 'Afrobeats'
  | 'Amapiano'
  | 'Pop'
  | 'Hip Hop'
  | 'R&B'
  | 'Lo-Fi'
  | 'Acoustic'
  | 'Electronic'
  | 'Gospel'
  | 'Chill';

export type MusicMood =
  | 'Upbeat'
  | 'Chill'
  | 'Romantic'
  | 'Energetic'
  | 'Party'
  | 'Reflective'
  | 'Focus'
  | 'Inspirational';

export type StoryMusicStickerStyle = 'vinyl' | 'tag' | 'waveform';

export type MusicAccountType = 'artist' | 'label';
export type MusicReleaseType = 'single' | 'ep' | 'album';
export type CountryAvailabilityMode = 'worldwide' | 'allow' | 'block';
export type MusicTrackStatus = 'pending' | 'approved' | 'rejected' | 'removed';

export type StudioCurrency =
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'GHS'
  | 'NGN'
  | 'KES'
  | 'ZAR'
  | 'CAD';

export const STUDIO_CURRENCIES: StudioCurrency[] = [
  'USD',
  'EUR',
  'GBP',
  'GHS',
  'NGN',
  'KES',
  'ZAR',
  'CAD',
];

export type MusicCollaborationRole =
  | 'primary_artist'
  | 'featured_artist'
  | 'producer'
  | 'songwriter'
  | 'beatmaker'
  | 'mixing_engineer'
  | 'mastering_engineer'
  | 'remixer'
  | 'vocalist'
  | 'label'
  | 'publisher'
  | 'other';

export const MUSIC_COLLABORATION_ROLES: MusicCollaborationRole[] = [
  'primary_artist',
  'featured_artist',
  'producer',
  'songwriter',
  'beatmaker',
  'mixing_engineer',
  'mastering_engineer',
  'remixer',
  'vocalist',
  'label',
  'publisher',
  'other',
];

export type MusicCollaborationStatus = 'invited' | 'accepted' | 'declined';
export type MusicSplitSheetStatus = 'draft' | 'pending_confirmations' | 'locked';

export interface MusicAccountSocialLinks {
  spotify?: string;
  appleMusic?: string;
  youtube?: string;
  instagram?: string;
  x?: string;
}

export interface MusicAccount {
  id: string;
  ownerUid: string;
  type: MusicAccountType;
  displayName: string;
  bio?: string;
  logoUrl?: string;
  bannerUrl?: string;
  website?: string;
  location?: string;
  primaryGenre?: MusicGenre;
  socialLinks?: MusicAccountSocialLinks;
  verified?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MusicArtist {
  id: string;
  accountId: string;
  ownerUid: string;
  name: string;
  bio?: string;
  avatarUrl?: string;
  primaryGenre?: MusicGenre;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MusicAlbum {
  id: string;
  accountId: string;
  artistId: string;
  ownerUid: string;
  artistName: string;
  title: string;
  releaseType: MusicReleaseType;
  releaseYear: number;
  coverUrl: string;
  genre?: MusicGenre;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MusicTrackCredits {
  composers?: string;
  producers?: string;
  performers?: string;
  isrc?: string;
  labelName?: string;
}

export interface CountryAvailability {
  mode: CountryAvailabilityMode;
  countryCodes: string[];
}

export interface MusicCollaboration {
  id: string;
  ownerUid: string;
  ownerName: string;
  accountId?: string;
  trackId?: string;
  trackTitle?: string;
  albumId?: string;
  albumTitle?: string;
  collaboratorName: string;
  collaboratorEmail: string;
  collaboratorUid?: string;
  role: MusicCollaborationRole;
  masterSplitPct: number;
  publishingSplitPct: number;
  status: MusicCollaborationStatus;
  notes?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MusicSplitEntry {
  id: string;
  name: string;
  email: string;
  role: MusicCollaborationRole;
  masterPct: number;
  publishingPct: number;
  status: 'confirmed' | 'invited' | 'declined';
  isOwner?: boolean;
}

export interface MusicSplitSheet {
  id: string;
  trackId: string;
  trackTitle: string;
  artist: string;
  ownerUid: string;
  accountId?: string;
  status: MusicSplitSheetStatus;
  currency: StudioCurrency;
  entries: MusicSplitEntry[];
  collaboratorEmails: string[];
  totalMasterPct: number;
  totalPublishingPct: number;
  notes?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StudioPreferences {
  defaultGenre: MusicGenre;
  defaultMood: MusicMood;
  defaultCountryMode: CountryAvailabilityMode;
  defaultCurrency: StudioCurrency;
  defaultLabelName: string;
  defaultOwnerRole: MusicCollaborationRole;
  notifyOnReviewDecision: boolean;
  notifyOnCollabInvite: boolean;
  notifyOnSplitUpdate: boolean;
  defaultPreviewVolume: number;
  autoLoopPreviews: boolean;
}

export type MusicManagerRole =
  | 'admin'
  | 'catalog_manager'
  | 'finance_manager'
  | 'analytics_viewer';

export const MUSIC_MANAGER_ROLES: MusicManagerRole[] = [
  'admin',
  'catalog_manager',
  'finance_manager',
  'analytics_viewer',
];

export type MusicManagerStatus = 'invited' | 'active' | 'revoked';

export interface MusicManager {
  id: string;
  accountId?: string;
  ownerUid: string;
  ownerName: string;
  managerName: string;
  managerEmail: string;
  managerUid?: string;
  role: MusicManagerRole;
  status: MusicManagerStatus;
  notes?: string;
  invitedAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export type MusicPayoutMethodType = 'bank' | 'mobile_money' | 'paypal' | 'wise';

export const MUSIC_PAYOUT_METHOD_TYPES: MusicPayoutMethodType[] = [
  'bank',
  'mobile_money',
  'paypal',
  'wise',
];

export type MusicPayoutVerificationStatus = 'pending' | 'verified';

export interface MusicPayoutMethod {
  id: string;
  ownerUid: string;
  accountId?: string;
  type: MusicPayoutMethodType;
  label: string;
  accountHolder: string;
  institutionName?: string;
  networkOrRail?: string;
  countryCode?: string;
  accountLast4?: string;
  accountIdentifierMasked?: string;
  routingOrSwiftLast4?: string;
  currency: StudioCurrency;
  isDefault: boolean;
  verificationStatus?: MusicPayoutVerificationStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export type MusicPayoutStatus =
  | 'requested'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'cancelled';

export interface MusicPayoutRecord {
  id: string;
  ownerUid: string;
  accountId?: string;
  methodId: string;
  methodLabel: string;
  methodType?: MusicPayoutMethodType;
  methodMasked?: string;
  amount: number;
  grossAmount?: number;
  feeAmount?: number;
  taxWithheldAmount?: number;
  netAmount?: number;
  exchangeRateToUsd?: number;
  currency: StudioCurrency;
  status: MusicPayoutStatus;
  periodLabel: string;
  reference: string;
  receiptNumber?: string;
  note?: string;
  failureReason?: string;
  processedBy?: string;
  paidAtMs?: number;
  autoGenerated?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export type MusicTaxEntityType = 'individual' | 'business' | 'label';
export type MusicTaxFormType = 'W-9' | 'W-8BEN' | 'W-8BEN-E' | 'Local' | 'Not submitted';
export type MusicTaxStatus = 'incomplete' | 'submitted' | 'verified';
export type MusicPayoutSchedule = 'manual' | 'biweekly' | 'monthly';

export interface MusicTaxProfile {
  id: string;
  ownerUid: string;
  accountId?: string;
  legalName: string;
  entityType: MusicTaxEntityType;
  countryCode: string;
  billingEmail: string;
  addressLine1?: string;
  city?: string;
  postalCode?: string;
  taxFormType: MusicTaxFormType;
  taxIdMasked?: string;
  taxStatus: MusicTaxStatus;
  vatRegistered?: boolean;
  preferredCurrency: StudioCurrency;
  payoutSchedule: MusicPayoutSchedule;
  autoPayoutEnabled: boolean;
  autoPayoutThresholdUsd: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export type StudioLedgerEntryType =
  | 'royalty_credit'
  | 'post_bonus_credit'
  | 'split_allocation'
  | 'payout_request'
  | 'payout_fee'
  | 'payout_settled'
  | 'payout_failed'
  | 'payout_cancelled';

export interface StudioLedgerEntry {
  id: string;
  type: StudioLedgerEntryType;
  direction: 'credit' | 'debit' | 'info';
  title: string;
  subtitle: string;
  reference: string;
  amountUsd: number;
  displayAmount: number;
  displayCurrency: StudioCurrency;
  status: 'settled' | 'pending' | 'failed' | 'cancelled' | 'allocated';
  timestampMs: number;
}

export type MusicMonetizationModel = 'fixed_capped' | 'revenue_pool';

export interface MusicMonetizationConfig {
  id: string;
  model: MusicMonetizationModel;
  creatorSharePct: number;
  streamRateUsd: number;
  postUseBonusUsd: number;
  monthlyRevenuePoolUsd: number;
  monthlyBudgetCapUsd: number;
  maxCreatorMonthlyUsd: number;
  minListenSeconds: number;
  maxPaidPlaysPerUserPerTrackPerDay: number;
  maxPaidPlaysPerUserPerDay: number;
  maxPaidUsesPerUserPerDay: number;
  maxPaidUsesPerTrackPerMonth: number;
  holdDays: number;
  minPayoutThresholdUsd: number;
  payoutsPaused: boolean;
  requireVerifiedAccount: boolean;
  blockSelfPlays: boolean;
  updatedBy?: string;
  updatedAtMs: number;
}

export interface MusicTrackMonthStat {
  id: string;
  trackId: string;
  ownerUid: string;
  monthKey: string;
  qualifiedPlays: number;
  qualifiedUses: number;
  updatedAtMs: number;
}

export type MusicPostMediaType = 'photo' | 'video' | 'text' | 'audio';

export interface MusicPostUsage {
  postId: string;
  trackId: string;
  trackTitle: string;
  trackArtist: string;
  trackCoverUrl: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  caption: string;
  mediaType: MusicPostMediaType;
  imageUrl?: string;
  videoUrl?: string;
  category: string;
  likesCount: number;
  commentsCount: number;
  clipStartSeconds: number;
  clipEndSeconds: number;
  clipDurationSeconds: number;
  createdAtMs: number;
}

/**
 * Legacy embedded music payload kept strictly for backward compatibility with older posts and stories.
 * New posts MUST store only PostMusicRef (`trackId`, `clipStartSeconds`, `clipEndSeconds`).
 */
export interface AttachedMusicTrack {
  trackId: string;
  title: string;
  artist: string;
  album?: string;
  coverUrl: string;
  audioUrl: string;
  clipStartSeconds: number;
  clipDurationSeconds: number;
  stickerStyle?: StoryMusicStickerStyle;
  genre?: string;
}

/**
 * Compact immutable reference stored on new Looma posts.
 * Full track metadata, audio URL, moderation status, and country availability
 * are resolved live via the Worker Catalog API.
 */
export interface PostMusicRef {
  trackId: string;
  clipStartSeconds: number;
  clipEndSeconds: number;
}

export type ResolvedMusicUnavailableReason =
  | 'removed'
  | 'restricted'
  | 'not_found'
  | 'pending';

export interface ResolvedMusicTrackAvailable {
  trackId: string;
  available: true;
  title: string;
  artist: string;
  album?: string;
  genre: string;
  mood?: string;
  coverUrl: string;
  audioUrl: string;
  durationSeconds: number;
  clipStartSeconds?: number;
  clipDurationSeconds?: number;
  artistId?: string;
  uploadedBy?: string;
  explicit?: boolean;
  rightsConfirmed?: boolean;
  allowPosts?: boolean;
  credits?: MusicTrackCredits;
  isTrending?: boolean;
  isLegacy?: boolean;
  playCount: number;
  useCount: number;
  qualifiedPlayCount?: number;
  qualifiedUseCount?: number;
  status: 'approved';
}

export interface ResolvedMusicTrackUnavailable {
  trackId: string;
  available: false;
  reason: ResolvedMusicUnavailableReason;
}

export type ResolvedMusicTrack =
  | ResolvedMusicTrackAvailable
  | ResolvedMusicTrackUnavailable;

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  artistId?: string;
  accountId?: string;
  albumId?: string;
  album?: string;
  genre: MusicGenre;
  mood?: MusicMood;
  credits?: MusicTrackCredits;
  durationSeconds: number;
  bpm?: number;
  coverUrl: string;
  audioUrl: string;
  clipStartSeconds?: number;
  clipDurationSeconds?: number;
  countryAvailability?: CountryAvailability;
  explicit?: boolean;
  allowPosts?: boolean;
  rightsConfirmed?: boolean;
  rightsConfirmedAtMs?: number;
  rightsConfirmedBy?: string;
  status?: MusicTrackStatus;
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAtMs?: number;
  isLegacy?: boolean;
  isTrending?: boolean;
  isFeatured?: boolean;
  playCount: number;
  useCount?: number;
  qualifiedPlayCount?: number;
  qualifiedUseCount?: number;
  lastQualifiedAtMs?: number;
  uploadedBy?: string;
  uploaderName?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MusicFilterOptions {
  query?: string;
  genre?: MusicGenre | 'All';
  mood?: MusicMood | 'All';
  status?: MusicTrackStatus | 'All';
  accountId?: string;
  artistId?: string;
  albumId?: string;
  countryCode?: string;
  onlyApproved?: boolean;
  onlyTrending?: boolean;
  sortBy?: 'trending' | 'plays' | 'uses' | 'latest' | 'title';
}

export interface MusicUploadPayload {
  title: string;
  artist: string;
  artistId?: string;
  accountId?: string;
  albumId?: string;
  album?: string;
  genre: MusicGenre;
  mood?: MusicMood;
  credits?: MusicTrackCredits;
  durationSeconds: number;
  bpm?: number;
  coverUrl: string;
  audioUrl: string;
  clipStartSeconds?: number;
  countryAvailability?: CountryAvailability;
  rightsConfirmed: boolean;
  isFeatured?: boolean;
}

export const MUSIC_GENRES: MusicGenre[] = [
  'Afrobeats',
  'Amapiano',
  'Pop',
  'Hip Hop',
  'R&B',
  'Lo-Fi',
  'Acoustic',
  'Electronic',
  'Gospel',
  'Chill',
];

export const MUSIC_MOODS: MusicMood[] = [
  'Upbeat',
  'Chill',
  'Romantic',
  'Energetic',
  'Party',
  'Reflective',
  'Focus',
  'Inspirational',
];

export const DEFAULT_STORY_CLIP_DURATION = 15;
export const DEFAULT_POST_CLIP_DURATION = 30;
export const MIN_POST_CLIP_SECONDS = 15;
export const MAX_POST_CLIP_SECONDS = 60;
export const MAX_COUNTRY_CODES = 250;
