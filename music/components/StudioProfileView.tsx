import {
  BadgeCheck,
  Building2,
  Edit3,
  ExternalLink,
  Globe,
  MapPin,
  Music,
  UserRound,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  MusicAccount,
  MusicAccountSocialLinks,
  MusicAlbum,
  MusicArtist,
  MusicCollaboration,
  MusicTrack,
} from '@/src/types/music';
import { formatPlayCount, formatUseCount } from '@/src/utils/musicLogic';

interface StudioProfileViewProps {
  authUser: User;
  account: MusicAccount | null;
  tracks: MusicTrack[];
  albums: MusicAlbum[];
  artists: MusicArtist[];
  collaborations: MusicCollaboration[];
  incomingCollaborations: MusicCollaboration[];
  onEditProfile: () => void;
  onNavigateSection: (section: 'catalog' | 'releases' | 'artists' | 'collaborations' | 'splits') => void;
}

const SOCIAL_LABELS: Array<{ key: keyof MusicAccountSocialLinks; label: string }> = [
  { key: 'spotify', label: 'Spotify' },
  { key: 'appleMusic', label: 'Apple Music' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'x', label: 'X' },
];

function safeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.includes('.')) return `https://${trimmed}`;
  return null;
}

export function StudioProfileView({
  authUser,
  account,
  tracks,
  albums,
  artists,
  collaborations,
  incomingCollaborations,
  onEditProfile,
  onNavigateSection,
}: StudioProfileViewProps) {
  const totalPlays = tracks.reduce((sum, t) => sum + (t.playCount || 0), 0);
  const totalUses = tracks.reduce((sum, t) => sum + (t.useCount || 0), 0);
  const uniqueCollaborators = new Set<string>();
  for (const c of collaborations) uniqueCollaborators.add(c.collaboratorEmail.toLowerCase());
  for (const c of incomingCollaborations) {
    if (c.status === 'accepted') uniqueCollaborators.add(c.ownerUid);
  }

  const displayName = account?.displayName || authUser.displayName || 'Creator Studio';
  const avatarUrl = account?.logoUrl || authUser.photoURL || '';
  const initials = displayName.trim().charAt(0).toUpperCase() || 'C';
  const websiteUrl = safeExternalUrl(account?.website);
  const activeSocials = SOCIAL_LABELS.map(({ key, label }) => ({
    key,
    label,
    raw: account?.socialLinks?.[key]?.trim() || '',
    href: safeExternalUrl(account?.socialLinks?.[key]),
  })).filter((item) => Boolean(item.raw));

  if (!account) {
    return (
      <section className="rounded-2xl border border-white/8 bg-[#10151F] px-6 py-16 text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/12 text-cyan-300 border border-cyan-400/20">
          <UserRound className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="font-display text-lg font-bold text-white">
            Create your creator profile
          </h2>
          <p className="text-sm text-slate-400">
            Set up your solo artist or record label identity, bio, location, artwork, and streaming links. Your profile is kept separate from studio settings.
          </p>
        </div>
        <button
          type="button"
          onClick={onEditProfile}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors"
        >
          <Building2 className="h-4 w-4" aria-hidden="true" />
          Set up studio profile
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Banner + Identity Card */}
      <section className="overflow-hidden rounded-2xl border border-white/8 bg-[#10151F]">
        <div className="relative h-36 sm:h-48 w-full bg-gradient-to-br from-[#0F2433] via-[#131D2D] to-[#0B1019] overflow-hidden">
          {account.bannerUrl ? (
            <img
              src={account.bannerUrl}
              alt={`${displayName} banner`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover opacity-85"
            />
          ) : (
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_30%,rgba(6,182,212,0.18),transparent_55%),radial-gradient(circle_at_85%_65%,rgba(16,185,129,0.12),transparent_50%)]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#10151F] via-[#10151F]/30 to-transparent" />
        </div>

        <div className="px-5 pb-6 sm:px-8 sm:pb-8">
          <div className="-mt-12 sm:-mt-14 relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col sm:flex-row sm:items-end gap-4 min-w-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="h-24 w-24 sm:h-28 sm:w-28 shrink-0 rounded-2xl object-cover border-4 border-[#10151F] bg-[#0D111A]"
                />
              ) : (
                <div className="flex h-24 w-24 sm:h-28 sm:w-28 shrink-0 items-center justify-center rounded-2xl border-4 border-[#10151F] bg-cyan-500/15 text-3xl font-display font-bold text-cyan-200">
                  {initials}
                </div>
              )}

              <div className="min-w-0 space-y-1.5 sm:pb-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-display text-2xl font-bold text-white truncate">
                    {displayName}
                  </h2>
                  {account.verified && (
                    <BadgeCheck
                      className="h-5 w-5 text-cyan-400 shrink-0"
                      aria-label="Verified creator"
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                  <span className="font-medium text-cyan-300">
                    {account.type === 'label' ? 'Record label' : 'Solo artist'}
                  </span>
                  {account.primaryGenre && (
                    <span className="inline-flex items-center gap-1.5">
                      <Music className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      {account.primaryGenre}
                    </span>
                  )}
                  {account.location && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      {account.location}
                    </span>
                  )}
                  {account.verified && (
                    <span className="text-emerald-400">Verified catalog</span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onEditProfile}
              className="min-h-[40px] shrink-0 inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              Edit profile
            </button>
          </div>

          {account.bio ? (
            <p className="mt-5 max-w-3xl text-sm leading-relaxed text-slate-300 whitespace-pre-line">
              {account.bio}
            </p>
          ) : (
            <p className="mt-5 text-sm text-slate-500">
              No bio added yet. Add a short story about your sound, roster, or label.
            </p>
          )}
        </div>
      </section>

      {/* Studio KPIs */}
      <section className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigateSection('catalog')}
          className="rounded-xl border border-white/8 bg-[#10151F] p-4 text-left hover:border-white/20 cursor-pointer transition-colors"
        >
          <p className="text-xs text-slate-400">Songs</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-white tabular-nums">
            {tracks.length}
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigateSection('releases')}
          className="rounded-xl border border-white/8 bg-[#10151F] p-4 text-left hover:border-white/20 cursor-pointer transition-colors"
        >
          <p className="text-xs text-slate-400">Releases</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-white tabular-nums">
            {albums.length}
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigateSection('artists')}
          className="rounded-xl border border-white/8 bg-[#10151F] p-4 text-left hover:border-white/20 cursor-pointer transition-colors"
        >
          <p className="text-xs text-slate-400">Artists</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-white tabular-nums">
            {artists.length}
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigateSection('collaborations')}
          className="rounded-xl border border-white/8 bg-[#10151F] p-4 text-left hover:border-white/20 cursor-pointer transition-colors"
        >
          <p className="text-xs text-slate-400">Collaborators</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-white tabular-nums">
            {uniqueCollaborators.size}
          </p>
        </button>
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 text-left">
          <p className="text-xs text-slate-400">Total plays</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-white tabular-nums">
            {formatPlayCount(totalPlays).replace(' plays', '')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateSection('splits')}
          className="rounded-xl border border-white/8 bg-[#10151F] p-4 text-left hover:border-white/20 cursor-pointer transition-colors"
        >
          <p className="text-xs text-slate-400">Post uses</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-cyan-300 tabular-nums">
            {formatUseCount(totalUses).replace(' uses', '').replace(' use', '')}
          </p>
        </button>
      </section>

      {/* Details & Links */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="min-w-0 rounded-xl border border-white/8 bg-[#10151F] p-5 sm:p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-white">Creator details</h3>
          <dl className="divide-y divide-white/6 text-sm">
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="shrink-0 text-slate-400">Account type</dt>
              <dd className="min-w-0 text-right font-medium text-white truncate">
                {account.type === 'label' ? 'Record label' : 'Solo artist'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="shrink-0 text-slate-400">Primary genre</dt>
              <dd className="min-w-0 text-right font-medium text-white truncate">
                {account.primaryGenre || 'Not set'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="shrink-0 text-slate-400">Location</dt>
              <dd className="min-w-0 text-right font-medium text-white truncate">
                {account.location || 'Not set'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="shrink-0 text-slate-400">Account email</dt>
              <dd className="min-w-0 text-right font-mono text-xs text-slate-300 truncate">
                {authUser.email || 'Signed in'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="shrink-0 text-slate-400">Verification</dt>
              <dd className={account.verified ? 'font-medium text-emerald-400' : 'text-slate-400'}>
                {account.verified ? 'Verified' : 'Standard creator'}
              </dd>
            </div>
          </dl>
        </section>

        <section className="min-w-0 rounded-xl border border-white/8 bg-[#10151F] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-base font-bold text-white">Website &amp; social links</h3>
            <button
              type="button"
              onClick={onEditProfile}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer shrink-0"
            >
              Manage
            </button>
          </div>

          {!websiteUrl && activeSocials.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">
              Add your website, Spotify, Apple Music, YouTube, Instagram, or X profile so collaborators and labels can verify your catalog.
            </p>
          ) : (
            <ul className="divide-y divide-white/6 text-sm">
              {websiteUrl && (
                <li className="flex items-center justify-between gap-4 py-3">
                  <span className="inline-flex shrink-0 items-center gap-2 text-slate-400">
                    <Globe className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    Website
                  </span>
                  <a
                    href={websiteUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex min-w-0 items-center justify-end gap-1.5 text-cyan-300 hover:text-cyan-200"
                  >
                    <span className="truncate">{account.website}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                </li>
              )}
              {activeSocials.map((item) => (
                <li key={item.key} className="flex items-center justify-between gap-4 py-3">
                  <span className="shrink-0 text-slate-400">{item.label}</span>
                  {item.href ? (
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex min-w-0 items-center justify-end gap-1.5 text-cyan-300 hover:text-cyan-200"
                    >
                      <span className="truncate">{item.raw}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="min-w-0 text-right text-slate-200 truncate">{item.raw}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
