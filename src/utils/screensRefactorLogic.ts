import type {
  CallRecord,
  CallStatus,
  ChatMessage,
  ChatReadReceipt,
  ChatThread,
  ConnectionsTab,
  PostComment,
  UserProfile,
} from '../types/social';
import {
  parseCallMessage,
  parseGifMessage,
  parseMissedCallMessage,
  parseVoiceNote,
  type ActivityNotificationItem,
} from './socialLogic';

export const DEFAULT_COLLAPSE_REPLY_THRESHOLD = 2;

export interface CommentReplyDisplayState {
  visibleReplies: PostComment[];
  hiddenCount: number;
  isCollapsed: boolean;
  toggleLabel: string | null;
}

export function getCommentThreadReplyDisplay(
  replies: PostComment[],
  isExpanded: boolean,
  threshold: number = DEFAULT_COLLAPSE_REPLY_THRESHOLD
): CommentReplyDisplayState {
  if (!Array.isArray(replies) || replies.length === 0) {
    return {
      visibleReplies: [],
      hiddenCount: 0,
      isCollapsed: false,
      toggleLabel: null,
    };
  }
  const shouldCollapse = !isExpanded && replies.length >= threshold;
  if (shouldCollapse) {
    return {
      visibleReplies: [],
      hiddenCount: replies.length,
      isCollapsed: true,
      toggleLabel: `View ${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`,
    };
  }
  return {
    visibleReplies: replies,
    hiddenCount: 0,
    isCollapsed: false,
    toggleLabel:
      replies.length >= threshold
        ? 'Hide replies'
        : null,
  };
}

export function isViewerOwnComment(
  comment: Pick<PostComment, 'authorId' | 'actorUid' | 'authorType' | 'businessProfileId'>,
  currentUid: string,
  actingBusinessId?: string | null
): boolean {
  if (!currentUid) return false;
  if (comment.authorId === currentUid || comment.actorUid === currentUid) {
    return true;
  }
  if (
    actingBusinessId &&
    comment.authorType === 'business' &&
    comment.businessProfileId === actingBusinessId
  ) {
    return true;
  }
  return false;
}

export function isSameLocalCalendarDay(
  timestampMs: number,
  nowMs: number = Date.now()
): boolean {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return false;
  const target = new Date(timestampMs);
  const now = new Date(nowMs);
  return (
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth() &&
    target.getDate() === now.getDate()
  );
}

export interface NotificationTimeGroup<T> {
  id: 'today' | 'earlier';
  label: 'Today' | 'Earlier';
  items: T[];
}

export function groupNotificationsByTime<T extends { createdAtMs: number }>(
  items: T[],
  nowMs: number = Date.now()
): NotificationTimeGroup<T>[] {
  const today: T[] = [];
  const earlier: T[] = [];
  for (const item of items) {
    if (isSameLocalCalendarDay(item.createdAtMs, nowMs)) {
      today.push(item);
    } else {
      earlier.push(item);
    }
  }
  const groups: NotificationTimeGroup<T>[] = [];
  if (today.length > 0) {
    groups.push({ id: 'today', label: 'Today', items: today });
  }
  if (earlier.length > 0) {
    groups.push({ id: 'earlier', label: 'Earlier', items: earlier });
  }
  return groups;
}

export interface FormattedActivityNotification {
  actorName: string;
  actionText: string;
  bodyText: string;
}

function stripLeadingActorPrefix(title: string, actorName: string): string {
  const trimmedTitle = title.trim();
  const trimmedActor = actorName.trim();
  if (!trimmedTitle || !trimmedActor) return trimmedTitle;
  const lowerTitle = trimmedTitle.toLowerCase();
  const lowerActor = trimmedActor.toLowerCase();
  if (lowerTitle.startsWith(lowerActor)) {
    return trimmedTitle.slice(trimmedActor.length).trim();
  }
  return trimmedTitle;
}

