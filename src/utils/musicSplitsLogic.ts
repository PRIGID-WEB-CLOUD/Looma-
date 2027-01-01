import type {
  MusicAccountSocialLinks,
  MusicCollaboration,
  MusicCollaborationRole,
  MusicSplitEntry,
  StudioCurrency,
  StudioPreferences,
} from '../types/music';

export const SPLIT_ROLE_LABELS: Record<MusicCollaborationRole, string> = {
  primary_artist: 'Primary artist',
  featured_artist: 'Featured artist',
  producer: 'Producer',
  songwriter: 'Songwriter',
  beatmaker: 'Beatmaker',
  mixing_engineer: 'Mixing engineer',
  mastering_engineer: 'Mastering engineer',
  remixer: 'Remixer',
  vocalist: 'Vocalist',
  label: 'Record label',
  publisher: 'Publisher',
  other: 'Collaborator',
};

export const SPLIT_BAR_COLORS = [
  'bg-cyan-400',
  'bg-emerald-400',
  'bg-amber-400',
  'bg-sky-400',
  'bg-indigo-400',
  'bg-rose-400',
  'bg-teal-400',
  'bg-slate-400',
];

export const DEFAULT_STUDIO_PREFERENCES: StudioPreferences = {
  defaultGenre: 'Afrobeats',
  defaultMood: 'Upbeat',
  defaultCountryMode: 'worldwide',
  defaultCurrency: 'USD',
  defaultLabelName: '',
  defaultOwnerRole: 'primary_artist',
  notifyOnReviewDecision: true,
  notifyOnCollabInvite: true,
  notifyOnSplitUpdate: true,
  defaultPreviewVolume: 0.85,
  autoLoopPreviews: false,
};

export function formatSplitRole(role: MusicCollaborationRole): string {
  return SPLIT_ROLE_LABELS[role] || 'Collaborator';
}

export function normalizeCollaboratorEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const clean = normalizeCollaboratorEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) && clean.length <= 200;
}

export function roundPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(0, Math.min(100, value)) * 100) / 100;
}

export function sumMasterPct(entries: MusicSplitEntry[]): number {
  const total = entries.reduce((sum, entry) => sum + (Number(entry.masterPct) || 0), 0);
  return Math.round(total * 100) / 100;
}

export function sumPublishingPct(entries: MusicSplitEntry[]): number {
  const total = entries.reduce((sum, entry) => sum + (Number(entry.publishingPct) || 0), 0);
  return Math.round(total * 100) / 100;
}

export function isExactHundred(value: number): boolean {
  return Math.abs(value - 100) < 0.01;
}

export function validateSplitEntries(
  entries: MusicSplitEntry[],
  options: { requireExactHundred?: boolean } = {}
): { valid: boolean; error?: string; masterTotal: number; publishingTotal: number } {
  const masterTotal = sumMasterPct(entries);
  const publishingTotal = sumPublishingPct(entries);

  if (!Array.isArray(entries) || entries.length === 0) {
    return { valid: false, error: 'Add at least one rights holder to this split sheet.', masterTotal, publishingTotal };
  }
  if (entries.length > 20) {
    return { valid: false, error: 'Split sheets support up to 20 collaborators per song.', masterTotal, publishingTotal };
  }

  const seenEmails = new Set<string>();
  for (const entry of entries) {
    const name = String(entry.name || '').trim();
    const email = normalizeCollaboratorEmail(entry.email);
    if (!name || name.length > 80) {
      return { valid: false, error: 'Every collaborator needs a name (1–80 characters).', masterTotal, publishingTotal };
    }
    if (!isValidEmail(email)) {
      return { valid: false, error: `Enter a valid email for ${name}.`, masterTotal, publishingTotal };
    }
    if (seenEmails.has(email)) {
      return { valid: false, error: `Duplicate collaborator email: ${email}.`, masterTotal, publishingTotal };
    }
    seenEmails.add(email);
    if (
      !Number.isFinite(entry.masterPct) ||
      entry.masterPct < 0 ||
      entry.masterPct > 100
    ) {
      return { valid: false, error: `Master share for ${name} must be between 0% and 100%.`, masterTotal, publishingTotal };
    }
    if (
      !Number.isFinite(entry.publishingPct) ||
      entry.publishingPct < 0 ||
      entry.publishingPct > 100
    ) {
      return { valid: false, error: `Publishing share for ${name} must be between 0% and 100%.`, masterTotal, publishingTotal };
    }
  }

  if (masterTotal > 100.01) {
    return { valid: false, error: `Master shares exceed 100% (currently ${masterTotal}%).`, masterTotal, publishingTotal };
  }
  if (publishingTotal > 100.01) {
    return { valid: false, error: `Publishing shares exceed 100% (currently ${publishingTotal}%).`, masterTotal, publishingTotal };
  }

  if (options.requireExactHundred) {
    if (!isExactHundred(masterTotal)) {
      return {
        valid: false,
        error: `Master shares must total exactly 100% (currently ${masterTotal}%).`,
        masterTotal,
        publishingTotal,
      };
    }
    if (!isExactHundred(publishingTotal)) {
      return {
        valid: false,
        error: `Publishing shares must total exactly 100% (currently ${publishingTotal}%).`,
        masterTotal,
        publishingTotal,
      };
    }
  }

  return { valid: true, masterTotal, publishingTotal };
}

