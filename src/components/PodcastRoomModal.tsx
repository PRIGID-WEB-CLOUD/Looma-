import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  Check,
  ChevronDown,
  Copy,
  Flag,
  Globe,
  Hand,
  Info,
  KeyRound,
  Lock,
  Mic,
  MicOff,
  MoreHorizontal,
  Pencil,
  Phone,
  PhoneOff,
  RotateCcw,
  Settings,
  Share2,
  Smile,
  UserPlus,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type {
  PodcastParticipant,
  PodcastReaction,
  PodcastReactionEmoji,
  PodcastRoom,
  ThemeMode,
} from '../types/social';
import type { PodcastAudioStatus } from '../hooks/usePodcastAudioEngine';
import type { PermissionResult } from '../utils/permissions';
import type { PodcastAudioRoute } from '../utils/podcastNativeAudio';
import { formatCallDuration } from '../utils/callsLogic';
import {
  buildPodcastInviteUrl,
  buildPublicPodcastRoomUrl,
  canEndPodcastRoom,
  canInviteToStage,
  canMoveToListeners,
  canMutePodcastSpeaker,
  formatPodcastInviteCode,
  isStageRole,
  PODCAST_REACTION_EMOJIS,
  PODCAST_TITLE_MAX_LENGTH,
  PODCAST_TOPIC_MAX_LENGTH,
  type PartitionedPodcastParticipants,
} from '../utils/podcastLogic';
import {
  REPORT_CATEGORY_OPTIONS,
  type ReportCategory,
} from '../../admin/adminLogic';
import { syncSystemBarsAndSafeArea } from '../utils/safeAreaInsets';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface PodcastRoomModalProps {
  room: PodcastRoom;
  selfUid: string;
  appTheme: ThemeMode;
  myParticipant: PodcastParticipant | null;
  partitioned: PartitionedPodcastParticipants;
  reactions: PodcastReaction[];
  speakingUids: string[];
  audioStatus: PodcastAudioStatus;
  audioError: string | null;
  micError: string | null;
  micPermissionStatus: PermissionResult | null;
  audioNeedsUnlock: boolean;
  audioOutputMode: PodcastAudioRoute;
  onToggleAudioOutputMode: () => void;
  onUnlockAudio: () => void;
  onRetryAudio: () => void;
  onRetryMic: () => void;
  onOpenMicSettings: () => Promise<boolean>;
  onRequestToSpeak: () => Promise<void>;
  onMinimize: () => void;
  onLeave: () => void;
  onEndRoom: () => void;
  onToggleMute: () => void;
  onInviteToStage: (participant: PodcastParticipant) => void;
  onDeclineHandRaise: (participant: PodcastParticipant) => void;
  onMoveToListeners: (participant: PodcastParticipant) => void;
  onMuteSpeaker: (participant: PodcastParticipant) => void;
  onUpdateRoomDetails: (input: { title: string; topic?: string }) => Promise<void>;
  onSendReaction: (emoji: PodcastReactionEmoji) => void;
  onReportRoom?: (
    room: PodcastRoom,
    category: ReportCategory,
    reason: string
  ) => Promise<void>;
}

