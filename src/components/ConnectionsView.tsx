import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  MessageSquare,
  MoreVertical,
  Search,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import type { ConnectionsTab, UserProfile } from '../types/social';
import {
  filterConnectionsPeople,
  getConnectionPrimaryAction,
  getConnectionsEmptyState,
  isMeaningfulLocation,
} from '../utils/screensRefactorLogic';
import { Avatar } from './Avatar';
import { PullToRefreshIndicator, usePullToRefresh } from './PullToRefresh';
import { VerifiedBadge } from './VerifiedBadge';

interface ConnectionsViewProps {
  initialTab?: ConnectionsTab;
  targetUser?: UserProfile | null;
  currentUserId: string;
  followers: UserProfile[];
  following: UserProfile[];
  friends: UserProfile[];
  followerIds: string[];
  followedUserIds: string[];
  blockedUserIds?: string[];
  onBack: () => void;
  onToggleFollow: (uid: string) => void;
  onRemoveFollower?: (uid: string) => Promise<void> | void;
  onBlockUser?: (uid: string) => Promise<void> | void;
  onMessage: (user: UserProfile) => void;
  onOpenPublicProfile: (user: UserProfile) => void;
  onRefresh?: () => Promise<void> | void;
}

type PendingConfirmAction =
  | { kind: 'unfollow'; person: UserProfile }
  | { kind: 'remove_follower'; person: UserProfile }
  | { kind: 'block'; person: UserProfile };

