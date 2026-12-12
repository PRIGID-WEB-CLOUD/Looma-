import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ArrowLeft, MapPin, Settings } from 'lucide-react';
import type { ConnectionsTab, UserProfile } from '../types/social';
import {
  getMeaningfulTopics,
  getProfileStatItems,
  getProfileTabs,
  isMeaningfulLocation,
  shouldShowStickyProfileHeader,
} from '../utils/screensRefactorLogic';
import { Avatar } from './Avatar';
import { RichText } from './RichText';
import { VerifiedBadge } from './VerifiedBadge';

export type ProfileSubTab = 'posts' | 'media' | 'saved';

interface ProfileHeaderSectionProps {
  profile: UserProfile;
  isOwner: boolean;
  loadingBio?: boolean;
  isFollowing?: boolean;
  postsCount: number;
  followersCount: number;
  followingCount: number;
  mutualCount?: number;
  activeTab: ProfileSubTab;
  onSelectTab: (tab: ProfileSubTab) => void;
  onOpenConnections: (tab: ConnectionsTab) => void;
  onEditProfile?: () => void;
  onOpenSettings?: () => void;
  onBack?: () => void;
  backAriaLabel?: string;
  onToggleFollow?: () => void;
  onMessage?: () => void;
  onSelectHashtag?: (tag: string) => void;
  onMentionClick?: (handle: string) => void;
  headerRightExtraSlot?: ReactNode;
  subMetaSlot?: ReactNode;
  profileSwitcherSlot?: ReactNode;
  disableConnections?: boolean;
  hideTabs?: boolean;
  messageDisabledReason?: string | null;
}

