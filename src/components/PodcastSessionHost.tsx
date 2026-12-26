import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReportCategory } from '../../admin/adminLogic';
import type {
  PodcastParticipant,
  PodcastReaction,
  PodcastReactionEmoji,
  PodcastRoom,
  ThemeMode,
} from '../types/social';
import { usePodcastAudioEngine } from '../hooks/usePodcastAudioEngine';
import {
  canEndPodcastRoom,
  type PartitionedPodcastParticipants,
} from '../utils/podcastLogic';
import { stopAllActivePostAudio } from '../utils/activePostAudio';
import { PodcastMiniPlayer } from './PodcastMiniPlayer';
import { PodcastRoomModal } from './PodcastRoomModal';

function RemoteSpeakerAudio({
  stream,
  unlockNonce,
  onPlaybackBlocked,
  onPlaybackStarted,
}: {
  stream: MediaStream;
  unlockNonce: number;
  onPlaybackBlocked: () => void;
  onPlaybackStarted: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = false;
    void el
      .play()
      .then(() => {
        onPlaybackStarted();
      })
      .catch((err: unknown) => {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          (err as { name: string }).name === 'NotAllowedError'
        ) {
          onPlaybackBlocked();
        }
      });
  }, [stream, unlockNonce, onPlaybackBlocked, onPlaybackStarted]);

  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
}

interface PodcastSessionHostProps {
  room: PodcastRoom;
  selfUid: string;
  appTheme: ThemeMode;
  myParticipant: PodcastParticipant | null;
  participants: PodcastParticipant[];
  partitioned: PartitionedPodcastParticipants;
  reactions: PodcastReaction[];
  isMinimized: boolean;
  hasBottomNav: boolean;
  onMinimize: () => void;
  onExpand: () => void;
  onLeave: () => void;
  onEndRoom: () => void;
  onToggleMute: () => void;
  onToggleHandRaised: () => void;
  onInviteToStage: (participant: PodcastParticipant) => void;
  onDeclineHandRaise: (participant: PodcastParticipant) => void;
  onMoveToListeners: (participant: PodcastParticipant) => void;
  onMuteSpeaker: (participant: PodcastParticipant) => void;
  onUpdateRoomDetails: (input: { title: string; topic?: string }) => Promise<void>;
  onSendReaction: (emoji: PodcastReactionEmoji) => void;
  onPublishAudioMeta: (
    roomId: string,
    payload: { cfSessionId: string; audioTrackName: string; isMuted: boolean }
  ) => Promise<void>;
  onReportRoom?: (
    room: PodcastRoom,
    category: ReportCategory,
    reason: string
  ) => Promise<void>;
}

export function PodcastSessionHost({
  room,
  selfUid,
  appTheme,
  myParticipant,
  participants,
  partitioned,
  reactions,
  isMinimized,
  hasBottomNav,
  onMinimize,
  onExpand,
  onLeave,
  onEndRoom,
  onToggleMute,
  onToggleHandRaised,
  onInviteToStage,
  onDeclineHandRaise,
  onMoveToListeners,
  onMuteSpeaker,
  onUpdateRoomDetails,
  onSendReaction,
  onPublishAudioMeta,
  onReportRoom,
}: PodcastSessionHostProps) {
  const [audioNeedsUnlock, setAudioNeedsUnlock] = useState(false);
  const [unlockNonce, setUnlockNonce] = useState(0);

  useEffect(() => {
    stopAllActivePostAudio();
  }, [room.id]);

  const audio = usePodcastAudioEngine({
    roomId: room.id,
    roomTitle: room.title,
    hostName: room.hostName,
    selfUid,
    myRole: myParticipant?.role ?? null,
    isMuted: Boolean(myParticipant?.isMuted),
    participants,
    onPublishAudioMeta,
  });

  const handlePlaybackBlocked = useCallback(() => {
    setAudioNeedsUnlock(true);
  }, []);

  const handlePlaybackStarted = useCallback(() => {
    setAudioNeedsUnlock(false);
  }, []);

  const handleUnlockAudio = useCallback(() => {
    audio.resumeAudioContext();
    setAudioNeedsUnlock(false);
    setUnlockNonce((n) => n + 1);
  }, [audio.resumeAudioContext]);

  const handleRequestToSpeak = useCallback(async () => {
    // If hand is already raised, lower it immediately without re-prompting
    if (myParticipant?.handRaised) {
      onToggleHandRaised();
      return;
    }
    // Request RECORD_AUDIO via shared permissions helper before joining stage
    const permission = await audio.requestStageMicPermission();
    if (permission !== 'granted') {
      return;
    }
    onToggleHandRaised();
  }, [myParticipant?.handRaised, audio.requestStageMicPermission, onToggleHandRaised]);

  const isHost = canEndPodcastRoom(selfUid, room);
  const activeCount = Math.max(1, partitioned.activeCount);
  const speakingNames = partitioned.stage
    .filter((p) => !p.isMuted && audio.speakingUids.includes(p.uid))
    .map((p) => p.displayName.split(' ')[0]);

  return (
    <>
      {Object.entries(audio.remoteStreams).map(([speakerUid, stream]) => (
        <RemoteSpeakerAudio
          key={speakerUid}
          stream={stream}
          unlockNonce={unlockNonce}
          onPlaybackBlocked={handlePlaybackBlocked}
          onPlaybackStarted={handlePlaybackStarted}
        />
      ))}

      {isMinimized ? (
        <PodcastMiniPlayer
          room={room}
          myParticipant={myParticipant}
          activeCount={activeCount}
          speakingLabel={
            speakingNames.length > 0 ? `${speakingNames[0]} speaking` : null
          }
          audioNeedsUnlock={audioNeedsUnlock}
          hasBottomNav={hasBottomNav}
          onExpand={onExpand}
          onUnlockAudio={handleUnlockAudio}
          onToggleMute={onToggleMute}
          onLeave={isHost ? onEndRoom : onLeave}
        />
      ) : (
        <PodcastRoomModal
          room={room}
          selfUid={selfUid}
          appTheme={appTheme}
          myParticipant={myParticipant}
          partitioned={partitioned}
          reactions={reactions}
          speakingUids={audio.speakingUids}
          audioStatus={audio.status}
          audioError={audio.error}
          micError={audio.micError}
          micPermissionStatus={audio.micPermissionStatus}
          audioNeedsUnlock={audioNeedsUnlock}
          audioOutputMode={audio.audioOutputMode}
          onToggleAudioOutputMode={audio.toggleAudioOutputMode}
          onUnlockAudio={handleUnlockAudio}
          onRetryAudio={audio.retryConnection}
          onRetryMic={audio.retryMic}
          onOpenMicSettings={audio.openMicSettings}
          onRequestToSpeak={handleRequestToSpeak}
          onMinimize={onMinimize}
          onLeave={onLeave}
          onEndRoom={onEndRoom}
          onToggleMute={onToggleMute}
          onInviteToStage={onInviteToStage}
          onDeclineHandRaise={onDeclineHandRaise}
          onMoveToListeners={onMoveToListeners}
          onMuteSpeaker={onMuteSpeaker}
          onUpdateRoomDetails={onUpdateRoomDetails}
          onSendReaction={onSendReaction}
          onReportRoom={onReportRoom}
        />
      )}
    </>
  );
}