export function autoBalanceOwnerSplit(entries: MusicSplitEntry[]): MusicSplitEntry[] {
  if (entries.length === 0) return entries;
  const ownerIndex = Math.max(0, entries.findIndex((e) => e.isOwner));
  const othersMaster = entries.reduce(
    (sum, entry, idx) => (idx === ownerIndex ? sum : sum + (Number(entry.masterPct) || 0)),
    0
  );
  const othersPublishing = entries.reduce(
    (sum, entry, idx) => (idx === ownerIndex ? sum : sum + (Number(entry.publishingPct) || 0)),
    0
  );
  return entries.map((entry, idx) =>
    idx === ownerIndex
      ? {
          ...entry,
          masterPct: roundPct(100 - othersMaster),
          publishingPct: roundPct(100 - othersPublishing),
        }
      : entry
  );
}

export function buildDefaultOwnerEntry(params: {
  name: string;
  email: string;
  role?: MusicCollaborationRole;
}): MusicSplitEntry {
  return {
    id: 'owner',
    name: params.name.trim() || 'Primary Creator',
    email: normalizeCollaboratorEmail(params.email),
    role: params.role || 'primary_artist',
    masterPct: 100,
    publishingPct: 100,
    status: 'confirmed',
    isOwner: true,
  };
}

export function extractCollaboratorEmails(
  entries: MusicSplitEntry[],
  ownerEmail?: string
): string[] {
  const ownerClean = normalizeCollaboratorEmail(ownerEmail || '');
  const out = new Set<string>();
  for (const entry of entries) {
    const email = normalizeCollaboratorEmail(entry.email);
    if (email && email !== ownerClean && isValidEmail(email)) {
      out.add(email);
    }
  }
  return Array.from(out).slice(0, 20);
}

export function computeAttributedCount(total: number, pct: number): number {
  const safeTotal = Math.max(0, Number(total) || 0);
  const safePct = Math.max(0, Math.min(100, Number(pct) || 0));
  return Math.round((safeTotal * safePct) / 100);
}

export function formatCurrencyAmount(amount: number, currency: StudioCurrency): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number.isFinite(amount) ? amount : 0);
  } catch {
    return `${currency} ${(Number.isFinite(amount) ? amount : 0).toFixed(2)}`;
  }
}

