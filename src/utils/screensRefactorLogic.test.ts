import assert from 'node:assert/strict';
import test from 'node:test';
import type { ChatThread, PostComment, UserProfile } from '../types/social';
import {
  computePersonalThreadUnreadCount,
  filterConnectionsPeople,
  formatActivityNotificationDisplay,
  formatConversationListPreview,
  formatCountWithNoun,
  getCommentThreadReplyDisplay,
  getConnectionPrimaryAction,
  getConnectionsEmptyState,
  getMeaningfulTopics,
  getProfileStatItems,
  getProfileTabs,
  groupNotificationsByTime,
  isMeaningfulLocation,
  isUnresolvedDirectThread,
  isViewerOwnComment,
  shouldShowStickyProfileHeader,
} from './screensRefactorLogic';
import { formatMissedCallMessage } from './socialLogic';
import { buildUnifiedConversationList } from './unifiedMessaging';

function makeComment(overrides: Partial<PostComment> = {}): PostComment {
  return {
    id: overrides.id || 'c1',
    postId: overrides.postId || 'p1',
    authorId: overrides.authorId || 'u1',
    actorUid: overrides.actorUid || 'u1',
    authorName: overrides.authorName || 'Alex',
    authorHandle: overrides.authorHandle || 'alex',
    authorAvatar: overrides.authorAvatar || '',
    text: overrides.text || 'Hello world',
    createdAtMs: overrides.createdAtMs ?? 1000,
    ...overrides,
  };
}

test('Comment thread collapsing: collapses threads with >= 2 replies into "View N replies"', () => {
  const oneReply = [makeComment({ id: 'r1' })];
  const singleState = getCommentThreadReplyDisplay(oneReply, false);
  assert.equal(singleState.isCollapsed, false);
  assert.equal(singleState.visibleReplies.length, 1);
  assert.equal(singleState.toggleLabel, null);

  const threeReplies = [
    makeComment({ id: 'r1' }),
    makeComment({ id: 'r2' }),
    makeComment({ id: 'r3' }),
  ];
  const collapsed = getCommentThreadReplyDisplay(threeReplies, false);
  assert.equal(collapsed.isCollapsed, true);
  assert.equal(collapsed.visibleReplies.length, 0);
  assert.equal(collapsed.hiddenCount, 3);
  assert.equal(collapsed.toggleLabel, 'View 3 replies');

  const expanded = getCommentThreadReplyDisplay(threeReplies, true);
  assert.equal(expanded.isCollapsed, false);
  assert.equal(expanded.visibleReplies.length, 3);
  assert.equal(expanded.toggleLabel, 'Hide replies');
});

test('Comment ownership check: only viewer own comments show edit/delete menu', () => {
  const ownComment = makeComment({ authorId: 'uid_me', actorUid: 'uid_me' });
  const otherComment = makeComment({ authorId: 'uid_other', actorUid: 'uid_other' });
  const bizComment = makeComment({
    authorId: 'bp_1',
    actorUid: 'uid_other',
    authorType: 'business',
    businessProfileId: 'bp_1',
  });

  assert.equal(isViewerOwnComment(ownComment, 'uid_me'), true);
  assert.equal(isViewerOwnComment(otherComment, 'uid_me'), false);
  assert.equal(isViewerOwnComment(bizComment, 'uid_me', 'bp_1'), true);
  assert.equal(isViewerOwnComment(bizComment, 'uid_me', 'bp_2'), false);
});

test('Activity notifications group cleanly into Today and Earlier', () => {
  const now = new Date(2026, 6, 15, 14, 30, 0).getTime();
  const todayMorning = new Date(2026, 6, 15, 9, 0, 0).getTime();
  const yesterday = new Date(2026, 6, 14, 22, 0, 0).getTime();

  const groups = groupNotificationsByTime(
    [
      { id: 'n1', createdAtMs: todayMorning },
      { id: 'n2', createdAtMs: yesterday },
    ],
    now
  );

  assert.equal(groups.length, 2);
  assert.equal(groups[0].label, 'Today');
  assert.deepEqual(groups[0].items.map((i) => i.id), ['n1']);
  assert.equal(groups[1].label, 'Earlier');
  assert.deepEqual(groups[1].items.map((i) => i.id), ['n2']);
});

test('Activity notification display formats actor name, clean action, and body text', () => {
  const formatted = formatActivityNotificationDisplay({
    actorName: 'Maya Lin',
    type: 'comment',
    title: 'Maya Lin commented on your post',
    body: 'Love the lighting in this shot!',
  });

  assert.equal(formatted.actorName, 'Maya Lin');
  assert.equal(formatted.actionText, 'commented on your post');
  assert.equal(formatted.bodyText, 'Love the lighting in this shot!');
});

