import { useCallback, useEffect, useRef, useState } from 'react';
import { auth } from '../services/firebase';
import { getActiveProfileHeaders } from '../services/activeProfileHeaders';
import type { PodcastParticipant, PodcastRole } from '../types/social';
import {
  extractCallsErrorMessage,
  formatRenegotiatePayload,
  formatSubscribeTracksPayload,
  formatTracksClosePayload,
  validateIceServersConfig,
} from '../utils/callsLogic';
import { acquireCallMediaStream } from '../utils/mediaPermissions';
import {
  openPermissionSettings,
  requestPermission,
  type PermissionResult,
} from '../utils/permissions';
import {
  setNativePodcastAudioRoute,
  startNativePodcastAudioService,
  stopNativePodcastAudioService,
  type PodcastAudioRoute,
} from '../utils/podcastNativeAudio';
import {
  collectPendingPodcastSpeakerTracks,
  collectStaleSubscribedTrackKeys,
  computeRmsAudioLevel,
  isSpeakingAudioLevel,
  isStageRole,
} from '../utils/podcastLogic';

export type PodcastAudioStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';

interface UsePodcastAudioEngineParams {
  roomId: string | null;
  roomTitle: string;
  hostName: string;
  selfUid: string;
  myRole: PodcastRole | null;
  isMuted: boolean;
  participants: PodcastParticipant[];
  onPublishAudioMeta: (
    roomId: string,
    payload: { cfSessionId: string; audioTrackName: string; isMuted: boolean }
  ) => Promise<void>;
}

async function waitForIceGathering(pc: RTCPeerConnection, timeoutMs = 1200): Promise<void> {
  if (pc.iceGatheringState === 'complete') return;
  await new Promise<void>((resolve) => {
    const onState = () => {
      if (pc.iceGatheringState === 'complete') {
        pc.removeEventListener('icegatheringstatechange', onState);
        window.clearTimeout(timer);
        resolve();
      }
    };
    const timer = window.setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange', onState);
      resolve();
    }, timeoutMs);
    pc.addEventListener('icegatheringstatechange', onState);
  });
}