export function formatActivityNotificationDisplay(notif: {
  actorName: string;
  type: string;
  title: string;
  body: string;
  isAnnouncement?: boolean;
}): FormattedActivityNotification {
  const rawActor = (notif.actorName || '').trim() || 'Looma';
  const rawTitle = (notif.title || '').trim();
  const rawBody = (notif.body || '').trim();

  if (notif.isAnnouncement) {
    return {
      actorName: rawActor,
      actionText: rawTitle || 'posted an announcement',
      bodyText: rawBody,
    };
  }

  const strippedTitle = stripLeadingActorPrefix(rawTitle, rawActor);
  const lowerTitle = strippedTitle.toLowerCase();

  if (notif.type === 'comment') {
    const actionText = lowerTitle.includes('replied')
      ? 'replied to your comment'
      : 'commented on your post';
    return {
      actorName: rawActor,
      actionText,
      bodyText: rawBody,
    };
  }

  if (notif.type === 'like') {
    return {
      actorName: rawActor,
      actionText: lowerTitle.includes('comment') ? 'liked your comment' : 'liked your post',
      bodyText: rawBody,
    };
  }

  if (notif.type === 'follow') {
    return {
      actorName: rawActor,
      actionText: 'started following you',
      bodyText: rawBody,
    };
  }

  if (notif.type === 'mention') {
    return {
      actorName: rawActor,
      actionText: lowerTitle.includes('comment')
        ? 'mentioned you in a comment'
        : 'mentioned you in a post',
      bodyText: rawBody,
    };
  }

  if (notif.type === 'message') {
    return {
      actorName: rawActor,
      actionText: 'sent you a message',
      bodyText: rawBody,
    };
  }

  if (notif.type === 'call') {
    return {
      actorName: rawActor,
      actionText: strippedTitle || 'called you',
      bodyText: rawBody,
    };
  }

  return {
    actorName: rawActor,
    actionText: strippedTitle || rawTitle || 'sent an update',
    bodyText: rawBody,
  };
}

export function isUnresolvedDirectThread(
  displayName: string | null | undefined,
  isGroup: boolean,
  isParticipantResolved?: boolean
): boolean {
  if (isGroup) return false;
  if (isParticipantResolved === false) return true;
  const clean = (displayName || '').trim();
  if (!clean) return true;
  const lower = clean.toLowerCase();
  return lower === 'direct message' || lower === 'dm';
}

export interface ConversationPreviewResult {
  text: string;
  tone: 'normal' | 'muted' | 'danger';
  hasRealMessage: boolean;
}

const IMAGE_URL_REGEX =
  /^(?:https?:\/\/|\/)[^\s]+\.(?:png|jpe?g|webp|heic|avif)(?:\?[^\s]*)?$/i;