test('Messages list preview handles You:, Photo, Voice message, GIF, missed calls, and empty groups', () => {
  const ownText = formatConversationListPreview({
    lastMessageText: 'See you soon',
    lastMessageSenderId: 'u_me',
    currentUid: 'u_me',
    isGroup: false,
  });
  assert.equal(ownText.text, 'You: See you soon');
  assert.equal(ownText.tone, 'normal');

  const voice = formatConversationListPreview({
    lastMessageText: '[voice:data:audio/webm;base64,AAA|12]',
    lastMessageSenderId: 'u_other',
    currentUid: 'u_me',
    isGroup: false,
  });
  assert.equal(voice.text, 'Voice message');

  const gif = formatConversationListPreview({
    lastMessageText: '[gif:https://example.com/fun.gif|Happy]',
    lastMessageSenderId: 'u_me',
    currentUid: 'u_me',
    isGroup: false,
  });
  assert.equal(gif.text, 'You: GIF');

  const photo = formatConversationListPreview({
    lastMessageText: 'https://cdn.example.com/photo.jpg',
    lastMessageSenderId: 'u_other',
    currentUid: 'u_me',
    isGroup: false,
  });
  assert.equal(photo.text, 'Photo');

  // Missed call: receiver sees red "Missed voice call", caller sees muted "No answer"
  const missedCallPayload = formatMissedCallMessage('call_1', true, 'Maya', {
    callerId: 'u_other',
    status: 'no_answer',
    startedAt: 1000,
  });
  const missedReceiver = formatConversationListPreview({
    lastMessageText: missedCallPayload,
    lastMessageSenderId: 'u_other',
    currentUid: 'u_me',
    isGroup: false,
  });
  assert.equal(missedReceiver.text, 'Missed voice call');
  assert.equal(missedReceiver.tone, 'danger');

  const missedCallerPayload = formatMissedCallMessage('call_1', true, 'Alex', {
    callerId: 'u_me',
    status: 'no_answer',
    startedAt: 1000,
  });
  const missedCaller = formatConversationListPreview({
    lastMessageText: missedCallerPayload,
    lastMessageSenderId: 'u_me',
    currentUid: 'u_me',
    isGroup: false,
  });
  assert.equal(missedCaller.text, 'No answer');
  assert.equal(missedCaller.tone, 'muted');

  // Group shows member count ONLY when there is no message yet
  const emptyGroup = formatConversationListPreview({
    lastMessageText: 'No messages yet',
    lastMessageSenderId: '',
    currentUid: 'u_me',
    isGroup: true,
    memberCount: 5,
  });
  assert.equal(emptyGroup.text, '5 members');
  assert.equal(emptyGroup.hasRealMessage, false);

  const activeGroup = formatConversationListPreview({
    lastMessageText: 'Hello team!',
    lastMessageSenderId: 'u_other',
    currentUid: 'u_me',
    isGroup: true,
    memberCount: 5,
  });
  assert.equal(activeGroup.text, 'Hello team!');
  assert.equal(activeGroup.hasRealMessage, true);
});

