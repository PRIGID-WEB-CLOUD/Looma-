import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Globe, KeyRound, Lock, Mic, RefreshCw, X } from 'lucide-react';
import type { PodcastRoom, PodcastVisibility } from '../types/social';
import {
  formatPodcastInviteCode,
  generatePodcastInviteCode,
  isValidPodcastInviteCode,
  normalizePodcastInviteCode,
  PODCAST_INVITE_CODE_MAX_LENGTH,
  PODCAST_INVITE_CODE_MIN_LENGTH,
  PODCAST_TITLE_MAX_LENGTH,
  PODCAST_TOPIC_MAX_LENGTH,
  PODCAST_TOPIC_SUGGESTIONS,
  validatePodcastRoomInput,
} from '../utils/podcastLogic';

export type PodcastLauncherMode = 'create' | 'join-private';

interface PodcastLauncherModalProps {
  open: boolean;
  initialMode?: PodcastLauncherMode;
  initialInviteCode?: string;
  myHostedLiveRoom?: PodcastRoom | null;
  onClose: () => void;
  onCreateRoom: (input: {
    title: string;
    topic: string;
    visibility: PodcastVisibility;
    inviteCode?: string;
  }) => Promise<unknown>;
  onJoinPrivateRoom: (code: string) => Promise<void>;
  onRejoinHostedRoom?: (room: PodcastRoom) => Promise<void>;
  onEndHostedRoom?: (room: PodcastRoom) => Promise<void>;
}

