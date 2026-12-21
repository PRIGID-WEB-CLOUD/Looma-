import { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Mic, Plus, X } from 'lucide-react';
import type { PodcastRoom } from '../types/social';
import {
  formatLiveListeningCount,
  mergeFeedLivePodcastRooms,
  resolveLiveRoomCardAction,
} from '../utils/podcastLogic';

interface LivePodcastStripProps {
  rooms: PodcastRoom[];
  viewerUid: string;
  activeRoomId?: string | null;
  myHostedLiveRoom?: PodcastRoom | null;
  onJoinRoom: (room: PodcastRoom) => void;
  onRejoinHostedRoom?: (room: PodcastRoom) => void;
  onOpenStartRoom: () => void;
  onOpenJoinPrivate: () => void;
}

export function LivePodcastStrip({
  rooms,
  viewerUid,
  activeRoomId = null,
  myHostedLiveRoom = null,
  onJoinRoom,
  onRejoinHostedRoom,
  onOpenStartRoom,
  onOpenJoinPrivate,
}: LivePodcastStripProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [seeAllOpen, setSeeAllOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);

  const displayRooms = useMemo(
    () => mergeFeedLivePodcastRooms(rooms, myHostedLiveRoom),
    [rooms, myHostedLiveRoom]
  );

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target) || menuBtnRef.current?.contains(target)) {
        return;
      }
      setMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!seeAllOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSeeAllOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [seeAllOpen]);

  // Hide the whole section when no rooms are live
  if (displayRooms.length === 0) return null;

  const hasMultipleRooms = displayRooms.length > 1;

  const handleRoomPress = (room: PodcastRoom) => {
    const isHost = Boolean(viewerUid && room.hostUid === viewerUid);
    if (isHost && activeRoomId !== room.id && onRejoinHostedRoom) {
      onRejoinHostedRoom(room);
      return;
    }
    onJoinRoom(room);
  };

  const renderRoomCard = (room: PodcastRoom, variant: 'strip' | 'list') => {
    const isHost = Boolean(viewerUid && room.hostUid === viewerUid);
    const actionLabel = resolveLiveRoomCardAction(room, viewerUid, activeRoomId);
    const listeningLabel = formatLiveListeningCount(room);

    const widthClass =
      variant === 'strip'
        ? hasMultipleRooms
          ? 'w-[85%] shrink-0 snap-start'
          : 'w-full'
        : 'w-full';

    const buttonStyleClass =
      actionLabel === 'Hosting'
        ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70'
        : actionLabel === 'Open'
          ? 'bg-blue-600 text-white hover:bg-blue-700'
          : 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200';

    return (
      <div
        key={room.id}
        data-testid={`live-podcast-card-${room.id}`}
        className={`${widthClass} min-h-[72px] h-[72px] rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
          actionLabel === 'Open'
            ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-200/90 dark:border-blue-800/80'
            : 'bg-slate-50/80 dark:bg-slate-950/80 border-slate-200/90 dark:border-slate-800'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setSeeAllOpen(false);
            handleRoomPress(room);
          }}
          aria-label={`${actionLabel} ${room.title}`}
          className="min-w-0 flex-1 text-left flex flex-col justify-center gap-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded-lg"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              aria-hidden="true"
              className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
            />
            {room.visibility === 'private' && (
              <Lock
                className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0"
                aria-label="Private room"
              />
            )}
            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {room.title}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 min-w-0">
            {room.topic && (
              <span className="truncate max-w-[110px]">{room.topic}</span>
            )}
            {room.topic && !isHost && room.hostName && (
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600 shrink-0">
                ·
              </span>
            )}
            {!isHost && room.hostName && (
              <span className="truncate max-w-[110px]">{room.hostName}</span>
            )}
            {(room.topic || (!isHost && room.hostName)) && (
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600 shrink-0">
                ·
              </span>
            )}
            <span className="tabular-nums whitespace-nowrap shrink-0">
              {listeningLabel}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSeeAllOpen(false);
            handleRoomPress(room);
          }}
          data-testid={`live-podcast-action-${room.id}`}
          className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${buttonStyleClass}`}
        >
          {actionLabel}
        </button>
      </div>
    );
  };

  return (
    <section
      aria-label="Live now"
      data-testid="live-podcast-strip"
      className="bg-white dark:bg-slate-950 md:dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800/80 md:rounded-2xl md:border md:px-4 py-2.5 space-y-2"
    >
      {/* Slim "Live now" Header */}
      <div className="pl-[max(1rem,var(--looma-safe-left,0px))] pr-[max(1rem,var(--looma-safe-right,0px))] md:px-0 flex items-center justify-between gap-2 relative">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full bg-rose-500 shrink-0 animate-pulse"
          />
          <h2 className="text-xs font-semibold text-slate-900 dark:text-white tracking-tight">
            Live now
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasMultipleRooms && (
            <button
              type="button"
              onClick={() => setSeeAllOpen(true)}
              data-testid="live-podcast-see-all"
              className="min-h-[30px] px-2 rounded-lg text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer whitespace-nowrap"
            >
              See all
            </button>
          )}

          <div className="relative">
            <button
              ref={menuBtnRef}
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              data-testid="live-podcast-add-menu-btn"
              aria-label="Start or join a live audio room"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="min-h-[30px] min-w-[30px] rounded-lg bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>

            {menuOpen && (
              <div
                ref={menuRef}
                role="menu"
                aria-label="Live room actions"
                data-testid="live-podcast-add-menu"
                className="absolute right-0 top-[calc(100%+0.375rem)] z-30 w-48 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 shadow-xl p-1.5 space-y-0.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  data-testid="live-podcast-menu-start"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenStartRoom();
                  }}
                  className="w-full min-h-[38px] px-2.5 rounded-lg text-left text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                  <span>Start a room</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="live-podcast-menu-join-private"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenJoinPrivate();
                  }}
                  className="w-full min-h-[38px] px-2.5 rounded-lg text-left text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                  <span>Join private room</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Compact Room Card(s) — full width when 1 room, 85% horizontal scroll when several */}
      {hasMultipleRooms ? (
        <div
          data-testid="live-podcast-scroll-row"
          className="flex items-center gap-2.5 overflow-x-auto snap-x snap-mandatory pl-[max(1rem,var(--looma-safe-left,0px))] pr-[max(1rem,var(--looma-safe-right,0px))] md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {displayRooms.map((room) => renderRoomCard(room, 'strip'))}
        </div>
      ) : (
        <div className="pl-[max(1rem,var(--looma-safe-left,0px))] pr-[max(1rem,var(--looma-safe-right,0px))] md:px-0">
          {renderRoomCard(displayRooms[0], 'strip')}
        </div>
      )}

      {/* "See all" Live Rooms Sheet */}
      {seeAllOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="All live audio rooms"
          data-testid="live-podcast-see-all-sheet"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSeeAllOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md max-h-[80dvh] rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden pb-[calc(1rem+var(--looma-safe-bottom,0px))]">
            <div className="px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"
                />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Live now
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSeeAllOpen(false)}
                aria-label="Close live rooms list"
                className="min-h-[36px] min-w-[36px] rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4.5 h-4.5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-2.5">
              {displayRooms.map((room) => renderRoomCard(room, 'list'))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