test('Unresolved DM threads are hidden and pinned chats sort to top with unread counts', () => {
  assert.equal(isUnresolvedDirectThread('Direct Message', false), true);
  assert.equal(isUnresolvedDirectThread('DM', false), true);
  assert.equal(isUnresolvedDirectThread('', false), true);
  assert.equal(isUnresolvedDirectThread('Maya Lin', false), false);
  assert.equal(isUnresolvedDirectThread('Direct Message', true), false);

  const maya: UserProfile = {
    uid: 'u_maya',
    displayName: 'Maya Lin',
    handle: 'maya',
    bio: '',
    avatarUrl: '/maya.jpg',
    location: '',
    interests: [],
    onboardingCompleted: true,
    followersCount: 0,
    followingCount: 0,
    isVerified: true,
    createdAtMs: 1000,
    updatedAtMs: 1000,
  };
  const sam: UserProfile = {
    uid: 'u_sam',
    displayName: 'Sam Patel',
    handle: 'sam',
    bio: '',
    avatarUrl: '/sam.jpg',
    location: '',
    interests: [],
    onboardingCompleted: true,
    followersCount: 0,
    followingCount: 0,
    isVerified: false,
    createdAtMs: 1000,
    updatedAtMs: 1000,
  };

  const threads: ChatThread[] = [
    {
      id: 't_unresolved',
      title: 'Direct Message',
      isGroup: false,
      memberIds: ['u_me', 'u_missing'],
      partnerUid: 'u_missing',
      partnerAvatar: '',
      partnerHandle: 'direct',
      lastMessageText: 'Hello',
      lastMessageSenderId: 'u_missing',
      createdAtMs: 1000,
      updatedAtMs: 9000,
    },
    {
      id: 't_maya',
      title: 'Direct Message', // replaced with Maya Lin from knownUsers
      isGroup: false,
      memberIds: ['u_me', 'u_maya'],
      partnerUid: 'u_maya',
      partnerAvatar: '',
      partnerHandle: 'direct',
      lastMessageText: 'Are you free?',
      lastMessageSenderId: 'u_maya',
      createdAtMs: 1000,
      updatedAtMs: 2000,
    },
    {
      id: 't_sam',
      title: 'Sam Patel',
      isGroup: false,
      memberIds: ['u_me', 'u_sam'],
      partnerUid: 'u_sam',
      partnerAvatar: '/sam.jpg',
      partnerHandle: 'sam',
      lastMessageText: 'Newest message',
      lastMessageSenderId: 'u_sam',
      createdAtMs: 1000,
      updatedAtMs: 5000,
    },
  ];

  const list = buildUnifiedConversationList({
    currentUid: 'u_me',
    personalThreads: threads,
    businessThreads: [],
    memberships: [],
    knownBusinesses: [],
    knownUsers: [maya, sam],
    onlineUserIds: ['u_maya'],
    pinnedChatIds: ['t_maya'],
    localReadAtByChat: { t_sam: 6000 },
  });

  // Unresolved DM hidden -> only Maya and Sam remain
  assert.equal(list.length, 2);
  // Pinned chat (Maya) sorts above newer unpinned chat (Sam)
  assert.equal(list[0].threadId, 't_maya');
  assert.equal(list[0].displayName, 'Maya Lin');
  assert.equal(list[0].displayAvatar, '/maya.jpg');
  assert.equal(list[0].isPinned, true);
  assert.equal(list[0].isOnline, true);
  assert.equal(list[0].isUnread, true);
  assert.equal(list[0].unreadCount, 1);

  assert.equal(list[1].threadId, 't_sam');
  assert.equal(list[1].isUnread, false);
  assert.equal(list[1].unreadCount, 0);

  const unreadCount = computePersonalThreadUnreadCount({
    thread: threads[1],
    currentUid: 'u_me',
    localLastReadAtMs: 0,
  });
  assert.equal(unreadCount, 1);
});

test('Connections plurals format singular and plural follower counts cleanly', () => {
  assert.equal(formatCountWithNoun(0, 'follower'), '0 followers');
  assert.equal(formatCountWithNoun(1, 'follower'), '1 follower');
  assert.equal(formatCountWithNoun(2, 'follower'), '2 followers');
  assert.equal(formatCountWithNoun(1, 'Follower'), '1 Follower');
  assert.equal(formatCountWithNoun(5, 'Follower'), '5 Followers');
});

test('Connections placeholder location filtering hides empty or placeholder locations like Earth', () => {
  assert.equal(isMeaningfulLocation(''), false);
  assert.equal(isMeaningfulLocation('   '), false);
  assert.equal(isMeaningfulLocation('Earth'), false);
  assert.equal(isMeaningfulLocation('earth'), false);
  assert.equal(isMeaningfulLocation('Looma Network'), false);
  assert.equal(isMeaningfulLocation('San Francisco, CA'), true);
});

test('Connections primary action resolves Follow back, Following (confirm), and Follow correctly', () => {
  assert.deepEqual(
    getConnectionPrimaryAction({ isFollowing: true, isFollower: false }),
    { kind: 'following', label: 'Following', requiresConfirm: true }
  );
  assert.deepEqual(
    getConnectionPrimaryAction({ isFollowing: true, isFollower: true }),
    { kind: 'following', label: 'Following', requiresConfirm: true }
  );
  assert.deepEqual(
    getConnectionPrimaryAction({ isFollowing: false, isFollower: true }),
    { kind: 'follow_back', label: 'Follow back', requiresConfirm: false }
  );
  assert.deepEqual(
    getConnectionPrimaryAction({ isFollowing: false, isFollower: false }),
    { kind: 'follow', label: 'Follow', requiresConfirm: false }
  );
});