export function PodcastRoomModal({
  room,
  selfUid,
  appTheme,
  myParticipant,
  partitioned,
  reactions,
  speakingUids,
  audioStatus,
  audioError,
  micError,
  micPermissionStatus,
  audioNeedsUnlock,
  audioOutputMode,
  onToggleAudioOutputMode,
  onUnlockAudio,
  onRetryAudio,
  onRetryMic,
  onOpenMicSettings,
  onRequestToSpeak,
  onMinimize,
  onLeave,
  onEndRoom,
  onToggleMute,
  onInviteToStage,
  onDeclineHandRaise,
  onMoveToListeners,
  onMuteSpeaker,
  onUpdateRoomDetails,
  onSendReaction,
  onReportRoom,
}: PodcastRoomModalProps) {
  const [elapsedSec, setElapsedSec] = useState(() =>
    Math.max(0, Math.floor((Date.now() - room.createdAtMs) / 1000))
  );
  const [reportingRoom, setReportingRoom] = useState(false);
  const [reportCategory, setReportCategory] = useState<ReportCategory>('harassment');
  const [reportReason, setReportReason] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportDone, setReportDone] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [selectedSpeaker, setSelectedSpeaker] = useState<PodcastParticipant | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [sharedRoom, setSharedRoom] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);
  const [editTitle, setEditTitle] = useState(room.title);
  const [editTopic, setEditTopic] = useState(room.topic);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingDetails, setSavingDetails] = useState(false);

  const reactionsPopoverRef = useRef<HTMLDivElement | null>(null);
  const reactionsButtonRef = useRef<HTMLButtonElement | null>(null);
  const onMinimizeRef = useRef(onMinimize);
  const pushedHistoryRef = useRef(false);
  const handledPopStateRef = useRef(false);

  useEffect(() => {
    onMinimizeRef.current = onMinimize;
  }, [onMinimize]);

  // Use light status bar icons on this dark Audio Room screen, restoring app theme on minimize/close
  useEffect(() => {
    void syncSystemBarsAndSafeArea('dark', '#07090F');
    return () => {
      const restoreBg = appTheme === 'dark' ? '#080C14' : '#F8F9FC';
      void syncSystemBarsAndSafeArea(appTheme, restoreBg);
    };
  }, [appTheme]);

  // Leaving the screen via Android hardware back or browser back minimizes into the mini-player
  useEffect(() => {
    if (typeof window === 'undefined') return;
    pushedHistoryRef.current = false;
    handledPopStateRef.current = false;
    try {
      window.history.pushState({ loomaPodcastRoomOpen: true }, '');
      pushedHistoryRef.current = true;
    } catch {
      pushedHistoryRef.current = false;
    }

    const handlePopState = () => {
      handledPopStateRef.current = true;
      onMinimizeRef.current();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (pushedHistoryRef.current && !handledPopStateRef.current) {
        try {
          if (
            window.history.state &&
            (window.history.state as { loomaPodcastRoomOpen?: boolean }).loomaPodcastRoomOpen
          ) {
            window.history.back();
          }
        } catch {
          // Ignore history cleanup errors
        }
      }
    };
  }, []);

  // Close reactions popover on outside pointer down or Escape key
  useEffect(() => {
    if (!reactionsOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        reactionsPopoverRef.current?.contains(target) ||
        reactionsButtonRef.current?.contains(target)
      ) {
        return;
      }
      setReactionsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setReactionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [reactionsOpen]);

  // Live timer
  useEffect(() => {
    setElapsedSec(Math.max(0, Math.floor((Date.now() - room.createdAtMs) / 1000)));
    const timer = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - room.createdAtMs) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [room.id, room.createdAtMs]);

  useEffect(() => {
    if (!editingDetails) {
      setEditTitle(room.title);
      setEditTopic(room.topic);
    }
  }, [room.title, room.topic, editingDetails]);

  // Keep selected speaker sheet synced with latest participant state
  const activeSelectedSpeaker = selectedSpeaker
    ? partitioned.stage.find((p) => p.uid === selectedSpeaker.uid) || null
    : null;

  const isHost = canEndPodcastRoom(selfUid, room);
  const onStage = isStageRole(myParticipant?.role);
  const isMicUnavailable =
    micPermissionStatus === 'denied' ||
    micPermissionStatus === 'blocked' ||
    Boolean(micError);
  const isMuted = Boolean(myParticipant?.isMuted) || isMicUnavailable;
  const handRaised = Boolean(myParticipant?.handRaised);
  const speakingSet = new Set(speakingUids);

  const latestReactionByUid = new Map<string, PodcastReaction>();
  for (const r of reactions) {
    latestReactionByUid.set(r.senderUid, r);
  }

  const handleCopyInviteCode = async () => {
    if (!room.inviteCode) return;
    const formatted = formatPodcastInviteCode(room.inviteCode);
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleShareRoom = async () => {
    if (typeof window === 'undefined') return;
    const isPrivate = room.visibility === 'private' && Boolean(room.inviteCode);
    const shareUrl = isPrivate
      ? buildPodcastInviteUrl(window.location.origin, room.inviteCode!)
      : buildPublicPodcastRoomUrl(window.location.origin, room.id);
    const formattedCode = isPrivate ? formatPodcastInviteCode(room.inviteCode!) : '';
    const shareText = isPrivate
      ? `Join my private live audio room "${room.title}" on Looma. Private room key: ${formattedCode}`
      : `Join "${room.title}" live on Looma`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: room.title,
          text: shareText,
          url: shareUrl,
        });
        setSharedRoom(true);
        window.setTimeout(() => setSharedRoom(false), 2200);
        return;
      } catch {
        // Fall through to clipboard copy if share sheet dismissed or unsupported
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      setSharedRoom(true);
      window.setTimeout(() => setSharedRoom(false), 2200);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSaveDetails = async (e: FormEvent) => {
    e.preventDefault();
    setEditError(null);
    setSavingDetails(true);
    try {
      await onUpdateRoomDetails({ title: editTitle, topic: editTopic });
      setEditingDetails(false);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Unable to update room details.'
      );
    } finally {
      setSavingDetails(false);
    }
  };

  const handleMicControlClick = () => {
    if (isMicUnavailable) {
      if (micPermissionStatus === 'blocked') {
        void onOpenMicSettings();
      } else {
        onRetryMic();
      }
      return;
    }
    onToggleMute();
  };

  const handleLeaveOrEndClick = () => {
    if (isHost) {
      setConfirmEndOpen(true);
    } else {
      onLeave();
    }
  };

  const statusLabel =
    audioStatus === 'connected'
      ? 'Live'
      : audioStatus === 'reconnecting'
        ? 'Reconnecting'
        : audioStatus === 'error'
          ? 'Audio error'
          : 'Live';

  const statusDotClass =
    audioStatus === 'reconnecting'
      ? 'bg-amber-400'
      : audioStatus === 'error'
        ? 'bg-rose-500'
        : 'bg-emerald-400';

  const statusTextClass =
    audioStatus === 'reconnecting'
      ? 'text-amber-300'
      : audioStatus === 'error'
        ? 'text-rose-400'
        : 'text-emerald-400';

  const totalInRoom = Math.max(1, partitioned.activeCount);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Live audio room: ${room.title}`}
      data-testid="podcast-room-modal"
      className="fixed inset-0 z-50 h-[100dvh] w-screen bg-[#07090F] text-white flex flex-col overflow-hidden looma-stage-enter"
    >
      {/* Subtle Studio Radial Accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(37,99,235,0.12),transparent_58%)]"
      />

      {/* Top Header with Safe-Area Top Padding */}
      <header className="relative z-20 pt-[calc(0.75rem+var(--looma-safe-top,0px))] pb-3 pl-[max(1rem,var(--looma-safe-left,0px))] pr-[max(1rem,var(--looma-safe-right,0px))] sm:px-6 border-b border-white/[0.08] flex items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onMinimize}
            data-testid="podcast-minimize-btn"
            aria-label="Collapse audio room to mini-player"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] flex items-center justify-center text-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <ChevronDown className="w-5 h-5" aria-hidden="true" />
          </button>

          <div className="min-w-0 flex-1">
            <h2 className="text-sm sm:text-base font-semibold text-white truncate">
              {room.title}
            </h2>
            <div className="flex items-center gap-1.5 text-xs text-slate-400 whitespace-nowrap">
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotClass}`}
              />
              <span className={`font-medium ${statusTextClass}`}>{statusLabel}</span>
              <span aria-hidden="true">·</span>
              <span
                data-testid="podcast-live-timer"
                className="tabular-nums font-mono text-slate-300"
              >
                {formatCallDuration(elapsedSec)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            data-testid="podcast-info-btn"
            aria-label="Room info"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] flex items-center justify-center text-slate-200 transition-colors cursor-pointer shrink-0"
          >
            <Info className="w-4.5 h-4.5" aria-hidden="true" />
          </button>

          {isHost ? (
            <button
              type="button"
              onClick={() => setConfirmEndOpen(true)}
              data-testid="podcast-end-room-btn"
              className="min-h-[40px] px-3.5 rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>End room</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onLeave}
              data-testid="podcast-leave-room-btn"
              className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.08] hover:bg-rose-600/90 border border-white/[0.1] hover:border-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Leave</span>
            </button>
          )}
        </div>
      </header>

      {/* Audio / Autoplay / Mic Unavailable Banners */}
      {(audioNeedsUnlock || audioError || isMicUnavailable) && (
        <div className="relative z-20 px-4 sm:px-6 pt-3 max-w-3xl mx-auto w-full space-y-2 shrink-0">
          {audioNeedsUnlock && (
            <div
              role="status"
              className="px-3.5 py-2.5 rounded-xl bg-blue-950/80 border border-blue-500/40 text-xs text-blue-100 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Volume2 className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
                <span>Tap once to enable live speaker audio on this device.</span>
              </div>
              <button
                type="button"
                onClick={onUnlockAudio}
                data-testid="podcast-unlock-audio-btn"
                className="min-h-[34px] px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer shrink-0 whitespace-nowrap"
              >
                Enable audio
              </button>
            </div>
          )}

          {audioError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-rose-950/75 border border-rose-500/35 text-xs text-rose-100 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                <span>{audioError}</span>
              </div>
              <button
                type="button"
                onClick={onRetryAudio}
                className="min-h-[32px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {isMicUnavailable && (
            <div
              role="alert"
              data-testid="podcast-mic-unavailable-banner"
              className="px-3.5 py-2.5 rounded-xl bg-amber-950/80 border border-amber-500/40 text-xs text-amber-100 flex items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2 min-w-0">
                <MicOff className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-semibold text-amber-200">Mic unavailable</p>
                  <p className="text-[11px] text-amber-100/85 mt-0.5 leading-snug">
                    {micPermissionStatus === 'blocked'
                      ? 'Microphone permission is blocked. Allow microphone access in Settings to speak.'
                      : micError || 'Microphone access is required to speak on stage.'}
                  </p>
                </div>
              </div>

              {micPermissionStatus === 'blocked' ? (
                <button
                  type="button"
                  onClick={() => {
                    void onOpenMicSettings();
                  }}
                  data-testid="podcast-open-settings-btn"
                  className="min-h-[34px] px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Open Settings</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRetryMic}
                  data-testid="podcast-retry-mic-btn"
                  className="min-h-[34px] px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Try again</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Scrollable Stage & Listeners */}
      <div className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5">
        <div className="max-w-2xl mx-auto space-y-6 pb-6">
          {/* Private Room Key Banner (visible directly on the Audio Room screen) */}
          {room.visibility === 'private' && room.inviteCode && (
            <div
              data-testid="podcast-room-private-key-banner"
              className="rounded-2xl bg-blue-950/45 border border-blue-400/25 px-3.5 py-2.5 flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-300 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-blue-200/80 leading-tight">
                    Private room key
                  </p>
                  <p
                    data-testid="podcast-room-private-key"
                    className="text-sm font-mono font-semibold text-white tracking-wider truncate"
                  >
                    {formatPodcastInviteCode(room.inviteCode)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void handleCopyInviteCode();
                  }}
                  data-testid="podcast-room-copy-key-btn"
                  className="min-h-[34px] px-3 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] border border-white/[0.1] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedCode ? 'Copied' : 'Copy key'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleShareRoom();
                  }}
                  data-testid="podcast-room-share-key-btn"
                  aria-label="Share private room key"
                  className="min-h-[34px] min-w-[34px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  {sharedRoom ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Stage: 3-column grid of speakers */}
          <section aria-label="Stage" className="space-y-3.5">
            <div
              data-testid="podcast-stage-grid"
              className="grid grid-cols-3 gap-x-3 gap-y-5"
            >
              {partitioned.stage.map((speaker) => {
                const isSelf = speaker.uid === selfUid;
                const speakerReaction = latestReactionByUid.get(speaker.uid);
                const canDemote = canMoveToListeners(selfUid, room, speaker);
                const canHostMute = canMutePodcastSpeaker(selfUid, room, speaker);
                const canManage = canHostMute || canDemote;
                const effectiveMuted =
                  speaker.isMuted || (isSelf && isMicUnavailable);
                const isSpeakingNow =
                  !effectiveMuted && speakingSet.has(speaker.uid);

                return (
                  <div
                    key={speaker.uid}
                    data-testid={`podcast-stage-${speaker.uid}`}
                    className="flex flex-col items-center text-center min-w-0"
                  >
                    <div className="relative">
                      <div
                        data-speaking={isSpeakingNow ? 'true' : 'false'}
                        className={`p-1 rounded-full transition-all duration-150 ${
                          isSpeakingNow
                            ? 'ring-[3px] ring-emerald-400 shadow-[0_0_22px_rgba(52,211,153,0.45)] scale-[1.03]'
                            : 'ring-1 ring-white/12'
                        }`}
                      >
                        <Avatar
                          src={speaker.avatarUrl}
                          name={speaker.displayName}
                          size="lg"
                        />
                      </div>

                      {effectiveMuted && (
                        <span
                          aria-label="Muted"
                          data-testid={`podcast-muted-badge-${speaker.uid}`}
                          className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#151B28] border-2 border-[#07090F] text-rose-400 flex items-center justify-center"
                        >
                          <MicOff className="w-3 h-3" aria-hidden="true" />
                        </span>
                      )}

                      {speakerReaction && (
                        <span
                          aria-hidden="true"
                          className="absolute -top-2 -left-2 text-lg leading-none select-none animate-bounce"
                        >
                          {speakerReaction.emoji}
                        </span>
                      )}

                      {canManage && (
                        <button
                          type="button"
                          onClick={() => setSelectedSpeaker(speaker)}
                          aria-label={`Manage ${speaker.displayName}`}
                          data-testid={`podcast-manage-speaker-${speaker.uid}`}
                          className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-[#182032] hover:bg-blue-600 border border-white/15 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    {/* Truncated Name with Ellipsis (never concatenated with "(You)") */}
                    <div className="mt-2 w-full min-w-0 flex items-center justify-center gap-1 px-1">
                      <span className="block truncate text-xs font-semibold text-white">
                        {speaker.displayName}
                      </span>
                      {speaker.isVerified && (
                        <span className="shrink-0">
                          <VerifiedBadge size={12} />
                        </span>
                      )}
                    </div>

                    {/* Separate small Host & You tags */}
                    {(speaker.role === 'host' || isSelf) && (
                      <div className="mt-1 flex items-center justify-center gap-1 flex-wrap">
                        {speaker.role === 'host' && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 text-[10px] font-semibold leading-none">
                            Host
                          </span>
                        )}
                        {isSelf && (
                          <span className="px-1.5 py-0.5 rounded bg-white/[0.12] text-slate-200 text-[10px] font-semibold leading-none">
                            You
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Host Raised-Hand Speaker Requests */}
          {isHost && partitioned.raisedHands.length > 0 && (
            <section
              aria-label="Requests to speak"
              data-testid="podcast-raised-hands-section"
              className="space-y-2.5 rounded-2xl bg-blue-950/30 border border-blue-500/25 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-blue-200 inline-flex items-center gap-1.5">
                  <Hand className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>Requests to speak</span>
                </h3>
              </div>

              <div className="space-y-2">
                {partitioned.raisedHands.map((listener) => (
                  <div
                    key={listener.uid}
                    className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.04] px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        src={listener.avatarUrl}
                        name={listener.displayName}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {listener.displayName}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          @{listener.handle || 'member'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onInviteToStage(listener)}
                        className="min-h-[34px] px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Accept</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeclineHandRaise(listener)}
                        aria-label={`Dismiss request from ${listener.displayName}`}
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-slate-300 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Listeners Section (Single count: "Listeners · N") */}
          <section aria-label="Listeners" className="space-y-3.5 pt-2 border-t border-white/[0.07]">
            <h3
              data-testid="podcast-listeners-heading"
              className="text-xs font-semibold text-slate-300"
            >
              Listeners ·{' '}
              <span className="tabular-nums text-slate-400">
                {partitioned.listenerCount}
              </span>
            </h3>

            {partitioned.listenerCount === 0 ? (
              <div
                data-testid="podcast-empty-listeners"
                className="rounded-2xl bg-white/[0.03] border border-white/[0.07] px-4 py-7 flex flex-col items-center justify-center text-center gap-3"
              >
                <p className="text-sm font-medium text-slate-300">No listeners yet</p>
                {room.visibility === 'private' && room.inviteCode && (
                  <p className="text-xs text-slate-400">
                    Share key{' '}
                    <span className="font-mono font-semibold text-white tracking-wider">
                      {formatPodcastInviteCode(room.inviteCode)}
                    </span>{' '}
                    to invite guests
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {room.visibility === 'private' && room.inviteCode && (
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopyInviteCode();
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-400/35 text-xs font-semibold text-blue-200 inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                          <span>Key copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 text-blue-300" aria-hidden="true" />
                          <span>Copy key</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      void handleShareRoom();
                    }}
                    data-testid="podcast-share-room-btn"
                    className="min-h-[40px] px-4 rounded-xl bg-white/[0.09] hover:bg-white/[0.15] border border-white/[0.12] text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    {sharedRoom ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                        <span>Room link copied</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-4 h-4 text-blue-300" aria-hidden="true" />
                        <span>Share room</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                {[...partitioned.raisedHands, ...partitioned.listeners].map((listener) => {
                  const isSelf = listener.uid === selfUid;
                  const listenerReaction = latestReactionByUid.get(listener.uid);
                  const hostCanInvite = canInviteToStage(selfUid, room, listener);

                  return (
                    <div
                      key={listener.uid}
                      className="flex flex-col items-center text-center gap-1.5 p-2 rounded-xl bg-white/[0.025] border border-white/[0.05] min-w-0"
                    >
                      <div className="relative">
                        <Avatar
                          src={listener.avatarUrl}
                          name={listener.displayName}
                          size="md"
                        />
                        {listener.handRaised && (
                          <span
                            aria-label="Requested to speak"
                            className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-amber-400 text-slate-950 border-2 border-[#07090F] flex items-center justify-center"
                          >
                            <Hand className="w-2.5 h-2.5" aria-hidden="true" />
                          </span>
                        )}
                        {listenerReaction && (
                          <span
                            aria-hidden="true"
                            className="absolute -top-2 -left-1.5 text-base leading-none select-none animate-bounce"
                          >
                            {listenerReaction.emoji}
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] font-medium text-slate-200 truncate w-full px-0.5">
                        {listener.displayName}
                      </p>

                      {isSelf && (
                        <span className="px-1.5 py-0.5 rounded bg-white/[0.12] text-slate-200 text-[10px] font-semibold leading-none">
                          You
                        </span>
                      )}

                      {hostCanInvite && !listener.handRaised && (
                        <button
                          type="button"
                          onClick={() => onInviteToStage(listener)}
                          className="min-h-[28px] px-2.5 rounded-lg bg-white/[0.08] hover:bg-blue-600 text-[11px] font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Invite
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Live Floating Emoji Reaction Stream */}
      {reactions.length > 0 && (
        <div
          aria-live="polite"
          aria-label="Live emoji reactions"
          data-testid="podcast-reactions-stream"
          className="pointer-events-none relative z-20 px-4 sm:px-6 pb-2 flex items-center justify-center gap-2 flex-wrap max-w-2xl mx-auto"
        >
          {reactions.slice(-6).map((reaction) => (
            <span
              key={reaction.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/[0.1] text-xs text-slate-200 backdrop-blur-md"
            >
              <span className="text-base leading-none">{reaction.emoji}</span>
              <span className="max-w-[90px] truncate text-[11px] text-slate-300">
                {reaction.senderName.split(' ')[0]}
              </span>
            </span>
          ))}
        </div>
      )}

      {/* Single Bottom Control Bar above Gesture Bar */}
      <footer
        data-testid="podcast-bottom-bar"
        className="relative z-30 border-t border-white/[0.08] bg-[#0B0F19]/95 backdrop-blur-md pt-3 pb-[calc(0.75rem+var(--looma-safe-bottom,0px))] pl-[max(1rem,var(--looma-safe-left,0px))] pr-[max(1rem,var(--looma-safe-right,0px))] sm:px-6 shrink-0"
      >
        {/* Reactions Popover (5 emojis only, no microphone emoji) */}
        {reactionsOpen && (
          <div
            ref={reactionsPopoverRef}
            role="menu"
            aria-label="Choose a reaction"
            data-testid="podcast-reactions-popover"
            className="absolute bottom-[calc(100%+0.625rem)] left-1/2 -translate-x-1/2 z-40 px-2.5 py-2 rounded-2xl bg-[#13192A] border border-white/[0.14] shadow-2xl flex items-center gap-1.5"
          >
            {PODCAST_REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                role="menuitem"
                data-testid={`podcast-react-${emoji}`}
                onClick={() => {
                  onSendReaction(emoji);
                  setReactionsOpen(false);
                }}
                aria-label={`React with ${emoji}`}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/[0.05] hover:bg-white/[0.15] active:scale-95 text-xl flex items-center justify-center transition-transform cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        <div className="max-w-lg mx-auto flex items-center gap-2">
          {/* 1. Mic toggle (stage) OR Request to speak (listener) */}
          {onStage ? (
            <button
              type="button"
              onClick={handleMicControlClick}
              data-testid="podcast-mute-toggle"
              aria-pressed={!isMuted}
              aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
              className={`flex-[1.15] min-w-0 min-h-[52px] px-2.5 rounded-2xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                isMuted
                  ? 'bg-rose-600/25 border-rose-500/55 text-rose-300 hover:bg-rose-600/35'
                  : 'bg-emerald-500 border-emerald-400 text-slate-950 hover:bg-emerald-400'
              }`}
            >
              {isMuted ? (
                <MicOff className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
              ) : (
                <Mic className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
              )}
              <span className="text-[11px] leading-none whitespace-nowrap">
                {isMicUnavailable ? 'Mic off' : isMuted ? 'Muted' : 'Mic live'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                void onRequestToSpeak();
              }}
              data-testid="podcast-raise-hand-btn"
              aria-pressed={handRaised}
              className={`flex-[1.55] min-w-0 min-h-[52px] px-2.5 rounded-2xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                handRaised
                  ? 'bg-amber-400 border-amber-300 text-slate-950'
                  : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.12] text-white'
              }`}
            >
              <Hand className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
              <span className="text-[11px] leading-none whitespace-nowrap">
                {handRaised ? 'Requested' : 'Request to speak'}
              </span>
            </button>
          )}

          {/* 2. Speaker / Earpiece Toggle with clear active state */}
          <button
            type="button"
            onClick={onToggleAudioOutputMode}
            data-testid="podcast-audio-route-toggle"
            aria-pressed={audioOutputMode === 'speaker'}
            aria-label={
              audioOutputMode === 'speaker'
                ? 'Audio output: Speaker. Tap to switch to earpiece'
                : 'Audio output: Earpiece. Tap to switch to speaker'
            }
            className={`flex-1 min-w-0 min-h-[52px] px-2 rounded-2xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              audioOutputMode === 'speaker'
                ? 'bg-blue-600/25 border-blue-400/60 text-blue-200 hover:bg-blue-600/35'
                : 'bg-white/[0.06] border-white/[0.14] text-slate-300 hover:bg-white/[0.12]'
            }`}
          >
            {audioOutputMode === 'speaker' ? (
              <Volume2 className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
            ) : (
              <Phone className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
            )}
            <span className="text-[11px] leading-none whitespace-nowrap">
              {audioOutputMode === 'speaker' ? 'Speaker' : 'Earpiece'}
            </span>
          </button>

          {/* 3. Reactions Popover Trigger */}
          <button
            ref={reactionsButtonRef}
            type="button"
            onClick={() => setReactionsOpen((prev) => !prev)}
            data-testid="podcast-reactions-trigger"
            aria-expanded={reactionsOpen}
            aria-haspopup="menu"
            aria-label="Open reactions"
            className={`flex-[0.85] min-w-0 min-h-[52px] px-2 rounded-2xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              reactionsOpen
                ? 'bg-white/[0.18] border-white/30 text-white'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.1] text-slate-200'
            }`}
          >
            <Smile className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
            <span className="text-[11px] leading-none whitespace-nowrap">React</span>
          </button>

          {/* 4. Leave Button */}
          <button
            type="button"
            onClick={handleLeaveOrEndClick}
            data-testid="podcast-bottom-leave-btn"
            aria-label={isHost ? 'End room' : 'Leave room'}
            className="flex-[0.85] min-w-0 min-h-[52px] px-2 rounded-2xl border border-rose-500/40 bg-rose-600/20 hover:bg-rose-600/35 text-rose-200 text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
          >
            <PhoneOff className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
            <span className="text-[11px] leading-none whitespace-nowrap">Leave</span>
          </button>
        </div>
      </footer>

      {/* Room Info Sheet */}
      {infoOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Room info"
          data-testid="podcast-info-sheet"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setInfoOpen(false);
              setEditingDetails(false);
            }
          }}
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#101625] border border-white/[0.12] text-white shadow-2xl overflow-hidden pb-[calc(1.25rem+var(--looma-safe-bottom,0px))]">
            <div className="px-5 pt-4 pb-3 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-white">Room info</h3>
              <button
                type="button"
                onClick={() => {
                  setInfoOpen(false);
                  setEditingDetails(false);
                }}
                aria-label="Close room info"
                className="min-h-[36px] min-w-[36px] rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.08] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4.5 h-4.5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Access, Category & Total People */}
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-3 space-y-1">
                  <dt className="text-slate-400">Access</dt>
                  <dd className="font-semibold text-white inline-flex items-center gap-1.5">
                    {room.visibility === 'private' ? (
                      <>
                        <Lock className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
                        <span>Private</span>
                      </>
                    ) : (
                      <>
                        <Globe className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                        <span>Public</span>
                      </>
                    )}
                  </dd>
                </div>

                <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-3 space-y-1">
                  <dt className="text-slate-400">Category</dt>
                  <dd className="font-semibold text-white truncate">
                    {room.topic || 'General'}
                  </dd>
                </div>

                <div className="col-span-2 rounded-xl bg-white/[0.04] border border-white/[0.07] p-3 flex items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 text-slate-300">
                    <Users className="w-4 h-4 text-blue-400" aria-hidden="true" />
                    <span>Total in room</span>
                  </div>
                  <span
                    data-testid="podcast-info-total-count"
                    className="font-semibold text-white tabular-nums"
                  >
                    {totalInRoom} {totalInRoom === 1 ? 'person' : 'people'}
                  </span>
                </div>
              </dl>

              {/* Host Card */}
              <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-3 flex items-center gap-3">
                <Avatar src={room.hostAvatar} name={room.hostName} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] text-slate-400">Host</p>
                  <p className="text-xs font-semibold text-white truncate inline-flex items-center gap-1 max-w-full">
                    <span className="truncate">{room.hostName}</span>
                    {room.hostVerified && <VerifiedBadge size={12} />}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    @{room.hostHandle}
                  </p>
                </div>
              </div>

              {/* Private Room Key or Share Room */}
              {room.visibility === 'private' && room.inviteCode ? (
                <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">Private room key</p>
                    <p className="text-sm font-mono font-semibold text-white tracking-wider">
                      {formatPodcastInviteCode(room.inviteCode)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleCopyInviteCode}
                      data-testid="podcast-copy-invite-code"
                      className="min-h-[36px] px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedCode ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleShareRoom();
                      }}
                      data-testid="podcast-share-invite-btn"
                      aria-label="Share room link"
                      className="min-h-[36px] min-w-[36px] rounded-lg bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center cursor-pointer"
                    >
                      {sharedRoom ? (
                        <Check className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Share2 className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    void handleShareRoom();
                  }}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.1] text-xs font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {sharedRoom ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                      <span>Room link copied</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-4 h-4 text-blue-300" aria-hidden="true" />
                      <span>Share room</span>
                    </>
                  )}
                </button>
              )}

              {/* Host Edit Title/Category */}
              {isHost && (
                editingDetails ? (
                  <form onSubmit={handleSaveDetails} className="space-y-2.5 pt-2 border-t border-white/[0.08]">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      maxLength={PODCAST_TITLE_MAX_LENGTH}
                      placeholder="Room title"
                      aria-label="Room title"
                      className="w-full min-h-[40px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.12] text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <input
                      type="text"
                      value={editTopic}
                      onChange={(e) => setEditTopic(e.target.value)}
                      maxLength={PODCAST_TOPIC_MAX_LENGTH}
                      placeholder="Category (optional)"
                      aria-label="Room category"
                      className="w-full min-h-[40px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.12] text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {editError && (
                      <p role="alert" className="text-xs text-rose-400">
                        {editError}
                      </p>
                    )}
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingDetails(false)}
                        className="min-h-[38px] px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingDetails}
                        className="min-h-[38px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                      >
                        {savingDetails ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditTitle(room.title);
                      setEditTopic(room.topic);
                      setEditError(null);
                      setEditingDetails(true);
                    }}
                    data-testid="podcast-edit-details-btn"
                    className="w-full min-h-[40px] px-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit room details</span>
                  </button>
                )
              )}

              {/* Report Live Audio Room (Non-Host Participants) */}
              {!isHost && onReportRoom && (
                <div className="pt-2 border-t border-white/[0.08]">
                  {reportDone ? (
                    <p
                      role="status"
                      className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 rounded-xl px-3 py-2.5"
                    >
                      Report submitted to Looma Trust &amp; Safety. Thank you.
                    </p>
                  ) : reportingRoom ? (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!reportReason.trim()) {
                          setReportError('Please describe what happened in this room.');
                          return;
                        }
                        setReportError(null);
                        setReportSubmitting(true);
                        try {
                          await onReportRoom(room, reportCategory, reportReason.trim());
                          setReportDone(true);
                          setReportingRoom(false);
                          setReportReason('');
                        } catch (err) {
                          setReportError(
                            err instanceof Error ? err.message : 'Unable to submit report.'
                          );
                        } finally {
                          setReportSubmitting(false);
                        }
                      }}
                      className="space-y-2.5"
                    >
                      <p className="text-xs font-semibold text-white">
                        Report this Live Audio room
                      </p>
                      <select
                        value={reportCategory}
                        onChange={(e) => setReportCategory(e.target.value as ReportCategory)}
                        aria-label="Report category"
                        className="w-full min-h-[38px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.12] text-xs text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {REPORT_CATEGORY_OPTIONS.map((opt) => (
                          <option
                            key={opt.value}
                            value={opt.value}
                            className="bg-slate-900 text-white"
                          >
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <textarea
                        rows={2}
                        maxLength={500}
                        value={reportReason}
                        onChange={(e) => setReportReason(e.target.value)}
                        placeholder="Share what occurred so moderators can act..."
                        className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.12] text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                      />
                      {reportError && (
                        <p role="alert" className="text-xs text-rose-400">
                          {reportError}
                        </p>
                      )}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReportingRoom(false)}
                          className="min-h-[36px] px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs text-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={reportSubmitting}
                          className="min-h-[36px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                        >
                          {reportSubmitting ? 'Submitting...' : 'Submit report'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      data-testid="podcast-report-room-btn"
                      onClick={() => {
                        setReportError(null);
                        setReportingRoom(true);
                      }}
                      className="w-full min-h-[40px] px-4 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/25 text-xs font-semibold text-rose-300 inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Report room</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Speaker Moderation / Step-Down Sheet */}
      {activeSelectedSpeaker && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Manage ${activeSelectedSpeaker.displayName}`}
          data-testid="podcast-speaker-actions-sheet"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedSpeaker(null);
          }}
        >
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#101625] border border-white/[0.12] text-white shadow-2xl overflow-hidden pb-[calc(1.25rem+var(--looma-safe-bottom,0px))]">
            <div className="px-5 pt-4 pb-3 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar
                  src={activeSelectedSpeaker.avatarUrl}
                  name={activeSelectedSpeaker.displayName}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {activeSelectedSpeaker.displayName}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    @{activeSelectedSpeaker.handle || 'member'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSpeaker(null)}
                aria-label="Close speaker actions"
                className="min-h-[36px] min-w-[36px] rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.08] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4.5 h-4.5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 space-y-2.5">
              {canMutePodcastSpeaker(selfUid, room, activeSelectedSpeaker) && (
                <button
                  type="button"
                  onClick={() => {
                    onMuteSpeaker(activeSelectedSpeaker);
                    setSelectedSpeaker(null);
                  }}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-200 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MicOff className="w-4 h-4" aria-hidden="true" />
                  <span>Mute speaker</span>
                </button>
              )}

              {canMoveToListeners(selfUid, room, activeSelectedSpeaker) && (
                <button
                  type="button"
                  onClick={() => {
                    onMoveToListeners(activeSelectedSpeaker);
                    setSelectedSpeaker(null);
                  }}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/35 text-rose-200 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ArrowDown className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {activeSelectedSpeaker.uid === selfUid
                      ? 'Step down to listeners'
                      : 'Remove from stage'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Host Confirmation Dialog: "End this room for everyone?" */}
      {isHost && confirmEndOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="podcast-end-confirm-title"
          data-testid="podcast-end-confirm-dialog"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmEndOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#111726] border border-white/[0.12] p-5 shadow-2xl space-y-4">
            <div className="space-y-1.5">
              <h3
                id="podcast-end-confirm-title"
                className="text-base font-semibold text-white"
              >
                End this room for everyone?
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                All speakers and listeners will be disconnected from this live audio room.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmEndOpen(false)}
                className="min-h-[42px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmEndOpen(false);
                  onEndRoom();
                }}
                data-testid="podcast-confirm-end-btn"
                className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
              >
                End room
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