export function PodcastLauncherModal({
  open,
  initialMode = 'create',
  initialInviteCode = '',
  myHostedLiveRoom = null,
  onClose,
  onCreateRoom,
  onJoinPrivateRoom,
  onRejoinHostedRoom,
  onEndHostedRoom,
}: PodcastLauncherModalProps) {
  const [mode, setMode] = useState<PodcastLauncherMode>(initialMode);
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [visibility, setVisibility] = useState<PodcastVisibility>('public');
  const [createPrivateKey, setCreatePrivateKey] = useState(() =>
    formatPodcastInviteCode(generatePodcastInviteCode())
  );
  const [copiedCreateKey, setCopiedCreateKey] = useState(false);
  const [inviteCodeInput, setInviteCodeInput] = useState(() =>
    initialInviteCode ? formatPodcastInviteCode(initialInviteCode) : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    if (initialInviteCode) {
      setInviteCodeInput(formatPodcastInviteCode(initialInviteCode));
    }
    setCreatePrivateKey(formatPodcastInviteCode(generatePodcastInviteCode()));
    setCopiedCreateKey(false);
    setError(null);
  }, [open, initialMode, initialInviteCode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleRegenerateCreateKey = () => {
    setCreatePrivateKey(formatPodcastInviteCode(generatePodcastInviteCode()));
    setCopiedCreateKey(false);
    setError(null);
  };

  const handleCopyCreateKey = async () => {
    const clean = normalizePodcastInviteCode(createPrivateKey);
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(formatPodcastInviteCode(clean));
      setCopiedCreateKey(true);
      window.setTimeout(() => setCopiedCreateKey(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = validatePodcastRoomInput({
      title,
      topic,
      visibility,
      inviteCode: visibility === 'private' ? createPrivateKey : undefined,
    });
    if (!check.valid) {
      setError(check.error || 'Please enter a valid room title.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreateRoom({
        title: check.title,
        topic: check.topic,
        visibility: check.visibility,
        ...(check.visibility === 'private' && check.inviteCode
          ? { inviteCode: check.inviteCode }
          : {}),
      });
      setTitle('');
      setTopic('');
      setVisibility('public');
      setCreatePrivateKey(formatPodcastInviteCode(generatePodcastInviteCode()));
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to start the live audio room.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinPrivateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isValidPodcastInviteCode(inviteCodeInput)) {
      setError(
        `Enter a valid private room key (${PODCAST_INVITE_CODE_MIN_LENGTH}–${PODCAST_INVITE_CODE_MAX_LENGTH} letters or numbers).`
      );
      return;
    }
    const clean = normalizePodcastInviteCode(inviteCodeInput);

    setSubmitting(true);
    try {
      await onJoinPrivateRoom(clean);
      setInviteCodeInput('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to join private room.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="podcast-launcher-title"
      data-testid="podcast-launcher-modal"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl looma-safe-bottom">
        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-blue-600/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Mic className="w-4.5 h-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="podcast-launcher-title"
                className="text-base font-semibold text-slate-900 dark:text-white truncate"
              >
                Live Audio Room
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Host live with guests or join a private room
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close live audio dialog"
            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4.5 h-4.5" aria-hidden="true" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-4 space-y-3">
          {myHostedLiveRoom && onRejoinHostedRoom && (
            <div className="rounded-xl bg-blue-50/80 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-800/70 p-3 flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  Active room: {myHostedLiveRoom.title}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                  Your {myHostedLiveRoom.visibility} room is still live
                  {myHostedLiveRoom.visibility === 'private' && myHostedLiveRoom.inviteCode
                    ? ` · Key: ${formatPodcastInviteCode(myHostedLiveRoom.inviteCode)}`
                    : '.'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    setSubmitting(true);
                    setError(null);
                    try {
                      await onRejoinHostedRoom(myHostedLiveRoom);
                      onClose();
                    } catch (err) {
                      setError(
                        err instanceof Error ? err.message : 'Unable to rejoin room.'
                      );
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="min-h-[34px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Rejoin
                </button>
                {onEndHostedRoom && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setSubmitting(true);
                      setError(null);
                      try {
                        await onEndHostedRoom(myHostedLiveRoom);
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : 'Unable to end room.'
                        );
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg bg-rose-100 hover:bg-rose-200 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    End
                  </button>
                )}
              </div>
            </div>
          )}

          <div
            role="tablist"
            aria-label="Live room action"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'create'}
              onClick={() => {
                setMode('create');
                setError(null);
              }}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'create'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Start a room
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'join-private'}
              onClick={() => {
                setMode('join-private');
                setError(null);
              }}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'join-private'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Join private
            </button>
          </div>
        </div>

        {mode === 'create' ? (
          <form onSubmit={handleCreateSubmit} className="p-5 space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="podcast-room-title"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Room title
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {title.trim().length}/{PODCAST_TITLE_MAX_LENGTH}
                </span>
              </div>
              <input
                id="podcast-room-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={PODCAST_TITLE_MAX_LENGTH}
                placeholder="What are you talking about?"
                autoFocus
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="podcast-room-topic"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Topic <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="podcast-room-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={PODCAST_TOPIC_MAX_LENGTH}
                placeholder="e.g. Tech & Builders"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="flex flex-wrap gap-1.5">
                {PODCAST_TOPIC_SUGGESTIONS.map((item) => {
                  const selected = topic.trim().toLowerCase() === item.toLowerCase();
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setTopic(selected ? '' : item)}
                      className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        selected
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Room access
              </legend>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="podcast-visibility-public"
                  onClick={() => setVisibility('public')}
                  aria-pressed={visibility === 'public'}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
                    visibility === 'public'
                      ? 'bg-blue-50/70 dark:bg-blue-950/35 border-blue-500 text-slate-900 dark:text-white'
                      : 'bg-slate-50/70 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    <span>Public</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    Appears below Stories for anyone to join
                  </p>
                </button>

                <button
                  type="button"
                  data-testid="podcast-visibility-private"
                  onClick={() => setVisibility('private')}
                  aria-pressed={visibility === 'private'}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
                    visibility === 'private'
                      ? 'bg-blue-50/70 dark:bg-blue-950/35 border-blue-500 text-slate-900 dark:text-white'
                      : 'bg-slate-50/70 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Lock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    <span>Private</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    Unlisted · requires a private room key to enter
                  </p>
                </button>
              </div>
            </fieldset>

            {visibility === 'private' && (
              <div
                data-testid="podcast-create-private-key-section"
                className="space-y-1.5 rounded-xl bg-slate-50/90 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="podcast-create-private-key"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Private room key
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {normalizePodcastInviteCode(createPrivateKey).length}/
                    {PODCAST_INVITE_CODE_MAX_LENGTH}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <KeyRound
                      className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="podcast-create-private-key"
                      data-testid="podcast-create-private-key"
                      type="text"
                      value={createPrivateKey}
                      onChange={(e) => {
                        const raw = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
                        const cleanLen = raw.replace(/-/g, '').length;
                        if (cleanLen <= PODCAST_INVITE_CODE_MAX_LENGTH) {
                          setCreatePrivateKey(raw);
                          setCopiedCreateKey(false);
                        }
                      }}
                      placeholder="e.g. K7M9-P4QX or STUDIO26"
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      maxLength={PODCAST_INVITE_CODE_MAX_LENGTH + 3}
                      className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono tracking-wider uppercase text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleRegenerateCreateKey}
                    data-testid="podcast-regenerate-key-btn"
                    aria-label="Generate new private room key"
                    title="Generate new key"
                    className="min-h-[42px] min-w-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyCreateKey();
                    }}
                    data-testid="podcast-copy-create-key-btn"
                    aria-label="Copy private room key"
                    title="Copy key"
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    {copiedCreateKey ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  Use the generated key or type your own ({PODCAST_INVITE_CODE_MIN_LENGTH}–{PODCAST_INVITE_CODE_MAX_LENGTH} letters or numbers). Share it with guests to let them join.
                </p>
              </div>
            )}

            {error && (
              <p
                role="alert"
                data-testid="podcast-launcher-error"
                className="text-xs text-rose-600 dark:text-rose-400 font-medium"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              data-testid="podcast-go-live-submit"
              className="w-full min-h-[46px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Mic className="w-4 h-4" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Starting room...'
                  : visibility === 'private'
                    ? 'Start private room'
                    : 'Go live now'}
              </span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleJoinPrivateSubmit} className="p-5 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="podcast-private-code"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Private room key
              </label>
              <div className="relative">
                <KeyRound
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="podcast-private-code"
                  type="text"
                  value={inviteCodeInput}
                  onChange={(e) => {
                    const raw = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
                    if (raw.replace(/-/g, '').length <= PODCAST_INVITE_CODE_MAX_LENGTH) {
                      setInviteCodeInput(raw);
                    }
                  }}
                  placeholder="Enter room key (e.g. K7M9-P4QX)"
                  autoFocus
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={PODCAST_INVITE_CODE_MAX_LENGTH + 3}
                  className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono tracking-widest uppercase text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ask the room host for their private room key ({PODCAST_INVITE_CODE_MIN_LENGTH}–{PODCAST_INVITE_CODE_MAX_LENGTH} letters or numbers).
              </p>
            </div>

            {error && (
              <p
                role="alert"
                data-testid="podcast-launcher-error"
                className="text-xs text-rose-600 dark:text-rose-400 font-medium"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              data-testid="podcast-join-private-submit"
              className="w-full min-h-[46px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? 'Joining...' : 'Join private room'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
