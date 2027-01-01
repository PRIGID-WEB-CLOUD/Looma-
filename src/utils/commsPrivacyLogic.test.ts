import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REMOVED_MESSAGE_PLACEHOLDER,
  buildReportedMessageExcerpt,
  classifyAndSanitizeCommsMessage,
  isAllowedPublicAdminStorageKey,
  isCommsAuthorizedRole,
  isPrivateStoragePrefixOrKey,
  isSupportThreadMemberList,
  parseOfficialSupportUids,
  sanitizeCommsMessageText,
  validateCommsModerationAction,
  validateCommsReason,
} from './commsPrivacyLogic';

test('only moderator and support roles are authorised for comms access', () => {
  assert.equal(isCommsAuthorizedRole('moderator'), true);
  assert.equal(isCommsAuthorizedRole('support'), true);
  assert.equal(isCommsAuthorizedRole('MODERATOR'), true);
  assert.equal(isCommsAuthorizedRole('staff'), false);
  assert.equal(isCommsAuthorizedRole('super_admin'), false);
  assert.equal(isCommsAuthorizedRole('analyst'), false);
  assert.equal(isCommsAuthorizedRole(''), false);
  assert.equal(isCommsAuthorizedRole(null), false);
});

test('private chat/voice/call storage prefixes and keys are blocked from admin media browser', () => {
  assert.equal(isPrivateStoragePrefixOrKey('uploads/u1/voice/note.webm'), true);
  assert.equal(isPrivateStoragePrefixOrKey('uploads/u1/chat/secret.jpg'), true);
  assert.equal(isPrivateStoragePrefixOrKey('uploads/u1/messages/file.png'), true);
  assert.equal(isPrivateStoragePrefixOrKey('voice/'), true);
  assert.equal(isPrivateStoragePrefixOrKey('uploads/../secret/a.png'), true);
  assert.equal(isAllowedPublicAdminStorageKey('uploads/u1/voice/note.webm'), false);
  assert.equal(isAllowedPublicAdminStorageKey('uploads/u1/chat/img.jpg'), false);
  assert.equal(isAllowedPublicAdminStorageKey('uploads/u1/posts/photo.jpg'), true);
  assert.equal(isAllowedPublicAdminStorageKey('uploads/u1/stories/clip.mp4'), true);
  assert.equal(isAllowedPublicAdminStorageKey('uploads/u1/avatars/me.png'), true);
});

test('raw [call:...], [missed-call:...], [voice:...], and [gif:...] codes are sanitized without leaking IDs or URLs', () => {
  const voice = classifyAndSanitizeCommsMessage('[call:call_secret_123:voice:Private Room|roomId=rm_9]');
  assert.equal(voice.text, 'Voice call');
  assert.equal(voice.messageKind, 'voice_call');
  assert.equal(voice.text.includes('call_secret_123'), false);

  const video = classifyAndSanitizeCommsMessage('[call:call_vid_456:video:Late Night Chat]');
  assert.equal(video.text, 'Video call');
  assert.equal(video.messageKind, 'video_call');
  assert.equal(video.text.includes('call_vid_456'), false);

  assert.equal(sanitizeCommsMessageText('[missed-call:call_789:voice:Check-in]'), 'Missed voice call');
  assert.equal(sanitizeCommsMessageText('[missed-call:call_789:video:Catch up]'), 'Missed video call');
  assert.equal(sanitizeCommsMessageText('[voice:https://r2.example.com/uploads/u1/voice/secret.webm:12]'), 'Voice message');
  assert.equal(sanitizeCommsMessageText('[gif:https://cdn.example.com/fun.gif]'), 'GIF');

  const embedded = sanitizeCommsMessageText('Started [call:call_999:video:Secret] right now');
  assert.equal(embedded, 'Started Video call right now');
  assert.equal(embedded.includes('call_999'), false);
});

test('buildReportedMessageExcerpt returns only reported messages plus minimal surrounding context', () => {
  const messages = Array.from({ length: 12 }, (_, idx) => ({
    id: `m${idx + 1}`,
    senderId: idx % 2 === 0 ? 'alice' : 'bob',
    senderName: idx % 2 === 0 ? 'Alice' : 'Bob',
    text: idx === 5 ? '[call:call_hidden_77:voice:Call]' : `Message ${idx + 1}`,
    createdAtMs: 1000 + idx * 100,
  }));

  // Report only m6 -> should return m4, m5, m6, m7, m8 (window ±2), NEVER m1..m3 or m9..m12
  const excerpt = buildReportedMessageExcerpt(messages, ['m6'], 2);
  assert.deepEqual(
    excerpt.map((m) => m.id),
    ['m4', 'm5', 'm6', 'm7', 'm8']
  );
  assert.equal(excerpt.find((m) => m.id === 'm6')?.isReported, true);
  assert.equal(excerpt.find((m) => m.id === 'm6')?.text, 'Voice call');
  assert.equal(excerpt.find((m) => m.id === 'm4')?.isReported, false);

  // Empty reported IDs fail closed
  assert.deepEqual(buildReportedMessageExcerpt(messages, [], 2), []);
  // Non-existent IDs fail closed
  assert.deepEqual(buildReportedMessageExcerpt(messages, ['missing'], 2), []);
  // Removed tombstone preserved
  const removed = buildReportedMessageExcerpt(
    [{ id: 'r1', senderId: 'bob', senderName: 'Bob', text: 'bad', createdAtMs: 1, removedByModeration: true }],
    ['r1']
  );
  assert.equal(removed[0].text, REMOVED_MESSAGE_PLACEHOLDER);
  assert.equal(removed[0].removedByModeration, true);
});

test('support thread detection requires configured official Looma Administration UID', () => {
  assert.deepEqual(parseOfficialSupportUids(''), []);
  assert.deepEqual(parseOfficialSupportUids('looma_support_1, looma_support_2'), [
    'looma_support_1',
    'looma_support_2',
  ]);
  assert.equal(isSupportThreadMemberList(['alice', 'bob'], ['looma_support_1']), false);
  assert.equal(isSupportThreadMemberList(['alice', 'looma_support_1'], ['looma_support_1']), true);
  assert.equal(isSupportThreadMemberList(['alice', 'bob'], []), false);
});

test('audit reason and moderation action validators reject missing reasons or invalid targets', () => {
  assert.equal(validateCommsReason('').ok, false);
  assert.equal(validateCommsReason('ab').ok, false);
  assert.equal(validateCommsReason('Investigating harassment report').ok, true);

  assert.equal(validateCommsModerationAction({ action: 'delete-thread', reason: 'test' }).ok, false);
  assert.equal(validateCommsModerationAction({ action: 'dismiss', reason: '' }).ok, false);
  assert.equal(validateCommsModerationAction({ action: 'remove-message', reason: 'abuse' }).ok, false);
  assert.equal(validateCommsModerationAction({ action: 'warn', reason: 'spam' }).ok, false);
  assert.equal(validateCommsModerationAction({ action: 'suspend', reason: 'threats' }).ok, false);

  const okAction = validateCommsModerationAction({
    action: 'remove-message',
    reason: 'Severe harassment violation',
    targetMessageId: 'm6',
  });
  assert.equal(okAction.ok, true);
});