export function sanitizeSocialLinks(
  input?: MusicAccountSocialLinks
): MusicAccountSocialLinks | undefined {
  if (!input) return undefined;
  const clean: MusicAccountSocialLinks = {};
  const keys: Array<keyof MusicAccountSocialLinks> = [
    'spotify',
    'appleMusic',
    'youtube',
    'instagram',
    'x',
  ];
  for (const k of keys) {
    const val = (input[k] || '').trim().slice(0, 300);
    if (val) {
      clean[k] = val;
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

export function formatCollaboratorsCsv(entries: MusicSplitEntry[]): string {
  return entries
    .map((e) => e.name.trim())
    .filter(Boolean)
    .join(', ')
    .slice(0, 200);
}

export const COLLAB_INVITE_ROLE_OPTIONS: ReadonlyArray<{
  value: MusicCollaborationRole;
  label: string;
}> = [
  { value: 'featured_artist', label: 'Featured artist' },
  { value: 'producer', label: 'Producer' },
  { value: 'songwriter', label: 'Songwriter' },
  { value: 'mixing_engineer', label: 'Engineer' },
  { value: 'other', label: 'Other' },
];

export function normalizeInviteChipRole(role: MusicCollaborationRole): MusicCollaborationRole {
  if (role === 'featured_artist' || role === 'producer' || role === 'songwriter') {
    return role;
  }
  if (role === 'mixing_engineer' || role === 'mastering_engineer') {
    return 'mixing_engineer';
  }
  return 'other';
}

export function formatInviteChipRoleLabel(role: MusicCollaborationRole): string {
  const normalized = normalizeInviteChipRole(role);
  const found = COLLAB_INVITE_ROLE_OPTIONS.find((opt) => opt.value === normalized);
  return found ? found.label : formatSplitRole(role);
}

function roundUnclampedPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function parsePctInput(raw: string): {
  valid: boolean;
  value: number;
  error?: string;
} {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return { valid: false, value: 0, error: 'Enter a percentage from 0 to 100.' };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { valid: false, value: 0, error: 'Enter a valid number from 0 to 100.' };
  }
  if (num < 0 || num > 100) {
    return { valid: false, value: roundUnclampedPct(num), error: 'Percentage must be between 0 and 100.' };
  }
  return { valid: true, value: roundPct(num) };
}

export function computeRemainingShareForProject(params: {
  inputMasterPct: number;
  inputPublishingPct: number;
  trackId?: string;
  albumId?: string;
  editingCollabId?: string;
  existingCollaborations: ReadonlyArray<MusicCollaboration>;
}): {
  otherMasterPct: number;
  otherPublishingPct: number;
  totalMasterPct: number;
  totalPublishingPct: number;
  remainingMasterPct: number;
  remainingPublishingPct: number;
  masterOverCap: boolean;
  publishingOverCap: boolean;
} {
  const matchingOthers = params.existingCollaborations.filter((item) => {
    if (params.editingCollabId && item.id === params.editingCollabId) return false;
    if (item.status === 'declined') return false;
    if (params.trackId) return item.trackId === params.trackId;
    if (params.albumId) return !item.trackId && item.albumId === params.albumId;
    return false;
  });

  const otherMasterPct = roundUnclampedPct(
    matchingOthers.reduce((sum, item) => sum + (Number(item.masterSplitPct) || 0), 0)
  );
  const otherPublishingPct = roundUnclampedPct(
    matchingOthers.reduce((sum, item) => sum + (Number(item.publishingSplitPct) || 0), 0)
  );

  const safeMaster = Number.isFinite(params.inputMasterPct) ? params.inputMasterPct : 0;
  const safePub = Number.isFinite(params.inputPublishingPct) ? params.inputPublishingPct : 0;

  const totalMasterPct = roundUnclampedPct(otherMasterPct + safeMaster);
  const totalPublishingPct = roundUnclampedPct(otherPublishingPct + safePub);

  const remainingMasterPct = roundUnclampedPct(100 - totalMasterPct);
  const remainingPublishingPct = roundUnclampedPct(100 - totalPublishingPct);

  return {
    otherMasterPct,
    otherPublishingPct,
    totalMasterPct,
    totalPublishingPct,
    remainingMasterPct,
    remainingPublishingPct,
    masterOverCap: totalMasterPct > 100.001,
    publishingOverCap: totalPublishingPct > 100.001,
  };
}

export function formatCollabRevenueSummary(params: {
  name: string;
  role: MusicCollaborationRole;
  masterPct: number;
  publishingPct: number;
  projectTitle?: string;
}): string {
  const displayName = params.name.trim() || 'This collaborator';
  const m = roundUnclampedPct(Math.max(0, Number.isFinite(params.masterPct) ? params.masterPct : 0));
  const p = roundUnclampedPct(Math.max(0, Number.isFinite(params.publishingPct) ? params.publishingPct : 0));
  const scope = params.projectTitle?.trim() ? ` for ${params.projectTitle.trim()}` : '';

  if (m > 0 && p > 0) {
    return `${displayName} gets ${m}% of master revenue and ${p}% of publishing revenue${scope}.`;
  }
  if (m > 0) {
    return `${displayName} gets ${m}% of master revenue${scope}.`;
  }
  if (p > 0) {
    return `${displayName} gets ${p}% of publishing revenue (0% master)${scope}.`;
  }
  return `${displayName} is credited as ${formatInviteChipRoleLabel(params.role)} with 0% revenue share${scope}.`;
}

export interface CollabInviteFieldErrors {
  name?: string;
  email?: string;
  master?: string;
  publishing?: string;
}

export function validateCollabInviteFields(params: {
  name: string;
  email: string;
  masterRaw: string;
  publishingRaw: string;
  trackId?: string;
  albumId?: string;
  editingCollabId?: string;
  existingCollaborations: ReadonlyArray<MusicCollaboration>;
}): {
  valid: boolean;
  errors: CollabInviteFieldErrors;
  masterPct: number;
  publishingPct: number;
  allocation: ReturnType<typeof computeRemainingShareForProject>;
} {
  const errors: CollabInviteFieldErrors = {};
  const cleanName = params.name.trim();
  const cleanEmail = normalizeCollaboratorEmail(params.email);

  if (!cleanName) {
    errors.name = 'Enter the collaborator’s name.';
  } else if (cleanName.length > 80) {
    errors.name = 'Name must be 80 characters or fewer.';
  }

  if (!cleanEmail) {
    errors.email = 'Enter the collaborator’s email address.';
  } else if (!isValidEmail(cleanEmail)) {
    errors.email = 'Enter a valid email address (e.g. kwesi@studio.com).';
  }

  const parsedMaster = parsePctInput(params.masterRaw);
  const parsedPub = parsePctInput(params.publishingRaw);

  const allocation = computeRemainingShareForProject({
    inputMasterPct: parsedMaster.valid ? parsedMaster.value : 0,
    inputPublishingPct: parsedPub.valid ? parsedPub.value : 0,
    trackId: params.trackId,
    albumId: params.albumId,
    editingCollabId: params.editingCollabId,
    existingCollaborations: params.existingCollaborations,
  });

  if (!parsedMaster.valid) {
    errors.master = parsedMaster.error;
  } else if (allocation.masterOverCap) {
    const avail = Math.max(0, roundUnclampedPct(100 - allocation.otherMasterPct));
    errors.master =
      allocation.otherMasterPct > 0
        ? `Total master share (${allocation.totalMasterPct}%) exceeds 100%. ${avail}% available.`
        : 'Master share cannot exceed 100%.';
  }

  if (!parsedPub.valid) {
    errors.publishing = parsedPub.error;
  } else if (allocation.publishingOverCap) {
    const avail = Math.max(0, roundUnclampedPct(100 - allocation.otherPublishingPct));
    errors.publishing =
      allocation.otherPublishingPct > 0
        ? `Total publishing share (${allocation.totalPublishingPct}%) exceeds 100%. ${avail}% available.`
        : 'Publishing share cannot exceed 100%.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    masterPct: parsedMaster.value,
    publishingPct: parsedPub.value,
    allocation,
  };
}

export interface TrackStep1FieldErrors {
  audio?: string;
  title?: string;
  artist?: string;
  duration?: string;
  bpm?: string;
  clipStart?: string;
}

export function validateTrackStep1(params: {
  sourceMode: 'file' | 'url';
  hasAudioFile: boolean;
  audioUrl: string;
  title: string;
  artistName: string;
  durationSec: string;
  bpm?: string;
  clipStart?: string;
}): { valid: boolean; errors: TrackStep1FieldErrors } {
  const errors: TrackStep1FieldErrors = {};

  if (params.sourceMode === 'file') {
    if (!params.hasAudioFile && !params.audioUrl.trim()) {
      errors.audio = 'Choose an audio file or switch to Stream URL.';
    }
  } else {
    const cleanUrl = params.audioUrl.trim();
    if (!cleanUrl) {
      errors.audio = 'Enter a direct stream URL (https://...).';
    } else if (!/^https?:\/\/.+/i.test(cleanUrl)) {
      errors.audio = 'Stream URL must start with http:// or https://.';
    }
  }

  const cleanTitle = params.title.trim();
  if (!cleanTitle) {
    errors.title = 'Enter the song title.';
  } else if (cleanTitle.length > 100) {
    errors.title = 'Song title must be 100 characters or fewer.';
  }

  const cleanArtist = params.artistName.trim();
  if (!cleanArtist) {
    errors.artist = 'Enter or select the primary artist.';
  } else if (cleanArtist.length > 80) {
    errors.artist = 'Artist name must be 80 characters or fewer.';
  }

  const dur = Number(params.durationSec);
  if (!Number.isFinite(dur) || dur < 1 || dur > 3600) {
    errors.duration = 'Duration must be between 1 and 3600 seconds.';
  }

  if (params.bpm && params.bpm.trim() !== '') {
    const b = Number(params.bpm);
    if (!Number.isFinite(b) || b < 40 || b > 260) {
      errors.bpm = 'BPM must be between 40 and 260.';
    }
  }

  if (params.clipStart && params.clipStart.trim() !== '') {
    const c = Number(params.clipStart);
    if (!Number.isFinite(c) || c < 0) {
      errors.clipStart = 'Hook start must be 0 or greater.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface TrackStep2FieldErrors {
  newReleaseTitle?: string;
  newReleaseYear?: string;
}

export function validateTrackStep2(params: {
  releaseMode: 'existing' | 'new';
  newReleaseTitle: string;
  newReleaseYear: string;
}): { valid: boolean; errors: TrackStep2FieldErrors } {
  const errors: TrackStep2FieldErrors = {};
  if (params.releaseMode === 'new') {
    const cleanTitle = params.newReleaseTitle.trim();
    if (!cleanTitle) {
      errors.newReleaseTitle = 'Enter a title for the new release.';
    } else if (cleanTitle.length > 100) {
      errors.newReleaseTitle = 'Release title must be 100 characters or fewer.';
    }
    const year = Number(params.newReleaseYear);
    if (!Number.isFinite(year) || year < 1900 || year > 2100) {
      errors.newReleaseYear = 'Enter a release year between 1900 and 2100.';
    }
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface StudioProfileFieldErrors {
  displayName?: string;
  website?: string;
}

export function validateStudioProfileFields(params: {
  displayName: string;
  website?: string;
}): { valid: boolean; errors: StudioProfileFieldErrors } {
  const errors: StudioProfileFieldErrors = {};
  const cleanName = params.displayName.trim();
  if (!cleanName) {
    errors.displayName = 'Enter your artist or label display name.';
  } else if (cleanName.length > 80) {
    errors.displayName = 'Display name must be 80 characters or fewer.';
  }
  const cleanSite = (params.website || '').trim();
  if (cleanSite && !/^https?:\/\/.+/i.test(cleanSite)) {
    errors.website = 'Website must start with http:// or https://.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export interface StudioArtistFieldErrors {
  name?: string;
}

export function validateStudioArtistFields(params: {
  name: string;
}): { valid: boolean; errors: StudioArtistFieldErrors } {
  const errors: StudioArtistFieldErrors = {};
  const cleanName = params.name.trim();
  if (!cleanName) {
    errors.name = 'Enter the artist name.';
  } else if (cleanName.length > 80) {
    errors.name = 'Artist name must be 80 characters or fewer.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export interface StudioAlbumFieldErrors {
  title?: string;
  artist?: string;
  releaseYear?: string;
}

export function validateStudioAlbumFields(params: {
  title: string;
  artistId: string;
  releaseYear: string;
}): { valid: boolean; errors: StudioAlbumFieldErrors } {
  const errors: StudioAlbumFieldErrors = {};
  const cleanTitle = params.title.trim();
  if (!cleanTitle) {
    errors.title = 'Enter a release title.';
  } else if (cleanTitle.length > 100) {
    errors.title = 'Release title must be 100 characters or fewer.';
  }
  if (!params.artistId.trim()) {
    errors.artist = 'Select a primary artist.';
  }
  const year = Number(params.releaseYear);
  if (!Number.isFinite(year) || year < 1900 || year > 2100) {
    errors.releaseYear = 'Enter a release year between 1900 and 2100.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}


