import type { AttachedMusicTrack, PostMusicRef } from './music';

export type PostCategory = string;

export interface PostCategoryRecord {
  id: string;
  name: string;
  description: string;
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type ThemeMode = 'light' | 'dark';
export type ThemePreference = 'light' | 'dark' | 'system';

export type TabId =
  | 'feed'
  | 'marketplace'
  | 'connections'
  | 'messages'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'public-profile'
  | 'business-profile'
  | 'product-detail'
  | 'search'
  | 'post-comments'
  | 'music-detail'
  | 'create'
  | 'business-workspace'
  | 'auth';

export type ConnectionsTab = 'followers' | 'following' | 'friends';

export type ProfileVisibility = 'public' | 'followers';
export type MessagePrivacy = 'everyone' | 'following';
export type VideoAutoplayPreference = 'wifi' | 'always' | 'never';
export type AccountType = 'personal' | 'business';

export interface UserProfile {
  uid: string;
  displayName: string;
  handle: string;
  bio: string;
  avatarUrl: string;
  location: string;
  interests: string[];
  followersCount: number;
  followingCount: number;
  onboardingCompleted: boolean;
  isVerified?: boolean;
  accountType?: AccountType;
  businessCategory?: string;
  businessWebsiteUrl?: string;
  profileVisibility?: ProfileVisibility;
  messagePrivacy?: MessagePrivacy;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserPrivateSettings {
  uid: string;
  email: string;
  pushEnabled: boolean;
  themePreference: ThemePreference;
  notifyLikes: boolean;
  notifyComments: boolean;
  notifyMessages: boolean;
  profileVisibility: ProfileVisibility;
  messagePrivacy: MessagePrivacy;
  dataSaver?: boolean;
  videoAutoplay?: VideoAutoplayPreference;
  termsAcceptedVersion?: string;
  termsAcceptedAtMs?: number;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  parentCommentId?: string;
  authorType?: 'personal' | 'business';
  businessProfileId?: string;
  actorUid?: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  authorVerified?: boolean;
  text: string;
  likesCount?: number;
  likedByCurrentUser?: boolean;
  edited?: boolean;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface PostMediaItem {
  url: string;
  kind: 'image' | 'video' | 'audio';
  title?: string;
}

export interface Post {
  id: string;
  authorId: string;
  authorType?: 'personal' | 'business';
  businessProfileId?: string;
  actorUid?: string;
  attachedProductIds?: string[];
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  authorVerified?: boolean;
  caption: string;
  imageUrl: string;
  videoUrl?: string;
  audioUrl?: string;
  linkUrl?: string;
  mediaTitle?: string;
  mediaItems?: PostMediaItem[];
  musicRef?: PostMusicRef;
  musicTrack?: AttachedMusicTrack;
  category: PostCategory;
  likesCount: number;
  commentsCount: number;
  edited?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DirectChatParticipantResolution {
  otherParticipantId: string | null;
  participant: UserProfile | null;
  displayName: string;
  handle: string;
  avatarUrl: string;
  isResolved: boolean;
  isValidDirectPair: boolean;
}

export interface ChatThread {
  id: string;
  title: string;
  isGroup: boolean;
  memberIds: string[];
  adminIds?: string[];
  partnerUid?: string;
  partnerAvatar: string;
  partnerHandle: string;
  isParticipantResolved?: boolean;
  lastMessageText: string;
  lastMessageSenderId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type FeedFilter = 'All' | 'Following' | PostCategory;
export type FeedSortOrder = 'latest' | 'top';

export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  text: string;
  memberIds: string[];
  createdAtMs: number;
}

export interface ChatTypingStatus {
  chatId: string;
  uid: string;
  isTyping: boolean;
  memberIds: string[];
  updatedAtMs: number;
}

export interface ChatReadReceipt {
  chatId: string;
  uid: string;
  lastReadAtMs: number;
  lastReadMessageId: string;
  memberIds: string[];
  updatedAtMs: number;
}

export interface CallParticipant {
  uid: string;
  name: string;
  avatar: string;
  isMuted: boolean;
  isVideoOff: boolean;
  isScreenSharing?: boolean;
  isSpeaking?: boolean;
  connectionState?: 'invited' | 'joined' | 'declined' | 'left';
  cfSessionId?: string;
  audioTrackName?: string;
  videoTrackName?: string;
}

export type CallStatus =
  | 'ringing'
  | 'answered'
  | 'declined'
  | 'cancelled'
  | 'no_answer'
  | 'ended'
  | 'active';

export interface CallRecord {
  id: string;
  roomId: string;
  chatId: string;
  title: string;
  callerId: string;
  callerName: string;
  callerAvatar: string;
  calleeId: string;
  isAudioOnly: boolean;
  status: CallStatus;
  startedAt: number;
  answeredAt: number | null;
  endedAt: number | null;
  memberIds: string[];
  createdAt?: number;
  updatedAt?: number;
}

export interface CallSession {
  callId?: string;
  roomId?: string;
  chatId: string;
  title: string;
  callerId?: string;
  callerName?: string;
  callerAvatar?: string;
  calleeId?: string;
  isAudioOnly: boolean;
  active: boolean;
  status?: CallStatus;
  isMuted: boolean;
  isVideoOff: boolean;
  isScreenSharing: boolean;
  participants: CallParticipant[];
  startedAtMs: number;
  startedAt?: number;
  answeredAt?: number | null;
  endedAt?: number | null;
}

export interface IncomingCallInvite {
  callId: string;
  roomId?: string;
  chatId: string;
  title: string;
  callerId: string;
  callerName: string;
  callerAvatar: string;
  calleeId?: string;
  isAudioOnly: boolean;
  memberIds: string[];
  createdAtMs: number;
  startedAt?: number;
}

export type NotificationType =
  | 'like'
  | 'comment'
  | 'message'
  | 'follow'
  | 'system'
  | 'mention'
  | 'call';

export interface AppNotification {
  id: string;
  recipientId: string;
  actorId: string;
  actorName: string;
  actorAvatar: string;
  type: NotificationType;
  title: string;
  body: string;
  targetPostId: string;
  read: boolean;
  createdAtMs: number;
}

export interface StoryItem {
  id: string;
  authorId: string;
  authorType?: 'personal' | 'business';
  businessProfileId?: string;
  actorUid?: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  authorVerified?: boolean;
  imageUrl: string;
  caption: string;
  musicTrack?: AttachedMusicTrack;
  createdAtMs: number;
  expiresAtMs: number;
}

export interface StoryGroup {
  authorId: string;
  authorType?: 'personal' | 'business';
  businessProfileId?: string;
  actorUid?: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  authorVerified?: boolean;
  items: StoryItem[];
  hasUnviewed: boolean;
  latestCreatedAtMs: number;
}

export type VerificationRequestStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'more_info_required';

export type VerificationTargetType = 'personal' | 'business';

export interface VerificationRequest {
  id: string;
  uid: string;
  targetType?: VerificationTargetType;
  businessProfileId?: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  reason: string;
  links: string[];
  documentUrls?: string[];
  status: VerificationRequestStatus;
  reviewerUid?: string;
  reviewerNote?: string;
  paymentRequired?: boolean;
  paymentStatus?: 'not_required' | 'unpaid' | 'pending' | 'paid' | 'waived' | 'refunded';
  paymentReference?: string;
  paymentProvider?: 'stripe' | 'paystack' | 'flutterwave' | 'loomapay';
  paymentAmountMinor?: number;
  paymentCurrency?: string;
  billingMode?: 'one_time' | 'monthly' | 'annual';
  paidAtMs?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export type PodcastVisibility = 'public' | 'private';

export type PodcastRoomStatus = 'live' | 'ended';

export type PodcastRole = 'host' | 'speaker' | 'listener';

export type PodcastReactionEmoji = '❤️' | '🔥' | '👏' | '😂' | '🙌';

export interface PodcastRoom {
  id: string;
  title: string;
  topic: string;
  visibility: PodcastVisibility;
  status: PodcastRoomStatus;
  hostUid: string;
  hostName: string;
  hostHandle: string;
  hostAvatar: string;
  hostVerified?: boolean;
  inviteCode?: string;
  speakerCount: number;
  listenerCount: number;
  createdAtMs: number;
  updatedAtMs: number;
  endedAtMs?: number | null;
}

export interface PodcastParticipant {
  roomId: string;
  uid: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  isVerified?: boolean;
  role: PodcastRole;
  handRaised: boolean;
  isMuted: boolean;
  cfSessionId: string;
  audioTrackName: string;
  state: 'joined' | 'left';
  inviteCode?: string;
  joinedAtMs: number;
  updatedAtMs: number;
}

export interface PodcastReaction {
  id: string;
  roomId: string;
  senderUid: string;
  senderName: string;
  emoji: PodcastReactionEmoji;
  createdAtMs: number;
}



