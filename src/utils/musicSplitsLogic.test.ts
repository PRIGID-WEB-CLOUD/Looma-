import assert from 'node:assert/strict';
import test from 'node:test';
import type { MusicCollaboration, MusicSplitEntry } from '../types/music';
import {
  autoBalanceOwnerSplit,
  buildDefaultOwnerEntry,
  computeAttributedCount,
  computeRemainingShareForProject,
  extractCollaboratorEmails,
  formatCollabRevenueSummary,
  formatCurrencyAmount,
  isExactHundred,
  isValidEmail,
  normalizeCollaboratorEmail,
  normalizeInviteChipRole,
  parsePctInput,
  sanitizeSocialLinks,
  sumMasterPct,
  sumPublishingPct,
  validateCollabInviteFields,
  validateSplitEntries,
  validateStudioAlbumFields,
  validateStudioArtistFields,
  validateStudioProfileFields,
  validateTrackStep1,
  validateTrackStep2,
} from './musicSplitsLogic';

function makeEntry(overrides: Partial<MusicSplitEntry>): MusicSplitEntry {
  return {
    id: overrides.id || 'e-1',
    name: overrides.name || 'Artist A',
    email: overrides.email || 'a@example.com',
    role: overrides.role || 'primary_artist',
    masterPct: overrides.masterPct ?? 50,
    publishingPct: overrides.publishingPct ?? 50,
    status: overrides.status || 'confirmed',
    isOwner: overrides.isOwner ?? false,
  };
}

