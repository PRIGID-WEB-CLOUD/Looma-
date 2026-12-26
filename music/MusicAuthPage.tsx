import { Loader2, Music } from 'lucide-react';
import studioHeroImg from '../src/assets/images/music_auth_studio_hero_1798161964091.jpg';

interface MusicAuthPageProps {
  busy: boolean;
  error: string | null;
  onGoogleSignIn: () => void;
  onDismissError: () => void;
}

export function MusicAuthPage({
  busy,
  error,
  onGoogleSignIn,
  onDismissError,
}: MusicAuthPageProps) {
  return (
    <div className="min-h-dvh overflow-x-clip bg-[#090C11] text-slate-100 grid lg:grid-cols-[1.15fr_0.85fr]">
      {/* Left Editorial Studio Panel */}
      <section className="relative hidden lg:flex flex-col justify-between gap-8 overflow-y-auto bg-slate-950 p-10 xl:p-14">
        <img
          src={studioHeroImg}
          alt="Recording studio mixing console and microphone"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#090C11] via-[#090C11]/55 to-[#090C11]/35"
        />

        <div className="relative z-10 flex items-center gap-2.5 shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-300 backdrop-blur-sm border border-cyan-400/25">
            <Music className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            Looma Music Studio
          </span>
        </div>

        <div className="relative z-10 max-w-xl space-y-6">
          <div className="space-y-3">
            <h1 className="font-display text-3xl xl:text-[2.75rem] font-bold leading-[1.12] tracking-tight text-white [text-wrap:balance]">
              Manage your catalog and reach creators on Looma.
            </h1>
            <p className="text-[15px] leading-relaxed text-slate-200/90 max-w-lg">
              Upload rights-cleared masters, organize albums and label rosters, control country availability, and track how your tracks perform inside Looma posts.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-6 border-t border-white/15 pt-6">
            <div className="min-w-0">
              <p className="font-mono text-xs text-cyan-300 tabular-nums">01</p>
              <p className="mt-1 text-sm font-semibold text-white">Upload masters</p>
              <p className="mt-0.5 text-xs text-slate-300">
                Dedicated cloud storage for lossless and MP3 files
              </p>
            </div>
            <div className="min-w-0">
              <p className="font-mono text-xs text-cyan-300 tabular-nums">02</p>
              <p className="mt-1 text-sm font-semibold text-white">Set territory</p>
              <p className="mt-0.5 text-xs text-slate-300">
                Worldwide release or custom allow and block lists
              </p>
            </div>
            <div className="min-w-0">
              <p className="font-mono text-xs text-cyan-300 tabular-nums">03</p>
              <p className="mt-1 text-sm font-semibold text-white">Track reach</p>
              <p className="mt-0.5 text-xs text-slate-300">
                Monitor clip plays, post uses, and approval status
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Right Authentication Panel */}
      <section className="min-w-0 flex flex-col justify-between gap-6 p-5 sm:p-10 lg:p-12 xl:p-16 looma-safe-top looma-safe-bottom">
        {/* Mobile Brand Header */}
        <div className="flex items-center gap-2.5 lg:hidden shrink-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-400/25">
            <Music className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white truncate">
            Looma Music Studio
          </span>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-4 sm:py-8 lg:py-0">
          <div className="space-y-7 sm:space-y-8">
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-cyan-400">
                Artist and Label Portal
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                Sign in to your Creator Studio
              </h2>
              <p className="text-sm leading-relaxed text-slate-400">
                Use your Google account to access your artist catalog, label roster, releases, and analytics.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs leading-relaxed text-rose-200"
              >
                <span className="min-w-0 break-words">{error}</span>
                <button
                  type="button"
                  onClick={onDismissError}
                  className="shrink-0 font-semibold text-rose-300 hover:text-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="space-y-4">
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={busy}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-3 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090C11] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                {busy ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin text-slate-700" aria-hidden="true" />
                ) : (
                  <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                )}
                <span>{busy ? 'Signing in...' : 'Continue with Google'}</span>
              </button>

              <p className="text-center text-xs text-slate-500">
                Allow pop-ups in your browser if the sign-in window does not open automatically.
              </p>
            </div>

            <div className="divide-y divide-white/8 border-y border-white/8">
              <div className="flex items-start justify-between gap-4 py-3.5">
                <div>
                  <p className="text-xs font-semibold text-white">Solo Artist</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Publish singles, EPs, and albums directly under your artist profile.
                  </p>
                </div>
              </div>
              <div className="flex items-start justify-between gap-4 py-3.5">
                <div>
                  <p className="text-xs font-semibold text-white">Record Label</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Manage multiple artists, shared credits, and territory rules in one workspace.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 shrink-0">
          <span>Looma Music Studio</span>
          <span>Rights-cleared distribution</span>
        </footer>
      </section>
    </div>
  );
}