export function usePodcastAudioEngine({
  roomId,
  roomTitle,
  hostName,
  selfUid,
  myRole,
  isMuted,
  participants,
  onPublishAudioMeta,
}: UsePodcastAudioEngineParams) {
  const [status, setStatus] = useState<PodcastAudioStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [micPermissionStatus, setMicPermissionStatus] = useState<PermissionResult | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [speakingUids, setSpeakingUids] = useState<string[]>([]);
  const [audioOutputMode, setAudioOutputMode] = useState<PodcastAudioRoute>('speaker');
  const [retryNonce, setRetryNonce] = useState(0);
  const [micRetryNonce, setMicRetryNonce] = useState(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const cfSessionIdRef = useRef<string | null>(null);
  const sessionTokenRef = useRef<string | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const publishedMidRef = useRef<string | null>(null);
  const publishedTrackNameRef = useRef<string>('');
  const publishNonceRef = useRef(0);
  const subscribedTrackKeysRef = useRef<Set<string>>(new Set());
  const midToSpeakerUidRef = useRef<Map<string, string>>(new Map());
  const keyToMidRef = useRef<Map<string, string>>(new Map());
  const negotiationQueueRef = useRef<Promise<void>>(Promise.resolve());
  const audioContextRef = useRef<AudioContext | null>(null);
  const isMutedRef = useRef(isMuted);
  const onPublishMetaRef = useRef(onPublishAudioMeta);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    onPublishMetaRef.current = onPublishAudioMeta;
  }, [onPublishAudioMeta]);

  const resumeAudioContext = useCallback(() => {
    const ctx = audioContextRef.current;
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  }, []);

  // 1. Initialize Cloudflare Calls SFU session & RTCPeerConnection for the active room
  useEffect(() => {
    if (!roomId) {
      setStatus('idle');
      setError(null);
      setMicError(null);
      setMicPermissionStatus(null);
      setRemoteStreams({});
      setLocalStream(null);
      setSpeakingUids([]);
      setAudioOutputMode('speaker');
      return;
    }

    let cancelled = false;
    let pc: RTCPeerConnection | null = null;
    subscribedTrackKeysRef.current.clear();
    midToSpeakerUidRef.current.clear();
    keyToMidRef.current.clear();
    publishedMidRef.current = null;
    publishedTrackNameRef.current = '';
    negotiationQueueRef.current = Promise.resolve();

    const startSession = async () => {
      setStatus('connecting');
      setError(null);
      setMicError(null);
      setMicPermissionStatus(null);

      const user = auth.currentUser;
      if (!user) {
        setStatus('error');
        setError('Sign in with a verified account to connect live audio.');
        return;
      }

      if (typeof RTCPeerConnection === 'undefined') {
        setStatus('error');
        setError('Live audio streaming is not supported on this device.');
        return;
      }

      try {
        const idToken = await user.getIdToken();
        if (cancelled) return;

        const idempotencyKey = `pod-${roomId}-${selfUid}-${retryNonce}`;
        const res = await fetch('/api/calls/sessions/new', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': 'application/json',
            ...getActiveProfileHeaders(),
          },
          body: JSON.stringify({
            callId: roomId,
            idempotencyKey,
            roomType: 'podcast',
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          sessionId?: string;
          sessionToken?: string;
          iceServers?: RTCIceServer[];
          error?: string;
          errorDescription?: string;
        };

        if (!res.ok || !data.sessionId || !data.sessionToken) {
          throw new Error(extractCallsErrorMessage(data, res.status));
        }
        if (cancelled) return;

        const iceValidation = validateIceServersConfig(data.iceServers);
        if (!iceValidation.valid) {
          throw new Error(
            iceValidation.error || 'Invalid ICE/TURN configuration returned by server.'
          );
        }

        cfSessionIdRef.current = data.sessionId;
        sessionTokenRef.current = data.sessionToken;

        pc = new RTCPeerConnection({
          iceServers: iceValidation.iceServers,
        });
        pcRef.current = pc;

        let iceRestartCount = 0;
        const handleStateChange = (stateLabel: string) => {
          if (cancelled || !pc) return;
          if (stateLabel === 'connected' || stateLabel === 'completed') {
            iceRestartCount = 0;
            setStatus('connected');
            setError(null);
          } else if (stateLabel === 'disconnected') {
            setStatus('reconnecting');
            if (iceRestartCount < 2 && typeof pc.restartIce === 'function') {
              iceRestartCount += 1;
              try {
                pc.restartIce();
              } catch {
                // Ignore restartIce errors during teardown
              }
            }
          } else if (stateLabel === 'failed') {
            if (iceRestartCount < 1 && typeof pc.restartIce === 'function') {
              iceRestartCount += 1;
              setStatus('reconnecting');
              try {
                pc.restartIce();
              } catch {
                setStatus('error');
                setError('Audio connection dropped. Tap Retry to reconnect.');
              }
            } else {
              setStatus('error');
              setError('Audio connection dropped. Tap Retry to reconnect.');
            }
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc) handleStateChange(pc.connectionState);
        };
        pc.oniceconnectionstatechange = () => {
          if (pc) handleStateChange(pc.iceConnectionState);
        };

        pc.ontrack = (event) => {
          if (cancelled) return;
          const mid = event.transceiver?.mid || '';
          const speakerUid =
            (mid && midToSpeakerUidRef.current.get(mid)) ||
            `speaker-${mid || event.track.id}`;

          setRemoteStreams((prev) => {
            const nextStream = event.streams?.[0]
              ? event.streams[0]
              : new MediaStream([event.track]);
            return { ...prev, [speakerUid]: nextStream };
          });
        };

        // Mark session ready; speakers will publish next and listeners will subscribe immediately
        setStatus('connected');
        await onPublishMetaRef.current(roomId, {
          cfSessionId: data.sessionId,
          audioTrackName: publishedTrackNameRef.current,
          isMuted: isMutedRef.current,
        });
      } catch (err) {
        if (cancelled) return;
        setStatus('error');
        setError(
          err instanceof Error ? err.message : 'Unable to connect to live audio room.'
        );
      }
    };

    void startSession();

    return () => {
      cancelled = true;
      const closingSessionId = cfSessionIdRef.current;
      const closingToken = sessionTokenRef.current;
      const closingMids: string[] = [];
      if (publishedMidRef.current) closingMids.push(publishedMidRef.current);
      for (const mid of keyToMidRef.current.values()) {
        if (mid) closingMids.push(mid);
      }

      if (closingSessionId && closingToken && closingMids.length > 0 && auth.currentUser) {
        void auth.currentUser
          .getIdToken()
          .then((token) =>
            fetch(
              `/api/calls/sessions/${encodeURIComponent(closingSessionId)}/tracks/close`,
              {
                method: 'PUT',
                headers: {
                  Authorization: `Bearer ${token}`,
                  'X-Call-Session-Token': closingToken,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify(formatTracksClosePayload(closingMids, true)),
              }
            )
          )
          .catch(() => {});
      }

      if (pc) {
        pc.close();
      }
      pcRef.current = null;
      cfSessionIdRef.current = null;
      sessionTokenRef.current = null;
      publishedMidRef.current = null;
      publishedTrackNameRef.current = '';
      subscribedTrackKeysRef.current.clear();
      midToSpeakerUidRef.current.clear();
      keyToMidRef.current.clear();

      if (localStreamRef.current) {
        for (const t of localStreamRef.current.getTracks()) {
          t.stop();
        }
        localStreamRef.current = null;
      }
      setLocalStream(null);
      setRemoteStreams({});
      setSpeakingUids([]);
    };
  }, [roomId, selfUid, retryNonce]);

  // 2. Dynamically publish or unpublish local microphone track based on stage role
  const shouldPublishMic = Boolean(
    roomId && status === 'connected' && isStageRole(myRole)
  );

  useEffect(() => {
    if (!roomId || status !== 'connected') return;

    let cancelled = false;

    const syncLocalMicPublishing = async () => {
      const pc = pcRef.current;
      const cfSessionId = cfSessionIdRef.current;
      const sessionToken = sessionTokenRef.current;
      const user = auth.currentUser;
      if (!pc || !cfSessionId || !sessionToken || !user) return;

      if (!shouldPublishMic) {
        // Demoted to listener: stop mic & close published track
        const closingMid = publishedMidRef.current;
        publishedMidRef.current = null;
        publishedTrackNameRef.current = '';

        if (localStreamRef.current) {
          for (const t of localStreamRef.current.getTracks()) t.stop();
          localStreamRef.current = null;
        }
        setLocalStream(null);

        for (const sender of pc.getSenders()) {
          if (sender.track) {
            try {
              pc.removeTrack(sender);
            } catch {
              // Ignore removeTrack errors
            }
          }
        }
        if (closingMid) {
          try {
            const idToken = await user.getIdToken();
            await fetch(
              `/api/calls/sessions/${encodeURIComponent(cfSessionId)}/tracks/close`,
              {
                method: 'PUT',
                headers: {
                  Authorization: `Bearer ${idToken}`,
                  'X-Call-Session-Token': sessionToken,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify(formatTracksClosePayload([closingMid], true)),
              }
            );
          } catch {
            // Ignore close errors
          }
        }
        setMicError(null);
        setMicPermissionStatus(null);
        await onPublishMetaRef.current(roomId, {
          cfSessionId,
          audioTrackName: '',
          isMuted: true,
        });
        return;
      }

      // Already publishing local audio track
      if (publishedTrackNameRef.current && localStreamRef.current) {
        return;
      }

      // Request RECORD_AUDIO via shared permissions helper & acquire microphone before joining stage audio
      const mediaResult = await acquireCallMediaStream({
        isAudioOnly: true,
        isVideoOff: true,
      });
      if (cancelled) {
        if (mediaResult.stream) {
          for (const t of mediaResult.stream.getTracks()) t.stop();
        }
        return;
      }

      if (!mediaResult.stream || mediaResult.stream.getAudioTracks().length === 0) {
        const permState: PermissionResult = mediaResult.permissionStatus ?? 'denied';
        setMicPermissionStatus(permState);
        setMicError(
          mediaResult.error || 'Microphone access is required to speak on stage.'
        );
        // Never silently leave the UI claiming the mic is live
        await onPublishMetaRef.current(roomId, {
          cfSessionId,
          audioTrackName: '',
          isMuted: true,
        });
        return;
      }

      setMicPermissionStatus('granted');
      setMicError(null);
      const audioTrack = mediaResult.stream.getAudioTracks()[0];
      audioTrack.enabled = !isMutedRef.current;
      localStreamRef.current = mediaResult.stream;
      setLocalStream(mediaResult.stream);

      const transceiver = pc.addTransceiver(audioTrack, {
        direction: 'sendonly',
        streams: [mediaResult.stream],
      });

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGathering(pc, 1200);

      if (cancelled) return;

      publishNonceRef.current += 1;
      const trackName = `pod-audio-${selfUid.slice(0, 24)}-${publishNonceRef.current}`;
      const mid = transceiver.mid || '0';
      const idToken = await user.getIdToken();
      const sdp = pc.localDescription?.sdp || offer.sdp || '';

      const pubRes = await fetch(
        `/api/calls/sessions/${encodeURIComponent(cfSessionId)}/tracks/new`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'X-Call-Session-Token': sessionToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sessionDescription: { type: 'offer', sdp },
            tracks: [{ location: 'local', mid, trackName }],
          }),
        }
      );

      const pubData = (await pubRes.json().catch(() => ({}))) as {
        sessionDescription?: { type: string; sdp: string };
        error?: string;
        errorCode?: string;
        errorDescription?: string;
      };

      if (!pubRes.ok || !pubData.sessionDescription || pubData.errorCode) {
        throw new Error(extractCallsErrorMessage(pubData, pubRes.status));
      }

      await pc.setRemoteDescription(
        new RTCSessionDescription(pubData.sessionDescription as RTCSessionDescriptionInit)
      );

      publishedMidRef.current = mid;
      publishedTrackNameRef.current = trackName;

      await onPublishMetaRef.current(roomId, {
        cfSessionId,
        audioTrackName: trackName,
        isMuted: isMutedRef.current,
      });
    };

    negotiationQueueRef.current = negotiationQueueRef.current
      .then(syncLocalMicPublishing)
      .catch((err) => {
        if (!cancelled) {
          setMicError(
            err instanceof Error
              ? err.message
              : 'Unable to publish microphone audio.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [roomId, selfUid, shouldPublishMic, status, micRetryNonce]);

  // 3. Apply mute/unmute directly to local audio track
  useEffect(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    for (const track of stream.getAudioTracks()) {
      track.enabled = !isMuted;
    }
  }, [isMuted]);

  // 4. Subscribe to all active remote speakers' audio tracks & prune departed/demoted speakers
  useEffect(() => {
    if (!roomId || status !== 'connected') return;

    const staleKeys = collectStaleSubscribedTrackKeys(
      participants,
      selfUid,
      subscribedTrackKeysRef.current
    );
    if (staleKeys.length > 0) {
      const staleMids: string[] = [];
      for (const key of staleKeys) {
        subscribedTrackKeysRef.current.delete(key);
        const mid = keyToMidRef.current.get(key);
        if (mid) {
          staleMids.push(mid);
          keyToMidRef.current.delete(key);
          midToSpeakerUidRef.current.delete(mid);
        }
      }

      if (
        staleMids.length > 0 &&
        cfSessionIdRef.current &&
        sessionTokenRef.current &&
        auth.currentUser
      ) {
        const cfSessionId = cfSessionIdRef.current;
        const sessionToken = sessionTokenRef.current;
        void auth.currentUser
          .getIdToken()
          .then((idToken) =>
            fetch(
              `/api/calls/sessions/${encodeURIComponent(cfSessionId)}/tracks/close`,
              {
                method: 'PUT',
                headers: {
                  Authorization: `Bearer ${idToken}`,
                  'X-Call-Session-Token': sessionToken,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify(formatTracksClosePayload(staleMids, true)),
              }
            )
          )
          .catch(() => {});
      }
    }

    const activeSpeakerUids = new Set(
      participants
        .filter(
          (p) =>
            p.uid !== selfUid &&
            p.state === 'joined' &&
            isStageRole(p.role) &&
            Boolean(p.audioTrackName)
        )
        .map((p) => p.uid)
    );

    setRemoteStreams((prev) => {
      const next: Record<string, MediaStream> = {};
      let changed = false;
      for (const [uid, stream] of Object.entries(prev)) {
        if (activeSpeakerUids.has(uid)) {
          next[uid] = stream;
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    const pending = collectPendingPodcastSpeakerTracks(
      participants,
      selfUid,
      subscribedTrackKeysRef.current
    );
    if (pending.length === 0) return;

    for (const item of pending) {
      subscribedTrackKeysRef.current.add(item.key);
    }

    negotiationQueueRef.current = negotiationQueueRef.current
      .then(async () => {
        const pc = pcRef.current;
        const cfSessionId = cfSessionIdRef.current;
        const sessionToken = sessionTokenRef.current;
        const user = auth.currentUser;
        if (!pc || !cfSessionId || !sessionToken || !user) {
          for (const item of pending) subscribedTrackKeysRef.current.delete(item.key);
          return;
        }

        const idToken = await user.getIdToken();
        const subPayload = formatSubscribeTracksPayload(
          pending.map((p) => ({
            sessionId: p.sessionId,
            trackName: p.trackName,
          }))
        );
        if (subPayload.tracks.length === 0) return;

        const subRes = await fetch(
          `/api/calls/sessions/${encodeURIComponent(cfSessionId)}/tracks/new`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${idToken}`,
              'X-Call-Session-Token': sessionToken,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(subPayload),
          }
        );

        const subData = (await subRes.json().catch(() => ({}))) as {
          requiresImmediateRenegotiation?: boolean;
          sessionDescription?: { type: string; sdp: string };
          tracks?: Array<{ mid?: string; trackName?: string; sessionId?: string }>;
        };

        if (!subRes.ok) {
          for (const item of pending) subscribedTrackKeysRef.current.delete(item.key);
          return;
        }

        if (Array.isArray(subData.tracks)) {
          subData.tracks.forEach((returnedTrack, idx) => {
            const matched = pending[idx];
            if (returnedTrack.mid && matched) {
              midToSpeakerUidRef.current.set(returnedTrack.mid, matched.uid);
              keyToMidRef.current.set(matched.key, returnedTrack.mid);
            }
          });
        }

        if (subData.requiresImmediateRenegotiation && subData.sessionDescription) {
          await pc.setRemoteDescription(
            new RTCSessionDescription(
              subData.sessionDescription as RTCSessionDescriptionInit
            )
          );
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await waitForIceGathering(pc, 1200);
          const answerSdp = pc.localDescription?.sdp || answer.sdp || '';

          await fetch(
            `/api/calls/sessions/${encodeURIComponent(cfSessionId)}/renegotiate`,
            {
              method: 'PUT',
              headers: {
                Authorization: `Bearer ${idToken}`,
                'X-Call-Session-Token': sessionToken,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(formatRenegotiatePayload(answerSdp)),
            }
          );
        }
      })
      .catch((subErr) => {
        for (const item of pending) subscribedTrackKeysRef.current.delete(item.key);
        console.warn('[Podcast audio track subscription error]', subErr);
      });
  }, [participants, roomId, selfUid, status]);

  // 5. Real-time voice activity detection via Web Audio AnalyserNode for local + remote speakers
  useEffect(() => {
    if (!roomId || status !== 'connected') {
      setSpeakingUids([]);
      return;
    }

    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext
        : undefined;
    if (!AudioCtx) return;

    const entries: Array<{ uid: string; stream: MediaStream }> = [];
    if (localStream && !isMuted && isStageRole(myRole)) {
      entries.push({ uid: selfUid, stream: localStream });
    }
    for (const [uid, stream] of Object.entries(remoteStreams)) {
      if (stream.getAudioTracks().length > 0) {
        entries.push({ uid, stream });
      }
    }

    if (entries.length === 0) {
      setSpeakingUids([]);
      return;
    }

    let ctx = audioContextRef.current;
    if (!ctx || ctx.state === 'closed') {
      try {
        ctx = new AudioCtx();
        audioContextRef.current = ctx;
      } catch {
        return;
      }
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const analysers: Array<{
      uid: string;
      source: MediaStreamAudioSourceNode;
      analyser: AnalyserNode;
      data: Uint8Array<ArrayBuffer>;
    }> = [];

    for (const entry of entries) {
      try {
        const source = ctx.createMediaStreamSource(entry.stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.55;
        source.connect(analyser);
        analysers.push({
          uid: entry.uid,
          source,
          analyser,
          data: new Uint8Array(analyser.fftSize),
        });
      } catch {
        // Skip streams that cannot be attached to AudioContext
      }
    }

    if (analysers.length === 0) return;

    const interval = window.setInterval(() => {
      const nextSpeaking: string[] = [];
      for (const item of analysers) {
        item.analyser.getByteTimeDomainData(item.data);
        const rms = computeRmsAudioLevel(item.data);
        if (isSpeakingAudioLevel(rms)) {
          nextSpeaking.push(item.uid);
        }
      }
      setSpeakingUids((prev) => {
        if (
          prev.length === nextSpeaking.length &&
          prev.every((uid, idx) => uid === nextSpeaking[idx])
        ) {
          return prev;
        }
        return nextSpeaking;
      });
    }, 120);

    return () => {
      window.clearInterval(interval);
      for (const item of analysers) {
        try {
          item.source.disconnect();
          item.analyser.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
    };
  }, [roomId, status, localStream, remoteStreams, isMuted, myRole, selfUid]);

  // Close AudioContext when leaving room completely
  useEffect(() => {
    if (roomId) return;
    const ctx = audioContextRef.current;
    audioContextRef.current = null;
    if (ctx && ctx.state !== 'closed') {
      void ctx.close().catch(() => {});
    }
  }, [roomId]);

  // 6. Keep live audio active in background via Android Foreground Service + Web MediaSession metadata
  useEffect(() => {
    if (!roomId) return;
    const isSpeaker = isStageRole(myRole);

    void startNativePodcastAudioService({
      roomTitle: roomTitle || 'Live Audio Room',
      hostName: hostName || '',
      isSpeaker,
      isMuted: isSpeaker ? isMuted : true,
      audioRoute: audioOutputMode,
    });

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: roomTitle || 'Live Audio Room',
          artist: hostName ? `Hosted by ${hostName}` : 'Looma Live Audio',
          album: 'Looma',
        });
        navigator.mediaSession.playbackState = 'playing';
      } catch {
        // Ignore unsupported mediaSession updates
      }
    }
  }, [roomId, roomTitle, hostName, myRole, isMuted, audioOutputMode]);

  useEffect(() => {
    if (!roomId) return;
    return () => {
      void stopNativePodcastAudioService();
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.metadata = null;
          navigator.mediaSession.playbackState = 'none';
        } catch {
          // Ignore mediaSession cleanup errors
        }
      }
    };
  }, [roomId]);

  const toggleAudioOutputMode = useCallback(() => {
    setAudioOutputMode((prev) => {
      const next: PodcastAudioRoute = prev === 'speaker' ? 'earpiece' : 'speaker';
      void setNativePodcastAudioRoute(next);
      return next;
    });
  }, []);

  const requestStageMicPermission = useCallback(async (): Promise<PermissionResult> => {
    const result = await requestPermission('microphone');
    setMicPermissionStatus(result);
    if (result === 'granted') {
      setMicError(null);
    } else if (result === 'blocked') {
      setMicError(
        'Microphone permission is blocked. Open Settings to allow microphone access before joining the stage.'
      );
    } else {
      setMicError('Microphone access is required before joining the stage.');
    }
    return result;
  }, []);

  const openMicSettings = useCallback(async (): Promise<boolean> => {
    return openPermissionSettings();
  }, []);

  const retryConnection = useCallback(() => {
    setRetryNonce((n) => n + 1);
  }, []);

  const retryMic = useCallback(() => {
    setMicError(null);
    setMicRetryNonce((n) => n + 1);
  }, []);

  return {
    status,
    error,
    micError,
    micPermissionStatus,
    remoteStreams,
    localStream,
    speakingUids,
    audioOutputMode,
    toggleAudioOutputMode,
    requestStageMicPermission,
    openMicSettings,
    retryConnection,
    retryMic,
    resumeAudioContext,
  };
}
