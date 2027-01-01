export const COMMS_ALLOWED_ROLES = ['moderator', 'support'] as const;
export type CommsAuthorizedRole = (typeof COMMS_ALLOWED_ROLES)[number];

export const REMOVED_MESSAGE_PLACEHOLDER = '[Message removed by moderation]';

export const PUBLIC_ADMIN_STORAGE_FOLDERS = ['posts', 'stories', 'avatars'] as const;

const PRIVATE_MEDIA_SEGMENTS = new Set([
  'voice',
  'chat',
  'chats',
  'message',
  'messages',
  'call',
  'calls',
  'dm',
  'dms',
  'private',
]);

export type CommsModerationActionType = 'dismiss' | 'remove-message' | 'warn' | 'suspend';

export type CommsMessageKind = 'text' | 'voice_call' | 'video_call' | 'missed_voice_call' | 'missed_video_call' | 'voice_note' | 'gif' | 'removed';

export interface RawChatMessageRecord {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAtMs: number;
  removedByModeration?: boolean;
}

export interface SanitizedCommsMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAtMs: number;
  isReported?: boolean;
  removedByModeration: boolean;
  messageKind: CommsMessageKind;
}

export interface ValidatedCommsModerationAction {
  action: CommsModerationActionType;
  reason: string;
  targetMessageId?: string;
  targetUid?: string;
}

export function isCommsAuthorizedRole(role: string | null | undefined): role is CommsAuthorizedRole {
  const normalized = (role || '').trim().toLowerCase();
  return normalized === 'moderator' || normalized === 'support';
}

export function isValidFirestoreDocId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id.trim());
}

export function parseOfficialSupportUids(raw: string | undefined | null): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const uid = part.trim();
    if (isValidFirestoreDocId(uid) && !seen.has(uid)) {
      seen.add(uid);
      out.push(uid);
    }
  }
  return out;
}

export function isSupportThreadMemberList(
  memberIds: string[] | undefined | null,
  officialSupportUids: string[]
): boolean {
  if (!Array.isArray(memberIds) || memberIds.length === 0) return false;
  if (!Array.isArray(officialSupportUids) || officialSupportUids.length === 0) return false;
  const supportSet = new Set(officialSupportUids);
  return memberIds.some((uid) => typeof uid === 'string' && supportSet.has(uid));
}

export function isPrivateStoragePrefixOrKey(rawValue: string | null | undefined): boolean {
  if (typeof rawValue !== 'string') return true;
  const trimmed = rawValue.trim();
  if (!trimmed) return false;
  if (trimmed.includes('..') || trimmed.includes('\\') || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return true;
  }
  const normalized = trimmed.toLowerCase().replace(/^\/+/, '');
  const segments = normalized.split('/').filter(Boolean);
  return segments.some((seg) => PRIVATE_MEDIA_SEGMENTS.has(seg));
}

export function isAllowedPublicAdminStorageKey(key: string): boolean {
  if (isPrivateStoragePrefixOrKey(key)) return false;
  return /^uploads\/[a-zA-Z0-9_-]{1,128}\/(posts|stories|avatars)\/[a-zA-Z0-9._-]{1,128}$/.test(
    key.trim()
  );
}

export function classifyAndSanitizeCommsMessage(
  rawText: string | null | undefined,
  removedByModeration?: boolean
): { text: string; messageKind: CommsMessageKind; removedByModeration: boolean } {
  if (removedByModeration || (rawText || '').trim() === REMOVED_MESSAGE_PLACEHOLDER) {
    return {
      text: REMOVED_MESSAGE_PLACEHOLDER,
      messageKind: 'removed',
      removedByModeration: true,
    };
  }

  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    return { text: '', messageKind: 'text', removedByModeration: false };
  }

  const unwrapped = trimmed.replace(/^\[+|\]+$/g, '');

  if (unwrapped.startsWith('call:')) {
    const parts = unwrapped.slice(5).split(':');
    const mode = (parts[1] || '').trim().toLowerCase();
    const isAudioOnly = mode === 'voice' || mode === 'audio';
    return {
      text: isAudioOnly ? 'Voice call' : 'Video call',
      messageKind: isAudioOnly ? 'voice_call' : 'video_call',
      removedByModeration: false,
    };
  }

  if (unwrapped.startsWith('missed-call:')) {
    const parts = unwrapped.slice('missed-call:'.length).split(':');
    const mode = (parts[1] || '').trim().toLowerCase();
    const isAudioOnly = mode === 'voice' || mode === 'audio';
    return {
      text: isAudioOnly ? 'Missed voice call' : 'Missed video call',
      messageKind: isAudioOnly ? 'missed_voice_call' : 'missed_video_call',
      removedByModeration: false,
    };
  }

  if (unwrapped.startsWith('voice:') || trimmed.startsWith('[voice:')) {
    return {
      text: 'Voice message',
      messageKind: 'voice_note',
      removedByModeration: false,
    };
  }

  if (unwrapped.startsWith('gif:') || trimmed.startsWith('[gif:')) {
    return {
      text: 'GIF',
      messageKind: 'gif',
      removedByModeration: false,
    };
  }

  // Scrub any embedded raw [call:...] / [missed-call:...] / [voice:...] codes inside free text
  const scrubbed = trimmed
    .replace(/\[call:[^\]]*\]/gi, (match) => {
      const lower = match.toLowerCase();
      return lower.includes(':voice') || lower.includes(':audio') ? 'Voice call' : 'Video call';
    })
    .replace(/\[missed-call:[^\]]*\]/gi, (match) => {
      const lower = match.toLowerCase();
      return lower.includes(':voice') || lower.includes(':audio')
        ? 'Missed voice call'
        : 'Missed video call';
    })
    .replace(/\[voice:[^\]]*\]/gi, 'Voice message')
    .replace(/\[gif:[^\]]*\]/gi, 'GIF');

  return {
    text: scrubbed.slice(0, 1000),
    messageKind: 'text',
    removedByModeration: false,
  };
}