export function ProfileHeaderSection({
  profile,
  isOwner,
  loadingBio = false,
  isFollowing = false,
  postsCount,
  followersCount,
  followingCount,
  mutualCount,
  activeTab,
  onSelectTab,
  onOpenConnections,
  onEditProfile,
  onOpenSettings,
  onBack,
  backAriaLabel = 'Go back',
  onToggleFollow,
  onMessage,
  onSelectHashtag,
  onMentionClick,
  headerRightExtraSlot,
  subMetaSlot,
  profileSwitcherSlot,
  disableConnections = false,
  hideTabs = false,
  messageDisabledReason = null,
}: ProfileHeaderSectionProps) {
  const [bioExpanded, setBioExpanded] = useState(false);
  const [bioCanExpand, setBioCanExpand] = useState(false);
  const [showStickyHeader, setShowStickyHeader] = useState(false);

  const bioContentRef = useRef<HTMLDivElement | null>(null);
  const identityAreaRef = useRef<HTMLDivElement | null>(null);
  const stickyBarRef = useRef<HTMLElement | null>(null);

  const cleanBio = (profile.bio || '').trim();
  const meaningfulLocation = isMeaningfulLocation(profile.location)
    ? profile.location.trim()
    : '';
  const meaningfulTopics = useMemo(
    () => getMeaningfulTopics(profile.interests),
    [profile.interests]
  );

  const statItems = useMemo(
    () =>
      getProfileStatItems({
        postsCount,
        followersCount,
        followingCount,
        mutualCount,
      }),
    [postsCount, followersCount, followingCount, mutualCount]
  );

  const tabs = useMemo(() => getProfileTabs(isOwner), [isOwner]);

  // Reset bio expansion when switching to a different user profile
  useEffect(() => {
    setBioExpanded(false);
    setBioCanExpand(false);
  }, [profile.uid, cleanBio]);

  // Measure whether bio overflows 3 lines so "more" toggle appears only when needed
  const measureBioOverflow = useCallback(() => {
    const el = bioContentRef.current;
    if (!el || !cleanBio) {
      setBioCanExpand(false);
      return;
    }
    if (bioExpanded) {
      setBioCanExpand(true);
      return;
    }
    setBioCanExpand(el.scrollHeight > el.clientHeight + 2);
  }, [cleanBio, bioExpanded]);

  useLayoutEffect(() => {
    measureBioOverflow();
  }, [measureBioOverflow]);

  useEffect(() => {
    const el = bioContentRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      measureBioOverflow();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [measureBioOverflow]);

  // Reveal compact sticky header once scrolled past the profile identity header
  useEffect(() => {
    const updateStickyState = () => {
      const identityEl = identityAreaRef.current;
      if (!identityEl) return;
      const stickyHeight = stickyBarRef.current?.getBoundingClientRect().height || 52;
      const rect = identityEl.getBoundingClientRect();
      setShowStickyHeader(shouldShowStickyProfileHeader(rect.bottom, stickyHeight));
    };

    updateStickyState();
    window.addEventListener('scroll', updateStickyState, { passive: true });
    window.addEventListener('resize', updateStickyState, { passive: true });

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined' && identityAreaRef.current) {
      observer = new IntersectionObserver(
        () => {
          updateStickyState();
        },
        { threshold: [0, 0.05, 0.25, 1] }
      );
      observer.observe(identityAreaRef.current);
    }

    return () => {
      window.removeEventListener('scroll', updateStickyState);
      window.removeEventListener('resize', updateStickyState);
      observer?.disconnect();
    };
  }, [profile.uid]);

  return (
    <>
      {/* Unified Screen Top Bar & Compact Sticky Header */}
      <header
        ref={stickyBarRef}
        data-testid="profile-sticky-header"
        data-compact-visible={showStickyHeader ? 'true' : 'false'}
        className={`sticky top-0 z-30 looma-safe-top bg-white/95 dark:bg-slate-950/95 backdrop-blur-md transition-[border-color] duration-200 ${
          showStickyHeader
            ? 'border-b border-slate-200/80 dark:border-slate-800'
            : 'border-b border-transparent'
        }`}
      >
        <div className="h-[52px] px-3 sm:px-4 flex items-center justify-between gap-2">
          {/* Left: Back arrow (for non-owner) + Compact sticky identity on scroll */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {!isOwner && onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label={backAriaLabel}
                data-testid="profile-back-button"
                className="w-11 h-11 -ml-2 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </button>
            )}

            <div
              data-testid="profile-compact-identity"
              aria-hidden={!showStickyHeader}
              className={`flex items-center gap-2.5 min-w-0 transition-all duration-200 ${
                showStickyHeader
                  ? 'opacity-100 translate-y-0'
                  : 'opacity-0 -translate-y-1 pointer-events-none select-none'
              }`}
            >
              <Avatar
                src={profile.avatarUrl}
                name={profile.displayName}
                size="sm"
              />
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1 min-w-0">
                <span className="truncate">{profile.displayName}</span>
                {profile.isVerified && <VerifiedBadge size={14} />}
              </span>
            </div>
          </div>

          {/* Right: Compact sticky Follow/Edit CTA on scroll + Settings gear / overflow */}
          <div className="flex items-center gap-1.5 shrink-0">
            {showStickyHeader && isOwner && onEditProfile && (
              <button
                type="button"
                onClick={onEditProfile}
                data-testid="profile-sticky-edit-button"
                className="min-h-[34px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Edit profile
              </button>
            )}

            {showStickyHeader && !isOwner && onToggleFollow && (
              <button
                type="button"
                aria-pressed={isFollowing}
                onClick={onToggleFollow}
                data-testid="profile-sticky-follow-button"
                className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isFollowing
                    ? 'border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700'
                    : 'bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white'
                }`}
              >
                {isFollowing ? 'Following' : 'Follow'}
              </button>
            )}

            {isOwner && onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Profile settings"
                data-testid="profile-settings-gear"
                className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <Settings className="w-5 h-5" aria-hidden="true" />
              </button>
            )}

            {!isOwner && headerRightExtraSlot}
          </div>
        </div>
      </header>

      {/* Flat Profile Header Content (no card wrapper) */}
      <div
        data-testid="profile-header"
        className="bg-white dark:bg-slate-950 px-4 pt-2 pb-5"
      >
        <div className="flex flex-col items-center text-center">
          <div
            ref={identityAreaRef}
            className="flex flex-col items-center text-center max-w-full"
          >
            <Avatar
              src={profile.avatarUrl}
              name={profile.displayName}
              size="2xl"
            />

            <h1 className="mt-3 font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center justify-center gap-1.5 max-w-full">
              <span className="truncate">{profile.displayName}</span>
              {profile.isVerified && <VerifiedBadge size={16} />}
            </h1>

            {/* @handle and optional meaningful location on one line */}
            <p
              data-testid="profile-handle-location"
              className="mt-0.5 text-sm text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1.5 max-w-full flex-nowrap"
            >
              <span className="shrink-0">@{profile.handle}</span>
              {meaningfulLocation && (
                <>
                  <span aria-hidden="true" className="shrink-0">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 min-w-0 truncate">
                    <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{meaningfulLocation}</span>
                  </span>
                </>
              )}
            </p>
          </div>

          {subMetaSlot}

          {/* Bio limited to 3 lines with "more" toggle */}
          {loadingBio ? (
            <div className="space-y-2 mt-3 w-full max-w-xs animate-pulse">
              <div className="h-3.5 w-3/4 mx-auto rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3.5 w-1/2 mx-auto rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ) : (
            cleanBio && (
              <div className="mt-3 w-full max-w-md mx-auto">
                <div
                  ref={bioContentRef}
                  data-testid="profile-bio-text"
                  className={`text-sm text-slate-700 dark:text-slate-300 leading-relaxed text-center ${
                    bioExpanded ? '' : 'line-clamp-3'
                  }`}
                >
                  <RichText
                    text={cleanBio}
                    onHashtagClick={onSelectHashtag}
                    onMentionClick={onMentionClick}
                  />
                </div>
                {bioCanExpand && (
                  <button
                    type="button"
                    aria-expanded={bioExpanded}
                    data-testid="profile-bio-toggle"
                    onClick={() => setBioExpanded((prev) => !prev)}
                    className="mt-1 px-2 py-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    {bioExpanded ? 'less' : 'more'}
                  </button>
                )}
              </div>
            )
          )}

          {/* Topics line only when user has set meaningful topics */}
          {!loadingBio && meaningfulTopics.length > 0 && (
            <p
              data-testid="profile-topics"
              className="mt-2.5 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed"
            >
              {meaningfulTopics.join(' · ')}
            </p>
          )}

          {/* Primary Actions */}
          <div className="mt-4 w-full max-w-xs mx-auto flex items-center justify-center gap-2.5">
            {isOwner ? (
              <>
                {onEditProfile && (
                  <button
                    type="button"
                    onClick={onEditProfile}
                    data-testid="profile-edit-button"
                    className="flex-1 min-h-[44px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Edit profile
                  </button>
                )}
                {profileSwitcherSlot}
              </>
            ) : (
              <>
                {onToggleFollow && (
                  <button
                    type="button"
                    aria-pressed={isFollowing}
                    onClick={onToggleFollow}
                    data-testid="profile-follow-button"
                    className={`flex-1 min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      isFollowing
                        ? 'border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700'
                        : 'bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white'
                    }`}
                  >
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>
                )}
                {onMessage && (
                  <button
                    type="button"
                    disabled={Boolean(messageDisabledReason)}
                    onClick={messageDisabledReason ? undefined : onMessage}
                    title={messageDisabledReason || undefined}
                    data-testid="profile-message-button"
                    className={`flex-1 min-h-[44px] px-4 rounded-xl border text-sm font-semibold transition-colors whitespace-nowrap ${
                      messageDisabledReason
                        ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white cursor-pointer'
                    }`}
                  >
                    Message
                  </button>
                )}
              </>
            )}
          </div>

          {!isOwner && messageDisabledReason && (
            <p
              data-testid="profile-message-disabled-note"
              className="mt-2 text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto"
            >
              {messageDisabledReason}
            </p>
          )}
        </div>

        {/* Single-Row Stats: Posts, Followers, Following, Mutual */}
        <div
          data-testid="profile-stats-row"
          className={`mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 grid ${
            statItems.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
          } gap-1 tabular-nums`}
        >
          {statItems.map((item) => {
            if (!item.connectionsTab || disableConnections) {
              return (
                <div
                  key={item.id}
                  data-testid={`profile-stat-${item.id}`}
                  className="min-h-[48px] flex flex-col items-center justify-center px-1"
                >
                  <span className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                    {item.count}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                    {item.label}
                  </span>
                </div>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                data-testid={`profile-stat-${item.id}`}
                onClick={() => onOpenConnections(item.connectionsTab!)}
                aria-label={`${item.count} ${item.label}`}
                className="min-h-[48px] flex flex-col items-center justify-center px-1 rounded-xl hover:bg-slate-100/80 dark:hover:bg-slate-900 transition-colors cursor-pointer"
              >
                <span className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                  {item.count}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Full-Width Tab Row: Posts, Media, (Saved for owner only) — no counts */}
      {!hideTabs && (
        <div
          role="tablist"
          aria-label="Profile content tabs"
          data-testid="profile-tabs"
          className={`w-full bg-white dark:bg-slate-950 border-y border-slate-200/80 dark:border-slate-800 grid ${
            tabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          {tabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                data-testid={`profile-tab-${tab.id}`}
                onClick={() => onSelectTab(tab.id)}
                className={`min-h-[44px] px-3 flex items-center justify-center text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  selected
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <span className="relative h-full min-h-[44px] inline-flex items-center px-1">
                  <span>{tab.label}</span>
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-blue-600 dark:bg-blue-400"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
