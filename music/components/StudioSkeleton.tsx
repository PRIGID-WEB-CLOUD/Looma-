import { Music } from 'lucide-react';

function Bone({ className }: { className: string }) {
  return <div aria-hidden="true" className={`rounded-md looma-shimmer ${className}`} />;
}

/**
 * Full-app professional studio shell skeleton rendered while Firebase Auth initializes.
 * Geometry mirrors the authenticated sidebar, top bar, KPI strip, quick actions, and catalog table.
 */
export function StudioShellSkeleton() {
  return (
    <div
      className="min-h-dvh overflow-x-clip bg-[#090C11] text-slate-100 flex"
      role="status"
      aria-live="polite"
      aria-label="Loading Looma Music Studio"
    >
      {/* Left Sidebar Skeleton */}
      <aside className="hidden lg:flex w-64 shrink-0 border-r border-white/8 bg-[#0D111A] flex-col justify-between sticky top-0 h-dvh">
        <div>
          <div className="flex items-center gap-2.5 px-5 py-5 border-b border-white/8">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-400/20">
              <Music className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-display text-[15px] font-bold tracking-tight text-white whitespace-nowrap">
              Looma Music Studio
            </span>
          </div>

          <div className="px-3 py-4 space-y-1.5">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
                  idx === 0 ? 'bg-cyan-500/[0.06]' : ''
                }`}
              >
                <Bone className="h-4 w-4 shrink-0 rounded" />
                <div className="flex-1 space-y-1.5 min-w-0">
                  <Bone className={`h-3 ${idx % 3 === 0 ? 'w-28' : idx % 2 === 0 ? 'w-24' : 'w-20'}`} />
                  {idx < 9 && <Bone className="h-2 w-32 opacity-60" />}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-white/8 p-4 space-y-3">
          <div className="flex items-center gap-3">
            <Bone className="h-9 w-9 rounded-full shrink-0" />
            <div className="flex-1 space-y-1.5">
              <Bone className="h-3 w-28" />
              <Bone className="h-2.5 w-18 opacity-70" />
            </div>
          </div>
          <Bone className="h-9 w-full rounded-lg" />
        </div>
      </aside>

      {/* Main Content Skeleton */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-white/8 bg-[#090C11]/90 backdrop-blur-md looma-safe-top">
          <div className="flex items-center justify-between gap-4 px-3.5 py-3 sm:px-6 sm:py-3.5 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <Bone className="lg:hidden h-9 w-9 rounded-lg shrink-0" />
              <div className="space-y-1.5">
                <Bone className="h-4 w-28 sm:w-36" />
                <Bone className="h-2.5 w-36 sm:w-44 opacity-70" />
              </div>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <Bone className="h-9 w-9 rounded-lg" />
              <Bone className="h-9 w-28 sm:w-32 rounded-lg" />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-6xl space-y-6 px-3.5 py-5 sm:px-6 sm:py-6 lg:px-8">
          <StudioContentSkeleton variant="overview" />
        </main>
      </div>
      <span className="sr-only">Loading Looma Music Studio workspace</span>
    </div>
  );
}

export type StudioSkeletonVariant =
  | 'overview'
  | 'table'
  | 'cards'
  | 'wallet'
  | 'profile'
  | 'settings';

/**
 * Section-aware content skeleton rendered while studio data is syncing from Firestore.
 */
export function StudioContentSkeleton({ variant }: { variant: StudioSkeletonVariant }) {
  if (variant === 'cards') {
    return (
      <div className="space-y-5" aria-hidden="true">
        <div className="flex items-center justify-between gap-3">
          <Bone className="h-4 w-64" />
          <Bone className="h-9 w-28 rounded-lg" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden"
            >
              <div className="flex items-center gap-4 p-4">
                <Bone className="h-16 w-16 shrink-0 rounded-lg" />
                <div className="flex-1 space-y-2 min-w-0">
                  <Bone className="h-3.5 w-32" />
                  <Bone className="h-3 w-24 opacity-80" />
                  <Bone className="h-2.5 w-28 opacity-60" />
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-white/6 px-4 py-3">
                <Bone className="h-3 w-20" />
                <div className="flex items-center gap-2">
                  <Bone className="h-7 w-7 rounded-md" />
                  <Bone className="h-7 w-7 rounded-md" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'wallet') {
    return (
      <div className="space-y-6" aria-hidden="true">
        {/* Sub-tab bar */}
        <div className="flex gap-2 border-b border-white/8 pb-3">
          <Bone className="h-8 w-28 rounded-lg" />
          <Bone className="h-8 w-32 rounded-lg" />
          <Bone className="h-8 w-32 rounded-lg" />
          <Bone className="h-8 w-28 rounded-lg" />
        </div>

        {/* KPI strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="rounded-xl border border-white/8 bg-[#10151F] p-5 space-y-3">
              <Bone className="h-3 w-24" />
              <Bone className="h-7 w-32" />
              <Bone className="h-2.5 w-28 opacity-70" />
            </div>
          ))}
        </div>

        {/* Readiness + Ledger */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-white/8 bg-[#10151F] p-5 space-y-4">
            <Bone className="h-4 w-36" />
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="flex items-center gap-3">
                <Bone className="h-5 w-5 rounded-full shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Bone className="h-3 w-28" />
                  <Bone className="h-2.5 w-40 opacity-60" />
                </div>
              </div>
            ))}
          </div>
          <div className="lg:col-span-2 rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
            <div className="border-b border-white/8 px-5 py-4 flex items-center justify-between">
              <Bone className="h-4 w-40" />
              <Bone className="h-8 w-24 rounded-lg" />
            </div>
            <div className="divide-y divide-white/6">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="space-y-1.5 flex-1">
                    <Bone className="h-3.5 w-48" />
                    <Bone className="h-2.5 w-64 max-w-full opacity-60" />
                  </div>
                  <Bone className="h-4 w-20 shrink-0" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'profile') {
    return (
      <div className="space-y-6" aria-hidden="true">
        <div className="overflow-hidden rounded-2xl border border-white/8 bg-[#10151F]">
          <Bone className="h-40 sm:h-48 w-full rounded-none" />
          <div className="px-5 pb-6 sm:px-8 sm:pb-8">
            <div className="-mt-12 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex items-end gap-4">
                <Bone className="h-24 w-24 sm:h-28 sm:w-28 rounded-2xl border-4 border-[#10151F] shrink-0" />
                <div className="space-y-2 pb-1">
                  <Bone className="h-6 w-44" />
                  <Bone className="h-3 w-56 opacity-70" />
                </div>
              </div>
              <Bone className="h-10 w-28 rounded-lg" />
            </div>
            <div className="mt-5 space-y-2">
              <Bone className="h-3 w-full max-w-xl" />
              <Bone className="h-3 w-3/4 max-w-md opacity-70" />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="rounded-xl border border-white/8 bg-[#10151F] p-4 space-y-2">
              <Bone className="h-3 w-16" />
              <Bone className="h-6 w-12" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'settings') {
    return (
      <div className="space-y-6 max-w-4xl" aria-hidden="true">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="rounded-xl border border-white/8 bg-[#10151F] p-6 space-y-5">
            <div className="space-y-1.5">
              <Bone className="h-4 w-36" />
              <Bone className="h-3 w-72 max-w-full opacity-70" />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Bone className="h-10 w-full rounded-lg" />
              <Bone className="h-10 w-full rounded-lg" />
              <Bone className="h-10 w-full rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div className="space-y-5" aria-hidden="true">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Bone className="h-10 w-full rounded-lg sm:col-span-2" />
          <Bone className="h-10 w-full rounded-lg" />
          <Bone className="h-10 w-full rounded-lg" />
        </div>
        <div className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
          <div className="border-b border-white/8 px-5 py-3 flex items-center justify-between gap-4">
            <Bone className="h-3 w-20" />
            <Bone className="h-3 w-16 hidden md:block" />
            <Bone className="h-3 w-16" />
            <Bone className="h-3 w-14" />
          </div>
          <div className="divide-y divide-white/6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <Bone className="h-10 w-10 rounded-lg shrink-0" />
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <Bone className={`h-3.5 ${idx % 2 === 0 ? 'w-40' : 'w-32'}`} />
                    <Bone className="h-2.5 w-28 opacity-70" />
                  </div>
                </div>
                <Bone className="h-3 w-16 hidden sm:block shrink-0" />
                <Bone className="h-3 w-12 shrink-0" />
                <div className="flex items-center gap-1.5 shrink-0">
                  <Bone className="h-8 w-8 rounded-lg" />
                  <Bone className="h-8 w-8 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Default: overview
  return (
    <div className="space-y-6" aria-hidden="true">
      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 space-y-3">
            <Bone className="h-3 w-24" />
            <Bone className="h-7 w-20" />
            <Bone className="h-2.5 w-32 max-w-full opacity-70" />
          </div>
        ))}
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <Bone key={idx} className="h-[42px] w-full rounded-xl" />
        ))}
      </div>

      {/* Top Tracks Table */}
      <div className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
        <div className="border-b border-white/8 px-5 py-4 flex items-center justify-between">
          <Bone className="h-4 w-28" />
          <Bone className="h-3 w-16" />
        </div>
        <div className="divide-y divide-white/6">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="px-5 py-3.5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <Bone className="h-10 w-10 rounded-lg shrink-0" />
                <div className="space-y-1.5 min-w-0 flex-1">
                  <Bone className={`h-3.5 ${idx % 2 === 0 ? 'w-44' : 'w-36'}`} />
                  <Bone className="h-2.5 w-28 opacity-70" />
                </div>
              </div>
              <Bone className="h-3 w-16 hidden md:block shrink-0" />
              <Bone className="h-3 w-16 shrink-0" />
              <Bone className="h-3 w-12 hidden sm:block shrink-0" />
              <div className="flex items-center gap-1.5 shrink-0">
                <Bone className="h-8 w-8 rounded-lg" />
                <Bone className="h-8 w-8 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