export function sanitizeCommsMessageText(
  rawText: string | null | undefined,
  removedByModeration?: boolean
): string {
  return classifyAndSanitizeCommsMessage(rawText, removedByModeration).text;
}

export function buildReportedMessageExcerpt(
  messages: RawChatMessageRecord[],
  reportedMessageIds: string[],
  windowSize: number = 2
): SanitizedCommsMessage[] {
  const safeIds = new Set(
    (reportedMessageIds || []).filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
  );
  if (safeIds.size === 0 || !Array.isArray(messages) || messages.length === 0) {
    return [];
  }

  const clampedWindow = Math.max(0, Math.min(3, Math.floor(windowSize)));
  const sorted = [...messages].sort((a, b) => {
    if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
    return a.id.localeCompare(b.id);
  });

  const includedIndices = new Set<number>();
  for (let i = 0; i < sorted.length; i += 1) {
    if (safeIds.has(sorted[i].id)) {
      const start = Math.max(0, i - clampedWindow);
      const end = Math.min(sorted.length - 1, i + clampedWindow);
      for (let j = start; j <= end; j += 1) {
        includedIndices.add(j);
      }
    }
  }

  if (includedIndices.size === 0) {
    return [];
  }

  const indices = Array.from(includedIndices).sort((a, b) => a - b);
  return indices.map((idx) => {
    const msg = sorted[idx];
    const sanitized = classifyAndSanitizeCommsMessage(msg.text, msg.removedByModeration);
    return {
      id: msg.id,
      senderId: msg.senderId,
      senderName: (msg.senderName || 'Member').slice(0, 60),
      text: sanitized.text,
      createdAtMs: msg.createdAtMs,
      isReported: safeIds.has(msg.id),
      removedByModeration: sanitized.removedByModeration,
      messageKind: sanitized.messageKind,
    };
  });
}

export function validateCommsReason(
  rawReason: unknown
): { ok: true; reason: string } | { ok: false; error: string } {
  if (typeof rawReason !== 'string') {
    return { ok: false, error: 'A brief reason is required (3 to 300 characters).' };
  }
  const clean = rawReason.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (clean.length < 3 || clean.length > 300) {
    return { ok: false, error: 'A brief reason is required (3 to 300 characters).' };
  }
  return { ok: true, reason: clean };
}

export function validateCommsModerationAction(
  body: unknown
): { ok: true; value: ValidatedCommsModerationAction } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid moderation action payload.' };
  }
  const raw = body as {
    action?: unknown;
    reason?: unknown;
    targetMessageId?: unknown;
    targetUid?: unknown;
  };
  const action = raw.action;
  if (
    action !== 'dismiss' &&
    action !== 'remove-message' &&
    action !== 'warn' &&
    action !== 'suspend'
  ) {
    return { ok: false, error: 'Unsupported moderation action.' };
  }

  const reasonCheck = validateCommsReason(raw.reason);
  if (!reasonCheck.ok) return reasonCheck;

  const targetMessageId =
    typeof raw.targetMessageId === 'string' && raw.targetMessageId.trim()
      ? raw.targetMessageId.trim()
      : undefined;
  const targetUid =
    typeof raw.targetUid === 'string' && raw.targetUid.trim()
      ? raw.targetUid.trim()
      : undefined;

  if (action === 'remove-message' && !isValidFirestoreDocId(targetMessageId)) {
    return { ok: false, error: 'A valid reported message ID is required to remove a message.' };
  }
  if ((action === 'warn' || action === 'suspend') && !isValidFirestoreDocId(targetUid)) {
    return { ok: false, error: 'A valid target user ID is required for this action.' };
  }

  return {
    ok: true,
    value: {
      action,
      reason: reasonCheck.reason,
      targetMessageId,
      targetUid,
    },
  };
}