test('normalizeCollaboratorEmail and isValidEmail sanitize emails', () => {
  assert.equal(normalizeCollaboratorEmail('  Producer@Studio.COM '), 'producer@studio.com');
  assert.equal(isValidEmail('producer@studio.com'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail(''), false);
});

test('sumMasterPct, sumPublishingPct, and isExactHundred handle decimals accurately', () => {
  const entries = [
    makeEntry({ id: '1', email: 'a@x.com', masterPct: 33.33, publishingPct: 50 }),
    makeEntry({ id: '2', email: 'b@x.com', masterPct: 33.33, publishingPct: 25 }),
    makeEntry({ id: '3', email: 'c@x.com', masterPct: 33.34, publishingPct: 25 }),
  ];
  assert.equal(sumMasterPct(entries), 100);
  assert.equal(sumPublishingPct(entries), 100);
  assert.equal(isExactHundred(sumMasterPct(entries)), true);
  assert.equal(isExactHundred(99.5), false);
});

test('validateSplitEntries enforces exact 100%, valid emails, and no duplicates', () => {
  const valid = [
    makeEntry({ id: 'owner', name: 'Owner', email: 'owner@x.com', masterPct: 70, publishingPct: 50, isOwner: true }),
    makeEntry({ id: 'feat', name: 'Guest', email: 'guest@x.com', masterPct: 30, publishingPct: 50 }),
  ];
  assert.equal(validateSplitEntries(valid, { requireExactHundred: true }).valid, true);

  const duplicate = [
    makeEntry({ id: '1', name: 'One', email: 'same@x.com', masterPct: 50, publishingPct: 50 }),
    makeEntry({ id: '2', name: 'Two', email: 'SAME@x.com', masterPct: 50, publishingPct: 50 }),
  ];
  assert.equal(validateSplitEntries(duplicate).valid, false);

  const overHundred = [
    makeEntry({ id: '1', name: 'One', email: 'a@x.com', masterPct: 80, publishingPct: 50 }),
    makeEntry({ id: '2', name: 'Two', email: 'b@x.com', masterPct: 30, publishingPct: 50 }),
  ];
  assert.equal(validateSplitEntries(overHundred).valid, false);

  const underHundredDraft = [
    makeEntry({ id: '1', name: 'One', email: 'a@x.com', masterPct: 60, publishingPct: 60 }),
  ];
  assert.equal(validateSplitEntries(underHundredDraft, { requireExactHundred: false }).valid, true);
  assert.equal(validateSplitEntries(underHundredDraft, { requireExactHundred: true }).valid, false);
});

test('autoBalanceOwnerSplit assigns remaining share to owner', () => {
  const owner = buildDefaultOwnerEntry({ name: 'Main', email: 'main@x.com' });
  const balanced = autoBalanceOwnerSplit([
    owner,
    makeEntry({ id: 'p', name: 'Prod', email: 'prod@x.com', masterPct: 20, publishingPct: 50 }),
    makeEntry({ id: 'w', name: 'Writer', email: 'w@x.com', masterPct: 5, publishingPct: 25 }),
  ]);
  assert.equal(balanced[0].masterPct, 75);
  assert.equal(balanced[0].publishingPct, 25);
});

test('extractCollaboratorEmails excludes owner email and deduplicates', () => {
  const emails = extractCollaboratorEmails(
    [
      makeEntry({ id: 'o', email: 'owner@x.com', isOwner: true }),
      makeEntry({ id: '1', email: 'Feat@X.com' }),
      makeEntry({ id: '2', email: 'feat@x.com' }),
      makeEntry({ id: '3', email: 'prod@x.com' }),
    ],
    'OWNER@x.com'
  );
  assert.deepEqual(emails, ['feat@x.com', 'prod@x.com']);
});

test('computeAttributedCount and formatCurrencyAmount calculate cleanly', () => {
  assert.equal(computeAttributedCount(1000, 25), 250);
  assert.equal(computeAttributedCount(1000, 150), 1000);
  assert.equal(computeAttributedCount(-50, 20), 0);
  assert.match(formatCurrencyAmount(12.5, 'USD'), /12\.50/);
});

test('sanitizeSocialLinks trims empty entries and returns undefined when all empty', () => {
  assert.equal(sanitizeSocialLinks({ spotify: '  ', instagram: '' }), undefined);
  assert.deepEqual(
    sanitizeSocialLinks({ spotify: ' https://open.spotify.com/artist/1 ', x: '' }),
    { spotify: 'https://open.spotify.com/artist/1' }
  );
});

test('normalizeInviteChipRole maps studio roles to the 5 invite chips', () => {
  assert.equal(normalizeInviteChipRole('featured_artist'), 'featured_artist');
  assert.equal(normalizeInviteChipRole('producer'), 'producer');
  assert.equal(normalizeInviteChipRole('songwriter'), 'songwriter');
  assert.equal(normalizeInviteChipRole('mixing_engineer'), 'mixing_engineer');
  assert.equal(normalizeInviteChipRole('mastering_engineer'), 'mixing_engineer');
  assert.equal(normalizeInviteChipRole('vocalist'), 'other');
});

test('parsePctInput enforces 0..100 numeric bounds', () => {
  assert.equal(parsePctInput('20').valid, true);
  assert.equal(parsePctInput('0').valid, true);
  assert.equal(parsePctInput('100').valid, true);
  assert.equal(parsePctInput('').valid, false);
  assert.equal(parsePctInput('-1').valid, false);
  assert.equal(parsePctInput('105').valid, false);
});

test('computeRemainingShareForProject and validateCollabInviteFields block totals over 100%', () => {
  const existing: MusicCollaboration[] = [
    {
      id: 'c1',
      ownerUid: 'u1',
      ownerName: 'Owner',
      trackId: 't1',
      trackTitle: 'Sunrise',
      collaboratorName: 'Ama',
      collaboratorEmail: 'ama@studio.com',
      role: 'producer',
      masterSplitPct: 40,
      publishingSplitPct: 50,
      status: 'invited',
      createdAtMs: 1,
      updatedAtMs: 1,
    },
    {
      id: 'c2',
      ownerUid: 'u1',
      ownerName: 'Owner',
      trackId: 't1',
      trackTitle: 'Sunrise',
      collaboratorName: 'Declined',
      collaboratorEmail: 'dec@studio.com',
      role: 'other',
      masterSplitPct: 50,
      publishingSplitPct: 50,
      status: 'declined',
      createdAtMs: 1,
      updatedAtMs: 1,
    },
  ];

  const remainingOk = computeRemainingShareForProject({
    inputMasterPct: 20,
    inputPublishingPct: 25,
    trackId: 't1',
    existingCollaborations: existing,
  });
  assert.equal(remainingOk.otherMasterPct, 40);
  assert.equal(remainingOk.remainingMasterPct, 40);
  assert.equal(remainingOk.remainingPublishingPct, 25);
  assert.equal(remainingOk.masterOverCap, false);

  const blocked = validateCollabInviteFields({
    name: 'Kwesi',
    email: 'kwesi@studio.com',
    masterRaw: '70',
    publishingRaw: '20',
    trackId: 't1',
    existingCollaborations: existing,
  });
  assert.equal(blocked.valid, false);
  assert.ok(blocked.errors.master);
  assert.equal(blocked.errors.publishing, undefined);

  const invalidEmail = validateCollabInviteFields({
    name: '',
    email: 'bad-email',
    masterRaw: '20',
    publishingRaw: '20',
    existingCollaborations: [],
  });
  assert.equal(invalidEmail.valid, false);
  assert.ok(invalidEmail.errors.name);
  assert.ok(invalidEmail.errors.email);
});

test('formatCollabRevenueSummary creates clear revenue attribution sentence', () => {
  assert.equal(
    formatCollabRevenueSummary({
      name: 'Kwesi',
      role: 'featured_artist',
      masterPct: 20,
      publishingPct: 0,
    }),
    'Kwesi gets 20% of master revenue.'
  );
  assert.equal(
    formatCollabRevenueSummary({
      name: 'Kwesi',
      role: 'producer',
      masterPct: 20,
      publishingPct: 25,
      projectTitle: 'Midnight',
    }),
    'Kwesi gets 20% of master revenue and 25% of publishing revenue for Midnight.'
  );
});

test('validateTrackStep1 & validateTrackStep2 validate upload and inline release fields', () => {
  const missing = validateTrackStep1({
    sourceMode: 'file',
    hasAudioFile: false,
    audioUrl: '',
    title: '',
    artistName: '',
    durationSec: '0',
    bpm: '300',
  });
  assert.equal(missing.valid, false);
  assert.ok(missing.errors.audio);
  assert.ok(missing.errors.title);
  assert.ok(missing.errors.artist);
  assert.ok(missing.errors.duration);
  assert.ok(missing.errors.bpm);

  const validStep1 = validateTrackStep1({
    sourceMode: 'url',
    hasAudioFile: false,
    audioUrl: 'https://cdn.example.com/song.mp3',
    title: 'Golden Hour',
    artistName: 'Kofi Mensah',
    durationSec: '185',
    bpm: '116',
    clipStart: '25',
  });
  assert.equal(validStep1.valid, true);

  const badNewRelease = validateTrackStep2({
    releaseMode: 'new',
    newReleaseTitle: '   ',
    newReleaseYear: '1800',
  });
  assert.equal(badNewRelease.valid, false);
  assert.ok(badNewRelease.errors.newReleaseTitle);
  assert.ok(badNewRelease.errors.newReleaseYear);

  const okExisting = validateTrackStep2({
    releaseMode: 'existing',
    newReleaseTitle: '',
    newReleaseYear: '1800',
  });
  assert.equal(okExisting.valid, true);
});

test('studio profile, artist, and album validators enforce required fields cleanly', () => {
  const badProfile = validateStudioProfileFields({ displayName: '', website: 'not-a-url' });
  assert.equal(badProfile.valid, false);
  assert.ok(badProfile.errors.displayName);
  assert.ok(badProfile.errors.website);

  assert.equal(validateStudioProfileFields({ displayName: 'Daylight Records', website: 'https://daylight.fm' }).valid, true);
  assert.equal(validateStudioArtistFields({ name: '   ' }).valid, false);
  assert.equal(validateStudioArtistFields({ name: 'Ama' }).valid, true);

  const badAlbum = validateStudioAlbumFields({ title: '', artistId: '', releaseYear: '2200' });
  assert.equal(badAlbum.valid, false);
  assert.ok(badAlbum.errors.title);
  assert.ok(badAlbum.errors.artist);
  assert.ok(badAlbum.errors.releaseYear);
});


