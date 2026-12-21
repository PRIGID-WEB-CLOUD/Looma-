import { useState } from 'react';
import { ChevronUp, Mic, MicOff, PhoneOff, Radio, Volume2 } from 'lucide-react';
import type { PodcastParticipant, PodcastRoom } from '../types/social';
import { isStageRole } from '../utils/podcastLogic';
import { Avatar } from './Avatar';

interface PodcastMiniPlayerProps {
  room: PodcastRoom;
  myParticipant: PodcastParticipant | null;
  activeCount: number;
  speakingLabel?: string | null;
  audioNeedsUnlock?: boolean;
  hasBottomNav: boolean;
  onExpand: () => void;
  onUnlockAudio?: () => void;
  onToggleMute: () => void;
  onLeave: () => void;
}

export function PodcastMiniPlayer({
  room,
  myParticipant,
  activeCount,
  speakingLabel = null,
  audioNeedsUnlock = false,
  hasBottomNav,
  onExpand,
  onUnlockAudio,
  onToggleMute,
  onLeave,
}: PodcastMiniPlayerProps) {
  const [confirmEnd, setConfirmEnd] = useState(false);
  const onStage = isStageRole(myParticipant?.role);
  const isMuted = Boolean(myParticipant?.isMuted);
  const isHost = myParticipant?.role === 'host';
  const isSomeoneSpeaking = Boolean(speakingLabel);

  return (
    <aside
      aria-label="Live audio room mini-player"
      data-testid="podcast-mini-player"
      className={`fixed left-3 right-3 md:left-auto md:right-6 md:w-96 z-40 rounded-2xl bg-[#0B0F19]/95 text-white border border-white/12 shadow-2xl backdrop-blur-md px-3 py-2.5 flex items-center gap-2.5 ${
        hasBottomNav
          ? 'bottom-[calc(4rem+var(--looma-safe-bottom,0px))] md:bottom-6'
          : 'bottom-[calc(1rem+var(--looma-safe-bottom,0px))] md:bottom-6'
      }`}
    >
      <button
        type="button"
        onClick={onExpand}
        data-testid="podcast-mini-expand"
        aria-label={`Open live audio room ${room.title}`}
        className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 rounded-xl"
      >
        <div className="relative shrink-0">
          <Avatar src={room.hostAvatar} name={room.hostName} size="sm" />
          <span
            aria-hidden="true"
            className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-[#0B0F19] flex items-center justify-center ${
              isSomeoneSpeaking ? 'bg-emerald-400 animate-pulse' : 'bg-emerald-500'
            }`}
          >
            <Radio className="w-2 h-2 text-slate-950" />
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-white truncate">
            {room.title}
          </p>
          <p className="text-[11px] text-slate-400 truncate tabular-nums">
            {speakingLabel ? (
              <span className="text-emerald-300 font-medium">{speakingLabel}</span>
            ) : (
              <span>Live · {room.hostName}</span>
            )}{' '}
            · {Math.max(1, activeCount)} in room
          </p>
        </div>

        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
      </button>

      <div className="flex items-center gap-1.5 shrink-0">
        {audioNeedsUnlock && onUnlockAudio && (
          <button
            type="button"
            onClick={onUnlockAudio}
            aria-label="Enable live audio"
            className="min-h-[38px] px-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hear</span>
          </button>
        )}

        {onStage && (
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              isMuted
                ? 'bg-rose-600/25 text-rose-300 hover:bg-rose-600/35'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            }`}
          >
            {isMuted ? (
              <MicOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Mic className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}

        {isHost && confirmEnd ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setConfirmEnd(false);
                onLeave();
              }}
              className="min-h-[36px] px-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            >
              End room
            </button>
            <button
              type="button"
              onClick={() => setConfirmEnd(false)}
              className="min-h-[36px] px-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-medium cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (isHost) {
                setConfirmEnd(true);
              } else {
                onLeave();
              }
            }}
            data-testid="podcast-mini-leave"
            aria-label={isHost ? 'End live audio room' : 'Leave live audio room'}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </aside>
  );
}