function isPhotoMessageText(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  if (/^\[(?:image|photo):/i.test(clean)) return true;
  if (IMAGE_URL_REGEX.test(clean)) return true;
  return false;
}

export function formatConversationListPreview(params: {
  lastMessageText?: string | null;
  lastMessageSenderId?: string | null;
  currentUid: string;
  isGroup: boolean;
  memberCount?: number;
  callRecordsById?: Record<string, CallRecord>;
  messages?: ChatMessage[];
  nowMs?: number;
}): ConversationPreviewResult {
  const {
    currentUid,
    isGroup,
    memberCount,
    callRecordsById = {},
    messages,
    nowMs = Date.now(),
  } = params;

  let text = (params.lastMessageText || '').trim();
  let senderId = (params.lastMessageSenderId || '').trim();
  let msgCreatedAtMs = 0;

  if (Array.isArray(messages) && messages.length > 0) {
    const latest = [...messages].sort((a, b) => a.createdAtMs - b.createdAtMs)[
      messages.length - 1
    ];
    if (latest && latest.text && latest.text.trim()) {
      text = latest.text.trim();
      senderId = (latest.senderId || senderId).trim();
      msgCreatedAtMs = latest.createdAtMs;
    }
  }

  const isEmpty =
    !text ||
    text.toLowerCase() === 'no messages yet' ||
    text.toLowerCase() === 'start a conversation';

  if (isEmpty) {
    if (isGroup && typeof memberCount === 'number' && memberCount > 0) {
      return {
        text: `${memberCount} ${memberCount === 1 ? 'member' : 'members'}`,
        tone: 'muted',
        hasRealMessage: false,
      };
    }
    return {
      text: 'No messages yet',
      tone: 'muted',
      hasRealMessage: false,
    };
  }

  const missedParsed = parseMissedCallMessage(text);
  const callParsed = missedParsed ? null : parseCallMessage(text);
  if (missedParsed || callParsed) {
    const parsed = (missedParsed || callParsed)!;
    const record = callRecordsById[parsed.callId];
    const isAudioOnly = record ? Boolean(record.isAudioOnly) : Boolean(parsed.isAudioOnly);
    const callerId = (
      record?.callerId ||
      parsed.callerId ||
      senderId ||
      ''
    ).trim();
    const isCaller = Boolean(currentUid && callerId && callerId === currentUid);

    const startedAt =
      record?.startedAt || parsed.startedAt || msgCreatedAtMs || 0;
    const answeredAt = record?.answeredAt ?? parsed.answeredAt ?? null;
    const rawStatus: CallStatus | undefined = record?.status || parsed.status;
    const isRingingTimedOut =
      !answeredAt &&
      startedAt > 0 &&
      nowMs - startedAt > 45_000 &&
      (!rawStatus || rawStatus === 'ringing');

    const isUnanswered =
      Boolean(missedParsed) ||
      isRingingTimedOut ||
      rawStatus === 'no_answer' ||
      rawStatus === 'cancelled' ||
      rawStatus === 'declined' ||
      (rawStatus === 'ended' && !answeredAt);

    if (isUnanswered) {
      if (isCaller) {
        return {
          text: 'No answer',
          tone: 'muted',
          hasRealMessage: true,
        };
      }
      return {
        text: isAudioOnly ? 'Missed voice call' : 'Missed video call',
        tone: 'danger',
        hasRealMessage: true,
      };
    }

    return {
      text: isAudioOnly ? 'Voice call' : 'Video call',
      tone: 'muted',
      hasRealMessage: true,
    };
  }

  const isOwn = Boolean(currentUid && senderId && senderId === currentUid);
  let baseLabel = text;

  if (parseVoiceNote(text) || text.startsWith('[voice:')) {
    baseLabel = 'Voice message';
  } else if (parseGifMessage(text) || text.startsWith('[gif:')) {
    baseLabel = 'GIF';
  } else if (isPhotoMessageText(text)) {
    baseLabel = 'Photo';
  } else if (baseLabel.length > 90) {
    baseLabel = `${baseLabel.slice(0, 87)}...`;
  }

  return {
    text: isOwn ? `You: ${baseLabel}` : baseLabel,
    tone: 'normal',
    hasRealMessage: true,
  };
}

export function computePersonalThreadUnreadCount(params: {
  thread: Pick<ChatThread, 'id' | 'lastMessageText' | 'lastMessageSenderId' | 'updatedAtMs'>;
  currentUid: string;
  readReceipts?: ChatReadReceipt[];
  messages?: ChatMessage[];
  localLastReadAtMs?: number;
}): number {
  const { thread, currentUid, readReceipts = [], messages, localLastReadAtMs = 0 } = params;
  if (!currentUid) return 0;

  const myReceipt = readReceipts.find((r) => r.uid === currentUid);
  const lastReadAtMs = Math.max(myReceipt?.lastReadAtMs || 0, localLastReadAtMs || 0);

  if (Array.isArray(messages) && messages.length > 0) {
    let count = 0;
    for (const msg of messages) {
      if (msg.senderId === currentUid) continue;
      if (msg.createdAtMs > lastReadAtMs) {
        count += 1;
      }
    }
    return count;
  }

  const cleanText = (thread.lastMessageText || '').trim();
  const hasMessage =
    Boolean(cleanText) &&
    cleanText.toLowerCase() !== 'no messages yet' &&
    cleanText.toLowerCase() !== 'start a conversation';
  if (!hasMessage) return 0;
  if (!thread.lastMessageSenderId || thread.lastMessageSenderId === currentUid) {
    return 0;
  }
  return thread.updatedAtMs > lastReadAtMs ? 1 : 0;
}

export function getPluralizedNoun(
  count: number,
  singular: string,
  plural: string = `${singular}s`
): string {
  return count === 1 ? singular : plural;
}

export function formatCountWithNoun(
  count: number,
  singular: string,
  plural: string = `${singular}s`
): string {
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  return `${safeCount} ${getPluralizedNoun(safeCount, singular, plural)}`;
}

const PLACEHOLDER_LOCATIONS = new Set([
  'earth',
  'planet earth',
  'looma network',
  'looma community',
  'global atelier',
  'world',
  'global',
  'everywhere',
  'the internet',
  'internet',
  'nowhere',
  'location',
  '-',
  '--',
  'n/a',
  'none',
  'unknown',
]);

export function isMeaningfulLocation(location?: string | null): boolean {
  const clean = (location || '').trim();
  if (!clean) return false;
  return !PLACEHOLDER_LOCATIONS.has(clean.toLowerCase());
}

const PLACEHOLDER_TOPICS = new Set([
  'none',
  'n/a',
  'null',
  'undefined',
  '-',
  '--',
]);

export function getMeaningfulTopics(topics?: string[] | null): string[] {
  if (!Array.isArray(topics) || topics.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of topics) {
    const clean = typeof raw === 'string' ? raw.trim() : '';
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (PLACEHOLDER_TOPICS.has(key) || seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result;
}

export interface ProfileStatItem {
  id: 'posts' | 'followers' | 'following' | 'mutual';
  count: number;
  label: string;
  connectionsTab?: ConnectionsTab;
}

export function getProfileStatItems(params: {
  postsCount: number;
  followersCount: number;
  followingCount: number;
  mutualCount?: number;
}): ProfileStatItem[] {
  const safePosts = Math.max(0, Math.floor(params.postsCount || 0));
  const safeFollowers = Math.max(0, Math.floor(params.followersCount || 0));
  const safeFollowing = Math.max(0, Math.floor(params.followingCount || 0));
  const items: ProfileStatItem[] = [
    {
      id: 'posts',
      count: safePosts,
      label: getPluralizedNoun(safePosts, 'Post'),
    },
    {
      id: 'followers',
      count: safeFollowers,
      label: getPluralizedNoun(safeFollowers, 'Follower'),
      connectionsTab: 'followers',
    },
    {
      id: 'following',
      count: safeFollowing,
      label: 'Following',
      connectionsTab: 'following',
    },
  ];
  if (typeof params.mutualCount === 'number') {
    const safeMutual = Math.max(0, Math.floor(params.mutualCount || 0));
    items.push({
      id: 'mutual',
      count: safeMutual,
      label: 'Mutual',
      connectionsTab: 'friends',
    });
  }
  return items;
}

export interface ProfileTabItem {
  id: 'posts' | 'media' | 'saved';
  label: 'Posts' | 'Media' | 'Saved';
}

export function getProfileTabs(isOwner: boolean): ProfileTabItem[] {
  const tabs: ProfileTabItem[] = [
    { id: 'posts', label: 'Posts' },
    { id: 'media', label: 'Media' },
  ];
  if (isOwner) {
    tabs.push({ id: 'saved', label: 'Saved' });
  }
  return tabs;
}

export function shouldShowStickyProfileHeader(
  headerBottomPx: number,
  stickyBarHeightPx: number = 52
): boolean {
  if (!Number.isFinite(headerBottomPx)) return false;
  return headerBottomPx <= stickyBarHeightPx;
}

export interface ConnectionPrimaryAction {
  kind: 'following' | 'follow_back' | 'follow';
  label: 'Following' | 'Follow back' | 'Follow';
  requiresConfirm: boolean;
}

export function getConnectionPrimaryAction(params: {
  isFollowing: boolean;
  isFollower: boolean;
}): ConnectionPrimaryAction {
  if (params.isFollowing) {
    return {
      kind: 'following',
      label: 'Following',
      requiresConfirm: true,
    };
  }
  if (params.isFollower) {
    return {
      kind: 'follow_back',
      label: 'Follow back',
      requiresConfirm: false,
    };
  }
  return {
    kind: 'follow',
    label: 'Follow',
    requiresConfirm: false,
  };
}

export function getConnectionsEmptyState(params: {
  tab: ConnectionsTab;
  searchQuery: string;
  isViewingOther?: boolean;
  targetDisplayName?: string;
}): string {
  const trimmedSearch = params.searchQuery.trim();
  if (trimmedSearch) {
    return `No people match "${trimmedSearch}"`;
  }
  if (params.tab === 'followers') {
    return 'No followers yet';
  }
  if (params.tab === 'following') {
    if (params.isViewingOther && params.targetDisplayName) {
      return `${params.targetDisplayName} isn't following anyone yet`;
    }
    return "You're not following anyone yet";
  }
  return 'No mutual connections yet';
}

export function filterConnectionsPeople(
  users: UserProfile[],
  searchQuery: string,
  blockedUserIds: string[] = []
): UserProfile[] {
  const blockedSet = new Set(blockedUserIds);
  const visible = users.filter((u) => !blockedSet.has(u.uid));
  const q = searchQuery.trim().toLowerCase();
  if (!q) return visible;
  return visible.filter((u) => {
    const locationMatch =
      isMeaningfulLocation(u.location) &&
      u.location.toLowerCase().includes(q);
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.handle.toLowerCase().includes(q) ||
      (u.bio || '').toLowerCase().includes(q) ||
      locationMatch
    );
  });
}

