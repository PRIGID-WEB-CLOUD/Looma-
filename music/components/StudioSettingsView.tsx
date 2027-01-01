import { Bell, LogOut, RotateCcw, SlidersHorizontal, Volume2 } from 'lucide-react';
import type {
  CountryAvailabilityMode,
  MusicCollaborationRole,
  MusicGenre,
  MusicMood,
  StudioCurrency,
  StudioPreferences,
} from '@/src/types/music';
import {
  MUSIC_COLLABORATION_ROLES,
  MUSIC_GENRES,
  MUSIC_MOODS,
  STUDIO_CURRENCIES,
} from '@/src/types/music';
import {
  DEFAULT_STUDIO_PREFERENCES,
  formatSplitRole,
} from '@/src/utils/musicSplitsLogic';

interface StudioSettingsViewProps {
  userEmail: string;
  preferences: StudioPreferences;
  onChangePreferences: (next: StudioPreferences) => void;
  onNavigateWalletTax?: () => void;
  onSignOut: () => void;
  signingOut?: boolean;
}

export function StudioSettingsView({
  userEmail,
  preferences,
  onChangePreferences,
  onNavigateWalletTax,
  onSignOut,
  signingOut = false,
}: StudioSettingsViewProps) {
  const update = <K extends keyof StudioPreferences>(
    key: K,
    value: StudioPreferences[K]
  ) => {
    onChangePreferences({ ...preferences, [key]: value });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Release Defaults */}
      <section className="rounded-xl border border-white/8 bg-[#10151F] p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/12 text-cyan-300">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-white">Release defaults</h3>
              <p className="text-xs text-slate-400">
                Pre-fill new song uploads with your preferred metadata and territory rule.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onChangePreferences({ ...DEFAULT_STUDIO_PREFERENCES })}
            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 text-xs font-medium text-slate-300 hover:border-white/25 hover:text-white cursor-pointer transition-colors shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Default genre</span>
            <select
              value={preferences.defaultGenre}
              onChange={(e) => update('defaultGenre', e.target.value as MusicGenre)}
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            >
              {MUSIC_GENRES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Default mood</span>
            <select
              value={preferences.defaultMood}
              onChange={(e) => update('defaultMood', e.target.value as MusicMood)}
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            >
              {MUSIC_MOODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Default availability</span>
            <select
              value={preferences.defaultCountryMode}
              onChange={(e) =>
                update('defaultCountryMode', e.target.value as CountryAvailabilityMode)
              }
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            >
              <option value="worldwide">Worldwide</option>
              <option value="allow">Allow selected countries</option>
              <option value="block">Block selected countries</option>
            </select>
          </label>
        </div>
      </section>

      {/* Split & Payout Display Defaults */}
      <section className="rounded-xl border border-white/8 bg-[#10151F] p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-white">
              Split &amp; payout display defaults
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Used when creating new revenue split sheets and estimate previews.
            </p>
          </div>
          {onNavigateWalletTax && (
            <button
              type="button"
              onClick={onNavigateWalletTax}
              className="min-h-[34px] inline-flex items-center justify-center rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-3 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/15 cursor-pointer transition-colors shrink-0"
            >
              Manage tax &amp; payout schedule
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Display currency</span>
            <select
              value={preferences.defaultCurrency}
              onChange={(e) => update('defaultCurrency', e.target.value as StudioCurrency)}
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            >
              {STUDIO_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Default owner role</span>
            <select
              value={preferences.defaultOwnerRole}
              onChange={(e) =>
                update('defaultOwnerRole', e.target.value as MusicCollaborationRole)
              }
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            >
              {MUSIC_COLLABORATION_ROLES.map((role) => (
                <option key={role} value={role}>
                  {formatSplitRole(role)}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Default label / imprint</span>
            <input
              type="text"
              value={preferences.defaultLabelName}
              onChange={(e) => update('defaultLabelName', e.target.value.slice(0, 80))}
              placeholder="Optional imprint name"
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
          </label>
        </div>
      </section>

      {/* Notifications */}
      <section className="rounded-xl border border-white/8 bg-[#10151F] p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-300">
            <Bell className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-white">Notifications</h3>
            <p className="text-xs text-slate-400">
              Choose which studio updates appear while you work in your workspace.
            </p>
          </div>
        </div>

        <div className="divide-y divide-white/6">
          {[
            {
              key: 'notifyOnReviewDecision' as const,
              title: 'Catalog review updates',
              desc: 'Notify when uploaded tracks are approved, rejected, or removed.',
            },
            {
              key: 'notifyOnCollabInvite' as const,
              title: 'Collaboration invitations',
              desc: 'Highlight incoming co-artist, producer, and songwriter invites.',
            },
            {
              key: 'notifyOnSplitUpdate' as const,
              title: 'Revenue split changes',
              desc: 'Alert when a split sheet is updated or locked for a shared track.',
            },
          ].map((item) => {
            const enabled = preferences[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 py-3.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white">{item.title}</p>
                  <p className="text-xs text-slate-400">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => update(item.key, !enabled)}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                    enabled ? 'bg-cyan-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Playback Preferences */}
      <section className="rounded-xl border border-white/8 bg-[#10151F] p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-300">
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-white">Preview playback</h3>
            <p className="text-xs text-slate-400">
              Control default audio volume and looping inside the Studio player bar.
            </p>
          </div>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 sm:items-center">
          <label className="block space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">Default preview volume</span>
              <span className="font-mono text-cyan-300 tabular-nums">
                {Math.round(preferences.defaultPreviewVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={preferences.defaultPreviewVolume}
              onChange={(e) =>
                update('defaultPreviewVolume', Math.max(0, Math.min(1, Number(e.target.value))))
              }
              className="w-full accent-cyan-500 cursor-pointer"
            />
          </label>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-white">Auto-loop previews</p>
              <p className="text-xs text-slate-400">Repeat tracks while auditing clips.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.autoLoopPreviews}
              onClick={() => update('autoLoopPreviews', !preferences.autoLoopPreviews)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                preferences.autoLoopPreviews ? 'bg-cyan-500' : 'bg-white/15'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                  preferences.autoLoopPreviews ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Account Session */}
      <section className="rounded-xl border border-white/8 bg-[#10151F] p-5 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 min-w-0">
          <h3 className="font-display text-base font-bold text-white">Account session</h3>
          <p className="text-xs text-slate-400 break-words">
            Signed in as <span className="font-mono text-slate-200 break-all">{userEmail}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          disabled={signingOut}
          className="min-h-[40px] shrink-0 inline-flex items-center justify-center gap-2 rounded-lg border border-white/12 bg-white/[0.03] px-4 text-xs font-semibold text-slate-200 hover:border-rose-400/40 hover:text-rose-200 disabled:opacity-50 cursor-pointer transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          Sign out
        </button>
      </section>
    </div>
  );
}