test('Connections empty states and search filter respect blocked users and exact labels', () => {
  assert.equal(
    getConnectionsEmptyState({ tab: 'followers', searchQuery: '' }),
    'No followers yet'
  );
  assert.equal(
    getConnectionsEmptyState({ tab: 'following', searchQuery: '' }),
    "You're not following anyone yet"
  );
  assert.equal(
    getConnectionsEmptyState({ tab: 'friends', searchQuery: '' }),
    'No mutual connections yet'
  );

  const users: UserProfile[] = [
    {
      uid: 'u1',
      displayName: 'Maya Lin',
      handle: 'maya',
      bio: 'Architect in studio',
      avatarUrl: '',
      location: 'Earth',
      interests: ['SecretTopic'],
      onboardingCompleted: true,
      followersCount: 1,
      followingCount: 1,
      createdAtMs: 1,
      updatedAtMs: 1,
    },
    {
      uid: 'u2',
      displayName: 'Blocked Person',
      handle: 'blocked',
      bio: 'Should be hidden',
      avatarUrl: '',
      location: 'Seattle, WA',
      interests: [],
      onboardingCompleted: true,
      followersCount: 0,
      followingCount: 0,
      createdAtMs: 1,
      updatedAtMs: 1,
    },
  ];

  // Blocked users excluded
  assert.deepEqual(
    filterConnectionsPeople(users, '', ['u2']).map((u) => u.uid),
    ['u1']
  );
  // Placeholder location ("Earth") and removed topics are not matched
  assert.equal(filterConnectionsPeople(users, 'Earth', ['u2']).length, 0);
  assert.equal(filterConnectionsPeople(users, 'SecretTopic', ['u2']).length, 0);
  // Real name/handle/bio matches work
  assert.deepEqual(
    filterConnectionsPeople(users, 'maya', ['u2']).map((u) => u.uid),
    ['u1']
  );
});

test('Profile topics filter removes empty and placeholder values while preserving real user topics', () => {
  assert.deepEqual(getMeaningfulTopics([]), []);
  assert.deepEqual(getMeaningfulTopics(undefined), []);
  assert.deepEqual(getMeaningfulTopics(['', '  ', 'none', 'N/A', '-']), []);
  assert.deepEqual(
    getMeaningfulTopics(['Design', '  Architecture ', 'design', '']),
    ['Design', 'Architecture']
  );
});

test('Profile placeholder locations also hide Global Atelier and similar defaults', () => {
  assert.equal(isMeaningfulLocation('Global Atelier'), false);
  assert.equal(isMeaningfulLocation('Planet Earth'), false);
  assert.equal(isMeaningfulLocation('Accra, Ghana'), true);
});

test('Profile stats row formats Posts, Followers, Following, Mutual with correct plurals and Connections tab mapping', () => {
  const singular = getProfileStatItems({
    postsCount: 1,
    followersCount: 1,
    followingCount: 1,
    mutualCount: 1,
  });
  assert.deepEqual(singular, [
    { id: 'posts', count: 1, label: 'Post' },
    { id: 'followers', count: 1, label: 'Follower', connectionsTab: 'followers' },
    { id: 'following', count: 1, label: 'Following', connectionsTab: 'following' },
    { id: 'mutual', count: 1, label: 'Mutual', connectionsTab: 'friends' },
  ]);

  const plural = getProfileStatItems({
    postsCount: 0,
    followersCount: 12,
    followingCount: 4,
    mutualCount: 3,
  });
  assert.equal(plural[0].label, 'Posts');
  assert.equal(plural[1].label, 'Followers');
  assert.equal(plural[2].label, 'Following');
  assert.equal(plural[3].label, 'Mutual');
});

test('Profile tabs omit counts and show Saved only for owner profile', () => {
  assert.deepEqual(getProfileTabs(true), [
    { id: 'posts', label: 'Posts' },
    { id: 'media', label: 'Media' },
    { id: 'saved', label: 'Saved' },
  ]);
  assert.deepEqual(getProfileTabs(false), [
    { id: 'posts', label: 'Posts' },
    { id: 'media', label: 'Media' },
  ]);
});

test('Sticky profile header activates once the profile header scrolls past the sticky bar', () => {
  assert.equal(shouldShowStickyProfileHeader(220, 52), false);
  assert.equal(shouldShowStickyProfileHeader(53, 52), false);
  assert.equal(shouldShowStickyProfileHeader(52, 52), true);
  assert.equal(shouldShowStickyProfileHeader(-10, 52), true);
});

