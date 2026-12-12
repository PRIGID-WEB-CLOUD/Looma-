import type { Post, StoryGroup, UserProfile } from '../types/social';

export function canViewUserContent(params: {
  targetUser: Pick<UserProfile, 'uid' | 'profileVisibility'>;
  viewerUid: string;
  viewerFollowingIds: readonly string[];
}): boolean {
  const { targetUser, viewerUid, viewerFollowingIds } = params;
  if (!targetUser.uid) return true;
  if (viewerUid && targetUser.uid === viewerUid) return true;
  if (targetUser.profileVisibility !== 'followers') return true;
  return viewerFollowingIds.includes(targetUser.uid);
}

export function canMessageUser(params: {
  targetUser: Pick<UserProfile, 'uid' | 'messagePrivacy'>;
  viewerUid: string;
  viewerFollowerIds: readonly string[];
  hasExistingThread?: boolean;
}): boolean {
  const { targetUser, viewerUid, viewerFollowerIds, hasExistingThread } = params;
  if (!targetUser.uid) return false;
  if (viewerUid && targetUser.uid === viewerUid) return false;
  if (hasExistingThread) return true;
  if (targetUser.messagePrivacy !== 'following') return true;
  // "People you follow" means the recipient follows the sender,
  // which from the sender's perspective means recipient.uid is in viewerFollowerIds.
  return viewerFollowerIds.includes(targetUser.uid);
}

export function buildHiddenPrivateAuthorIds(params: {
  users: ReadonlyArray<Pick<UserProfile, 'uid' | 'profileVisibility'>>;
  viewerUid: string;
  viewerFollowingIds: readonly string[];
}): Set<string> {
  const hidden = new Set<string>();
  const followingSet = new Set(params.viewerFollowingIds);
  for (const user of params.users) {
    if (!user.uid || user.uid === params.viewerUid) continue;
    if (user.profileVisibility === 'followers' && !followingSet.has(user.uid)) {
      hidden.add(user.uid);
    }
  }
  return hidden;
}

export function filterVisiblePostsForViewer(
  posts: readonly Post[],
  hiddenPrivateAuthorIds: ReadonlySet<string>
): Post[] {
  if (hiddenPrivateAuthorIds.size === 0) return posts as Post[];
  return posts.filter((post) => {
    if (post.authorType === 'business') return true;
    return !hiddenPrivateAuthorIds.has(post.authorId);
  });
}

export function filterVisibleStoryGroupsForViewer(
  storyGroups: readonly StoryGroup[],
  hiddenPrivateAuthorIds: ReadonlySet<string>
): StoryGroup[] {
  if (hiddenPrivateAuthorIds.size === 0) return storyGroups as StoryGroup[];
  return storyGroups.filter((group) => {
    if (group.authorType === 'business') return true;
    return !hiddenPrivateAuthorIds.has(group.authorId);
  });
}
