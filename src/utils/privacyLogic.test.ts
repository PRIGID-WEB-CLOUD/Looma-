import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHiddenPrivateAuthorIds,
  canMessageUser,
  canViewUserContent,
  filterVisiblePostsForViewer,
  filterVisibleStoryGroupsForViewer,
} from './privacyLogic.ts';
import type { Post, StoryGroup } from '../types/social.ts';

test('canViewUserContent enforces Followers-only visibility while keeping public and owner profiles open', () => {
  assert.equal(
    canViewUserContent({
      targetUser: { uid: 'alice', profileVisibility: 'public' },
      viewerUid: 'bob',
      viewerFollowingIds: [],
    }),
    true
  );

  assert.equal(
    canViewUserContent({
      targetUser: { uid: 'alice', profileVisibility: 'followers' },
      viewerUid: 'bob',
      viewerFollowingIds: [],
    }),
    false
  );

  assert.equal(
    canViewUserContent({
      targetUser: { uid: 'alice', profileVisibility: 'followers' },
      viewerUid: 'bob',
      viewerFollowingIds: ['alice'],
    }),
    true
  );

  assert.equal(
    canViewUserContent({
      targetUser: { uid: 'alice', profileVisibility: 'followers' },
      viewerUid: 'alice',
      viewerFollowingIds: [],
    }),
    true
  );
});

test('canMessageUser enforces People-you-follow messaging while preserving existing threads', () => {
  assert.equal(
    canMessageUser({
      targetUser: { uid: 'alice', messagePrivacy: 'everyone' },
      viewerUid: 'bob',
      viewerFollowerIds: [],
    }),
    true
  );

  // Alice only allows messages from people Alice follows (i.e. Alice is in Bob's follower list)
  assert.equal(
    canMessageUser({
      targetUser: { uid: 'alice', messagePrivacy: 'following' },
      viewerUid: 'bob',
      viewerFollowerIds: [],
    }),
    false
  );

  assert.equal(
    canMessageUser({
      targetUser: { uid: 'alice', messagePrivacy: 'following' },
      viewerUid: 'bob',
      viewerFollowerIds: ['alice'],
    }),
    true
  );

  // Existing direct chats stay accessible
  assert.equal(
    canMessageUser({
      targetUser: { uid: 'alice', messagePrivacy: 'following' },
      viewerUid: 'bob',
      viewerFollowerIds: [],
      hasExistingThread: true,
    }),
    true
  );
});

test('filterVisiblePostsForViewer and filterVisibleStoryGroupsForViewer hide private personal authors only', () => {
  const hidden = buildHiddenPrivateAuthorIds({
    users: [
      { uid: 'alice', profileVisibility: 'followers' },
      { uid: 'carol', profileVisibility: 'followers' },
      { uid: 'dave', profileVisibility: 'public' },
      { uid: 'bob', profileVisibility: 'followers' },
    ],
    viewerUid: 'bob',
    viewerFollowingIds: ['carol'],
  });

  assert.equal(hidden.has('alice'), true);
  assert.equal(hidden.has('carol'), false);
  assert.equal(hidden.has('dave'), false);
  assert.equal(hidden.has('bob'), false);

  const posts = [
    { id: 'p1', authorId: 'alice', authorType: 'personal' } as Post,
    { id: 'p2', authorId: 'alice', authorType: 'business' } as Post,
    { id: 'p3', authorId: 'carol', authorType: 'personal' } as Post,
    { id: 'p4', authorId: 'dave', authorType: 'personal' } as Post,
  ];
  assert.deepEqual(
    filterVisiblePostsForViewer(posts, hidden).map((p) => p.id),
    ['p2', 'p3', 'p4']
  );

  const stories = [
    { authorId: 'alice', authorType: 'personal' } as StoryGroup,
    { authorId: 'alice', authorType: 'business' } as StoryGroup,
    { authorId: 'carol', authorType: 'personal' } as StoryGroup,
  ];
  assert.deepEqual(
    filterVisibleStoryGroupsForViewer(stories, hidden).map(
      (g) => `${g.authorId}:${g.authorType}`
    ),
    ['alice:business', 'carol:personal']
  );
});
