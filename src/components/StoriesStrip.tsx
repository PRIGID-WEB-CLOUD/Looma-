import { Plus } from 'lucide-react';
import type { BusinessProfile } from '../types/business';
import type { StoryGroup, UserProfile } from '../types/social';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface StoriesStripProps {
  profile: UserProfile;
  activeBusinessProfile?: BusinessProfile | null;
  storyGroups: StoryGroup[];
  onOpenStory: (group: StoryGroup) => void;
  onOpenAddStory: () => void;
}

export function StoriesStrip({
  profile,
  activeBusinessProfile = null,
  storyGroups,
  onOpenStory,
  onOpenAddStory,
}: StoriesStripProps) {
  const activeOwnerId = activeBusinessProfile
    ? activeBusinessProfile.id
    : profile.uid;
  const myGroup =
    storyGroups.find((g) => g.authorId === activeOwnerId) || null;
  const otherGroups = storyGroups.filter((g) => g.authorId !== activeOwnerId);
  const myAvatar = activeBusinessProfile
    ? activeBusinessProfile.logoUrl
    : profile.avatarUrl;
  const myName = activeBusinessProfile
    ? activeBusinessProfile.displayName
    : profile.displayName;

  return (
    <section
      aria-label="Stories"
      className="bg-white dark:bg-slate-950 md:dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800/80 md:rounded-2xl md:border md:px-4 py-3"
    >
      {activeBusinessProfile && (
        <div className="px-4 md:px-0 mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            Stories · {activeBusinessProfile.displayName}
          </span>
        </div>
      )}

      <div className="relative">
        <div className="flex items-start gap-3 overflow-x-auto px-4 md:px-0 py-1 pr-8 md:pr-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {myGroup ? (
            <>
              <button
                type="button"
                onClick={() => onOpenStory(myGroup)}
                aria-label={`View your story (${myGroup.items.length} frames)`}
                className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <div
                  className={`p-0.5 ${
                    activeBusinessProfile ? 'rounded-2xl' : 'rounded-full'
                  } ${
                    myGroup.hasUnviewed
                      ? 'ring-2 ring-blue-600 dark:ring-blue-400'
                      : 'ring-1 ring-slate-300 dark:ring-slate-700'
                  }`}
                >
                  <Avatar
                    src={myAvatar}
                    name={myName}
                    size="lg"
                    shape={activeBusinessProfile ? 'business' : 'circle'}
                  />
                </div>
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate max-w-full">
                  {activeBusinessProfile ? 'Brand' : 'Your story'}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenAddStory}
                aria-label={
                  activeBusinessProfile
                    ? `Add story as ${activeBusinessProfile.displayName}`
                    : 'Add story'
                }
                className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <div className="p-0.5">
                  <div
                    className={`w-14 h-14 ${
                      activeBusinessProfile ? 'rounded-2xl' : 'rounded-full'
                    } border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 group-hover:border-blue-500 dark:group-hover:border-blue-400 text-slate-600 dark:text-slate-300 group-hover:text-blue-600 dark:group-hover:text-blue-400 flex items-center justify-center transition-colors`}
                  >
                    <Plus className="w-5 h-5" aria-hidden="true" />
                  </div>
                </div>
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate max-w-full">
                  Add story
                </span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenAddStory}
              aria-label={
                activeBusinessProfile
                  ? `Add story for ${activeBusinessProfile.displayName}`
                  : 'Add your story'
              }
              className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <div className="relative p-0.5">
                <Avatar
                  src={myAvatar}
                  name={myName}
                  size="lg"
                  shape={activeBusinessProfile ? 'business' : 'circle'}
                />
                <span className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-blue-600 text-white ring-2 ring-white dark:ring-slate-950 md:dark:ring-slate-900 flex items-center justify-center">
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </div>
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate max-w-full">
                Add story
              </span>
            </button>
          )}

          {otherGroups.map((group) => {
            const isBiz = group.authorType === 'business';
            const shortLabel = isBiz
              ? group.authorName
              : group.authorName.split(' ')[0] || group.authorName;
            return (
              <button
                key={group.authorId}
                type="button"
                onClick={() => onOpenStory(group)}
                aria-label={`View ${group.authorName}'s story`}
                className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <div
                  className={`p-0.5 ${isBiz ? 'rounded-2xl' : 'rounded-full'} ${
                    group.hasUnviewed
                      ? 'ring-2 ring-blue-600 dark:ring-blue-400'
                      : 'ring-1 ring-slate-300 dark:ring-slate-700 opacity-85'
                  }`}
                >
                  <Avatar
                    src={group.authorAvatar}
                    name={group.authorName}
                    size="lg"
                    shape={isBiz ? 'business' : 'circle'}
                  />
                </div>
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate max-w-full inline-flex items-center gap-0.5">
                  <span className="truncate">{shortLabel}</span>
                  {group.authorVerified && <VerifiedBadge size={11} />}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right-edge scroll fade */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white via-white/80 to-transparent dark:from-slate-950 dark:via-slate-950/80 md:dark:from-slate-900 md:dark:via-slate-900/80"
        />
      </div>
    </section>
  );
}