export function ConnectionsView({
  initialTab = 'followers',
  targetUser = null,
  currentUserId,
  followers,
  following,
  friends,
  followerIds,
  followedUserIds,
  blockedUserIds = [],
  onBack,
  onToggleFollow,
  onRemoveFollower,
  onBlockUser,
  onMessage,
  onOpenPublicProfile,
  onRefresh,
}: ConnectionsViewProps) {
  const [activeTab, setActiveTab] = useState<ConnectionsTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [openMenuUid, setOpenMenuUid] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<PendingConfirmAction | null>(
    null
  );
  const [actionBusy, setActionBusy] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pullState = usePullToRefresh({
    mode: 'container',
    containerRef: scrollContainerRef,
    onRefresh,
  });

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, targetUser?.uid]);

  useEffect(() => {
    if (!openMenuUid) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-connections-menu-root="true"]')) return;
      setOpenMenuUid(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuUid(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuUid]);

  const isViewingOther = Boolean(targetUser && targetUser.uid !== currentUserId);
  const blockedSet = useMemo(() => new Set(blockedUserIds), [blockedUserIds]);

  const visibleFollowers = useMemo(
    () => followers.filter((u) => !blockedSet.has(u.uid)),
    [followers, blockedSet]
  );
  const visibleFollowing = useMemo(
    () => following.filter((u) => !blockedSet.has(u.uid)),
    [following, blockedSet]
  );
  const visibleMutual = useMemo(
    () => friends.filter((u) => !blockedSet.has(u.uid)),
    [friends, blockedSet]
  );

  const tabItems: { id: ConnectionsTab; label: string; count: number }[] = [
    { id: 'followers', label: 'Followers', count: visibleFollowers.length },
    { id: 'following', label: 'Following', count: visibleFollowing.length },
    { id: 'friends', label: 'Mutual', count: visibleMutual.length },
  ];

  const sourceList =
    activeTab === 'followers'
      ? visibleFollowers
      : activeTab === 'following'
        ? visibleFollowing
        : visibleMutual;

  const filteredUsers = useMemo(
    () => filterConnectionsPeople(sourceList, searchQuery, blockedUserIds),
    [sourceList, searchQuery, blockedUserIds]
  );

  const emptyMessage = getConnectionsEmptyState({
    tab: activeTab,
    searchQuery,
    isViewingOther,
    targetDisplayName: targetUser?.displayName,
  });

  const handleConfirm = async () => {
    if (!confirmAction || actionBusy) return;
    setActionBusy(true);
    try {
      if (confirmAction.kind === 'unfollow') {
        onToggleFollow(confirmAction.person.uid);
      } else if (confirmAction.kind === 'remove_follower') {
        await onRemoveFollower?.(confirmAction.person.uid);
      } else if (confirmAction.kind === 'block') {
        await onBlockUser?.(confirmAction.person.uid);
      }
      setConfirmAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <section
      aria-label="Connections"
      data-testid="connections-screen"
      className="w-full flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-950"
    >
      {/* Single Header: back arrow + "Connections", tabs, and single "Search people" bar */}
      <header
        data-testid="connections-screen-header"
        className="looma-safe-top shrink-0 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 z-20"
      >
        <div className="max-w-2xl mx-auto w-full">
          <div className="h-14 px-2 sm:px-4 flex items-center gap-1.5">
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              data-testid="connections-back-button"
              className="w-10 h-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <h1 className="text-base font-bold text-slate-900 dark:text-white truncate">
              Connections
            </h1>
          </div>

          {/* Three Tabs: Followers | Following | Mutual */}
          <div
            role="tablist"
            aria-label="Connection categories"
            className="grid grid-cols-3 border-t border-slate-100 dark:border-slate-800/80"
          >
            {tabItems.map((item) => {
              const selected = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`connections-tab-${item.id}`}
                  onClick={() => {
                    setOpenMenuUid(null);
                    setActiveTab(item.id);
                  }}
                  className={`relative min-h-[44px] px-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums flex items-center justify-center ${
                    selected
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <span>
                    {item.label} ({item.count})
                  </span>
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-blue-600 dark:bg-blue-400"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Single Search Field Below Tabs */}
          <div className="px-3 sm:px-4 py-2.5 border-t border-slate-100 dark:border-slate-800/80">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="connections-search"
                data-testid="connections-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search people"
                aria-label="Search people"
                className="w-full h-10 pl-9 pr-9 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-950 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Scrollable Flat Connections List */}
      <div
        ref={scrollContainerRef}
        data-testid="connections-scroll-container"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain"
      >
        <PullToRefreshIndicator state={pullState} className="!border-0" />
        <div className="max-w-2xl mx-auto w-full pb-4">
          {filteredUsers.length === 0 ? (
            <div
              data-testid="connections-empty-state"
              className="px-6 py-16 text-center space-y-3"
            >
              <Users
                className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                {emptyMessage}
              </p>
              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="min-h-[38px] px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <ul
              data-testid="connections-list"
              aria-label={`${activeTab} list`}
              className="divide-y divide-slate-200/80 dark:divide-slate-800"
            >
              {filteredUsers.map((person) => {
                const isSelf = person.uid === currentUserId;
                const isFollowing = followedUserIds.includes(person.uid);
                const isFollower = followerIds.includes(person.uid);
                const primaryAction = getConnectionPrimaryAction({
                  isFollowing,
                  isFollower,
                });
                const meaningfulLocation = isMeaningfulLocation(person.location)
                  ? person.location.trim()
                  : '';
                const bioText = (person.bio || '').trim();
                const menuOpen = openMenuUid === person.uid;

                return (
                  <li
                    key={person.uid}
                    data-testid="connection-row"
                    onClick={(e) => {
                      const target = e.target as HTMLElement | null;
                      if (
                        target?.closest(
                          'button, [role="menu"], [data-connections-menu-root="true"]'
                        )
                      ) {
                        return;
                      }
                      onOpenPublicProfile(person);
                    }}
                    className="px-3 sm:px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-900/50 transition-colors cursor-pointer"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenPublicProfile(person)}
                      className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      <Avatar
                        src={person.avatarUrl}
                        name={person.displayName}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                            {person.displayName}
                          </span>
                          {person.isVerified && <VerifiedBadge size={14} />}
                          {isSelf && (
                            <span className="text-xs font-normal text-slate-500 dark:text-slate-400 shrink-0">
                              (You)
                            </span>
                          )}
                        </div>
                        {(person.handle || person.accountType === 'business' || meaningfulLocation) && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {person.handle
                              ? `@${person.handle}`
                              : person.accountType === 'business'
                                ? 'Business'
                                : ''}
                            {meaningfulLocation
                              ? `${person.handle || person.accountType === 'business' ? ' · ' : ''}${meaningfulLocation}`
                              : ''}
                          </p>
                        )}
                        {bioText && (
                          <p
                            data-testid="connection-row-bio"
                            className="text-xs text-slate-600 dark:text-slate-300 mt-1 truncate"
                          >
                            {bioText}
                          </p>
                        )}
                      </div>
                    </button>

                    {!isSelf && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          aria-pressed={isFollowing}
                          data-testid={`connection-primary-action-${person.uid}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuUid(null);
                            if (primaryAction.requiresConfirm) {
                              setConfirmAction({ kind: 'unfollow', person });
                            } else {
                              onToggleFollow(person.uid);
                            }
                          }}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            isFollowing
                              ? 'border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700'
                              : 'bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white'
                          }`}
                        >
                          {primaryAction.label}
                        </button>

                        <div
                          className="relative"
                          data-connections-menu-root="true"
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuUid((prev) =>
                                prev === person.uid ? null : person.uid
                              );
                            }}
                            aria-label={`More options for ${person.displayName}`}
                            aria-expanded={menuOpen}
                            data-testid={`connection-menu-button-${person.uid}`}
                            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" aria-hidden="true" />
                          </button>

                          {menuOpen && (
                            <div
                              role="menu"
                              data-testid="connection-row-menu"
                              className="absolute right-0 top-9 z-30 w-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenuUid(null);
                                  onMessage(person);
                                }}
                                className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                              >
                                <MessageSquare
                                  className="w-3.5 h-3.5 text-slate-500"
                                  aria-hidden="true"
                                />
                                <span>Message</span>
                              </button>

                              {!isViewingOther && isFollower && onRemoveFollower && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenMenuUid(null);
                                    setConfirmAction({
                                      kind: 'remove_follower',
                                      person,
                                    });
                                  }}
                                  className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                                >
                                  <UserMinus
                                    className="w-3.5 h-3.5 text-slate-500"
                                    aria-hidden="true"
                                  />
                                  <span>Remove follower</span>
                                </button>
                              )}

                              {onBlockUser && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenMenuUid(null);
                                    setConfirmAction({
                                      kind: 'block',
                                      person,
                                    });
                                  }}
                                  className="w-full px-3.5 py-2 text-left text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Block</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Confirmation Dialog for Unfollow / Remove follower / Block */}
      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="connections-confirm-title"
          data-testid="connections-confirm-dialog"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xl">
            <div className="space-y-1.5">
              <h2
                id="connections-confirm-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                {confirmAction.kind === 'unfollow'
                  ? `Unfollow ${confirmAction.person.handle ? `@${confirmAction.person.handle}` : confirmAction.person.displayName}?`
                  : confirmAction.kind === 'remove_follower'
                    ? `Remove ${confirmAction.person.displayName}?`
                    : `Block ${confirmAction.person.handle ? `@${confirmAction.person.handle}` : confirmAction.person.displayName}?`}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {confirmAction.kind === 'unfollow'
                  ? 'You can follow them again anytime from their profile or Connections.'
                  : confirmAction.kind === 'remove_follower'
                    ? `${confirmAction.person.displayName} will be removed from your followers list.`
                    : 'They will be removed from your followers and following lists and hidden from your connections.'}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setConfirmAction(null)}
                className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                data-testid="connections-confirm-submit"
                onClick={() => void handleConfirm()}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-60 ${
                  confirmAction.kind === 'block'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {confirmAction.kind === 'unfollow'
                  ? 'Unfollow'
                  : confirmAction.kind === 'remove_follower'
                    ? 'Remove'
                    : 'Block'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
