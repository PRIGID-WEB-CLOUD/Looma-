import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BarChart3,
  Building2,
  Check,
  Disc3,
  DollarSign,
  Edit3,
  Handshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Music,
  Pause,
  PieChart,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Repeat,
  Search,
  Settings,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import type {
  MusicAccount,
  MusicAccountSocialLinks,
  MusicAccountType,
  MusicAlbum,
  MusicArtist,
  MusicCollaboration,
  MusicCollaborationRole,
  MusicGenre,
  MusicManager,
  MusicManagerRole,
  MusicManagerStatus,
  MusicMonetizationConfig,
  MusicPayoutMethod,
  MusicPayoutMethodType,
  MusicPayoutRecord,
  MusicPostUsage,
  MusicReleaseType,
  MusicSplitEntry,
  MusicSplitSheet,
  MusicSplitSheetStatus,
  MusicTaxProfile,
  MusicTrack,
  MusicTrackMonthStat,
  MusicTrackStatus,
  MusicUploadPayload,
  StudioCurrency,
  StudioPreferences,
} from '@/src/types/music';
import { MUSIC_GENRES } from '@/src/types/music';
import {
  cancelMusicPayout,
  createMusicAlbum,
  createMusicArtist,
  createMusicCollaboration,
  createMusicManager,
  createMusicPayoutMethod,
  createMusicTrack,
  deleteMusicAlbum,
  deleteMusicArtist,
  deleteMusicCollaboration,
  deleteMusicManager,
  deleteMusicPayoutMethod,
  deleteMusicSplitSheet,
  deleteMusicTrack,
  fetchIncomingMusicCollaborations,
  fetchIncomingMusicManagerInvites,
  fetchMusicMonetizationConfig,
  fetchMusicPostsForTracks,
  fetchMyMusicAccount,
  fetchMyMusicAlbums,
  fetchMyMusicArtists,
  fetchMyMusicCollaborations,
  fetchMyMusicManagers,
  fetchMyMusicPayoutMethods,
  fetchMyMusicPayouts,
  fetchMyMusicSplitSheets,
  fetchMyMusicTaxProfile,
  fetchMyMusicTrackMonths,
  fetchMyUploadedTracks,
  fetchSharedMusicSplitSheets,
  requestMusicPayout,
  respondToMusicCollaboration,
  respondToMusicManagerInvite,
  saveMusicAccount,
  saveMusicSplitSheet,
  saveMusicTaxProfile,
  setDefaultMusicPayoutMethod,
  updateMusicAlbum,
  updateMusicArtist,
  updateMusicCollaboration,
  updateMusicManager,
  updateMusicPayoutMethod,
  updateMusicTrack,
} from '@/src/services/music';
import { auth } from '@/src/services/firebase';
import {
  filterMusicTracks,
  formatCountryAvailabilitySummary,
  formatPlayCount,
  formatTrackDuration,
  formatUseCount,
} from '@/src/utils/musicLogic';
import {
  applySafeAudioVolume,
  classifyAudioPlaybackError,
  configureInlineAudioElement,
  seekAudioIfReady,
  setAudioSourceIfChanged,
} from '@/src/utils/musicPlayback';
import {
  DEFAULT_STUDIO_PREFERENCES,
  isExactHundred,
  normalizeCollaboratorEmail,
} from '@/src/utils/musicSplitsLogic';
import defaultCoverImg from '../src/assets/images/music_default_cover_1798161965224.jpg';
import { MusicAuthPage } from './MusicAuthPage';
import { AnalyticsView } from './components/AnalyticsView';
import { CollaborationsView } from './components/CollaborationsView';
import { FullScreenSplitForm } from './components/FullScreenSplitForm';
import {
  FullScreenAlbumForm,
  FullScreenArtistForm,
  FullScreenCollaborationForm,
  FullScreenProfileForm,
} from './components/FullScreenStudioForms';
import { FullScreenTrackForm } from './components/FullScreenTrackForm';
import { ManagersView } from './components/ManagersView';
import { MusicPostsView } from './components/MusicPostsView';
import { PostAnalyticsView } from './components/PostAnalyticsView';
import { RevenueSplitsView } from './components/RevenueSplitsView';
import { RevenueView } from './components/RevenueView';
import { StreamsView } from './components/StreamsView';
import { StudioProfileView } from './components/StudioProfileView';
import { StudioSettingsView } from './components/StudioSettingsView';
import {
  StudioContentSkeleton,
  StudioShellSkeleton,
  type StudioSkeletonVariant,
} from './components/StudioSkeleton';
import { WalletView } from './components/WalletView';

type StudioSection =
  | 'overview'
  | 'profile'
  | 'catalog'
  | 'releases'
  | 'artists'
  | 'posts'
  | 'post_analytics'
  | 'streams'
  | 'revenue'
  | 'splits'
  | 'collaborations'
  | 'wallet'
  | 'managers'
  | 'settings';
type SortOption = 'latest' | 'plays' | 'uses' | 'title';

const PREFS_STORAGE_KEY = 'looma_music_studio_prefs_v1';

function loadStudioPreferences(): StudioPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STUDIO_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<StudioPreferences>;
    return {
      ...DEFAULT_STUDIO_PREFERENCES,
      ...parsed,
      defaultPreviewVolume:
        typeof parsed.defaultPreviewVolume === 'number' &&
        Number.isFinite(parsed.defaultPreviewVolume)
          ? Math.max(0, Math.min(1, parsed.defaultPreviewVolume))
          : DEFAULT_STUDIO_PREFERENCES.defaultPreviewVolume,
    };
  } catch {
    return { ...DEFAULT_STUDIO_PREFERENCES };
  }
}

const STATUS_META: Record<MusicTrackStatus, { label: string; className: string }> = {
  pending: { label: 'Pending review', className: 'text-amber-300' },
  approved: { label: 'Approved', className: 'text-emerald-400' },
  rejected: { label: 'Rejected', className: 'text-rose-400' },
  removed: { label: 'Removed', className: 'text-slate-400' },
};

const NAV_ITEMS: Array<{
  id: StudioSection;
  label: string;
  subtitle?: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', subtitle: 'Music performance', icon: LayoutDashboard },
  { id: 'profile', label: 'Artist profile', subtitle: 'Manage public identity', icon: UserRound },
  { id: 'catalog', label: 'Music library', subtitle: 'Uploaded songs', icon: Music },
  { id: 'releases', label: 'Releases', subtitle: 'Albums, singles and EPs', icon: Disc3 },
  { id: 'posts', label: 'Music posts', subtitle: 'Published music content', icon: Sparkles },
  { id: 'post_analytics', label: 'Post analytics', subtitle: 'Music usage across posts', icon: BarChart3 },
  { id: 'streams', label: 'Streams', subtitle: 'Qualified and verified plays', icon: Radio },
  { id: 'revenue', label: 'Revenue', subtitle: 'Earnings and reports', icon: DollarSign },
  { id: 'splits', label: 'Revenue splits', subtitle: 'Collaborator allocation', icon: PieChart },
  { id: 'wallet', label: 'Wallet', subtitle: 'Balance and payouts', icon: Wallet },
  { id: 'managers', label: 'Managers', subtitle: 'Authorized team members', icon: ShieldCheck },
  { id: 'artists', label: 'Artists', icon: Users },
  { id: 'collaborations', label: 'Collaborations', icon: Handshake },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SECTION_TITLES: Record<StudioSection, string> = {
  overview: 'Overview',
  profile: 'Artist profile',
  catalog: 'Music library',
  releases: 'Releases',
  artists: 'Artists',
  posts: 'Music posts',
  post_analytics: 'Post analytics',
  streams: 'Streams',
  revenue: 'Revenue',
  splits: 'Revenue splits',
  collaborations: 'Collaborations',
  wallet: 'Wallet',
  managers: 'Managers',
  settings: 'Studio settings',
};

const SECTION_SUBTITLES: Record<StudioSection, string> = {
  overview: 'Music performance',
  profile: 'Manage public identity',
  catalog: 'Uploaded songs',
  releases: 'Albums, singles and EPs',
  artists: 'Manage artists on your roster',
  posts: 'Published music content',
  post_analytics: 'Music usage across posts',
  streams: 'Qualified and verified plays',
  revenue: 'Earnings and reports',
  splits: 'Collaborator allocation',
  collaborations: 'Invitations & song credits',
  wallet: 'Balance, payouts, ledger & tax',
  managers: 'Authorized team members',
  settings: 'Studio preferences',
};

function getSectionSkeletonVariant(section: StudioSection): StudioSkeletonVariant {
  if (section === 'overview') return 'overview';
  if (section === 'wallet') return 'wallet';
  if (section === 'profile') return 'profile';
  if (section === 'settings') return 'settings';
  if (section === 'releases' || section === 'artists') return 'cards';
  return 'table';
}

export function MusicManagerApp() {
  const [authUser, setAuthUser] = useState<User | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Studio preferences (persisted in localStorage)
  const [preferences, setPreferences] = useState<StudioPreferences>(() =>
    typeof window !== 'undefined'
      ? loadStudioPreferences()
      : { ...DEFAULT_STUDIO_PREFERENCES }
  );

  // Studio entities
  const [account, setAccount] = useState<MusicAccount | null>(null);
  const [artists, setArtists] = useState<MusicArtist[]>([]);
  const [albums, setAlbums] = useState<MusicAlbum[]>([]);
  const [myTracks, setMyTracks] = useState<MusicTrack[]>([]);
  const [myCollaborations, setMyCollaborations] = useState<MusicCollaboration[]>([]);
  const [incomingCollaborations, setIncomingCollaborations] = useState<MusicCollaboration[]>([]);
  const [mySplitSheets, setMySplitSheets] = useState<MusicSplitSheet[]>([]);
  const [sharedSplitSheets, setSharedSplitSheets] = useState<MusicSplitSheet[]>([]);
  const [musicPosts, setMusicPosts] = useState<MusicPostUsage[]>([]);
  const [myManagers, setMyManagers] = useState<MusicManager[]>([]);
  const [incomingManagerInvites, setIncomingManagerInvites] = useState<MusicManager[]>([]);
  const [payoutMethods, setPayoutMethods] = useState<MusicPayoutMethod[]>([]);
  const [payouts, setPayouts] = useState<MusicPayoutRecord[]>([]);
  const [taxProfile, setTaxProfile] = useState<MusicTaxProfile | null>(null);
  const [monetizationConfig, setMonetizationConfig] = useState<MusicMonetizationConfig | null>(null);
  const [trackMonths, setTrackMonths] = useState<MusicTrackMonthStat[]>([]);
  const [loadingStudio, setLoadingStudio] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Navigation & filters
  const [activeSection, setActiveSection] = useState<StudioSection>('overview');
  const [walletInitialTab, setWalletInitialTab] = useState<
    'overview' | 'payouts' | 'methods' | 'tax'
  >('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<MusicTrackStatus | 'All'>('All');
  const [genreFilter, setGenreFilter] = useState<MusicGenre | 'All'>('All');
  const [artistFilter, setArtistFilter] = useState<string>('All');
  const [albumFilter, setAlbumFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<SortOption>('latest');

  // Inline delete confirm IDs (avoid window.confirm)
  const [confirmDeleteTrackId, setConfirmDeleteTrackId] = useState<string | null>(null);
  const [confirmDeleteAlbumId, setConfirmDeleteAlbumId] = useState<string | null>(null);
  const [confirmDeleteArtistId, setConfirmDeleteArtistId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Persistent bottom audio player (mobile + desktop safe)
  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isLooping, setIsLooping] = useState(preferences.autoLoopPreviews);
  const [volume, setVolume] = useState(preferences.defaultPreviewVolume);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playRequestIdRef = useRef(0);

  // Full-screen form modals
  const [profileFormOpen, setProfileFormOpen] = useState(false);
  const [artistFormOpen, setArtistFormOpen] = useState(false);
  const [editingArtist, setEditingArtist] = useState<MusicArtist | null>(null);
  const [albumFormOpen, setAlbumFormOpen] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState<MusicAlbum | null>(null);
  const [trackFormOpen, setTrackFormOpen] = useState(false);
  const [editingTrack, setEditingTrack] = useState<MusicTrack | null>(null);
  const [collabFormOpen, setCollabFormOpen] = useState(false);
  const [editingCollab, setEditingCollab] = useState<MusicCollaboration | null>(null);
  const [splitFormOpen, setSplitFormOpen] = useState(false);
  const [editingSplitSheet, setEditingSplitSheet] = useState<MusicSplitSheet | null>(null);
  const [initialSplitTrack, setInitialSplitTrack] = useState<MusicTrack | null>(null);

  const handleUpdatePreferences = useCallback((next: StudioPreferences) => {
    setPreferences(next);
    setVolume(next.defaultPreviewVolume);
    setIsLooping(next.autoLoopPreviews);
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const loadStudioData = useCallback(async (user: User) => {
    setLoadingStudio(true);
    setStudioError(null);
    const uid = user.uid;
    const email = user.email ? normalizeCollaboratorEmail(user.email) : '';
    try {
      const [
        acctRes,
        artistsRes,
        albumsRes,
        tracksRes,
        collabsRes,
        incomingRes,
        splitsRes,
        sharedSplitsRes,
        managersRes,
        incomingMgrRes,
        payoutMethodsRes,
        payoutsRes,
        taxProfileRes,
        monetizationConfigRes,
        trackMonthsRes,
      ] = await Promise.allSettled([
        fetchMyMusicAccount(uid),
        fetchMyMusicArtists(uid),
        fetchMyMusicAlbums(uid),
        fetchMyUploadedTracks(uid),
        fetchMyMusicCollaborations(uid),
        email && user.emailVerified
          ? fetchIncomingMusicCollaborations(email)
          : Promise.resolve<MusicCollaboration[]>([]),
        fetchMyMusicSplitSheets(uid),
        email && user.emailVerified
          ? fetchSharedMusicSplitSheets(email)
          : Promise.resolve<MusicSplitSheet[]>([]),
        fetchMyMusicManagers(uid),
        email && user.emailVerified
          ? fetchIncomingMusicManagerInvites(email)
          : Promise.resolve<MusicManager[]>([]),
        fetchMyMusicPayoutMethods(uid),
        fetchMyMusicPayouts(uid),
        fetchMyMusicTaxProfile(uid),
        fetchMusicMonetizationConfig(),
        fetchMyMusicTrackMonths(uid),
      ]);

      if (acctRes.status === 'fulfilled') setAccount(acctRes.value);
      if (artistsRes.status === 'fulfilled') setArtists(artistsRes.value);
      if (albumsRes.status === 'fulfilled') setAlbums(albumsRes.value);
      if (tracksRes.status === 'fulfilled') {
        setMyTracks(tracksRes.value);
        if (tracksRes.value.length > 0) {
          void fetchMusicPostsForTracks(tracksRes.value)
            .then((postsList) => setMusicPosts(postsList))
            .catch(() => setMusicPosts([]));
        } else {
          setMusicPosts([]);
        }
      }
      if (collabsRes.status === 'fulfilled') setMyCollaborations(collabsRes.value);
      if (incomingRes.status === 'fulfilled') setIncomingCollaborations(incomingRes.value);
      if (splitsRes.status === 'fulfilled') setMySplitSheets(splitsRes.value);
      if (sharedSplitsRes.status === 'fulfilled') setSharedSplitSheets(sharedSplitsRes.value);
      if (managersRes.status === 'fulfilled') setMyManagers(managersRes.value);
      if (incomingMgrRes.status === 'fulfilled') setIncomingManagerInvites(incomingMgrRes.value);
      if (payoutMethodsRes.status === 'fulfilled') setPayoutMethods(payoutMethodsRes.value);
      if (payoutsRes.status === 'fulfilled') setPayouts(payoutsRes.value);
      if (taxProfileRes.status === 'fulfilled') setTaxProfile(taxProfileRes.value);
      if (monetizationConfigRes.status === 'fulfilled') {
        setMonetizationConfig(monetizationConfigRes.value);
      }
      if (trackMonthsRes.status === 'fulfilled') setTrackMonths(trackMonthsRes.value);

      if (tracksRes.status === 'rejected') {
        setStudioError('Unable to load your uploaded songs right now.');
      }
    } finally {
      setLoadingStudio(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (authUser) {
      void loadStudioData(authUser);
    } else {
      setAccount(null);
      setArtists([]);
      setAlbums([]);
      setMyTracks([]);
      setMyCollaborations([]);
      setIncomingCollaborations([]);
      setMySplitSheets([]);
      setSharedSplitSheets([]);
      setMusicPosts([]);
      setMyManagers([]);
      setIncomingManagerInvites([]);
      setPayoutMethods([]);
      setPayouts([]);
      setTaxProfile(null);
      setCurrentTrack(null);
      setIsPlaying(false);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.removeAttribute('data-track-src');
      }
    }
  }, [authReady, authUser, loadStudioData]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (audioRef.current) {
      applySafeAudioVolume(audioRef.current, volume, isMuted);
      audioRef.current.loop = isLooping;
    }
  }, [isMuted, volume, isLooping]);

  useEffect(() => {
    return () => {
      playRequestIdRef.current += 1;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.removeAttribute('data-track-src');
      }
    };
  }, []);

  const studioStats = useMemo(() => {
    const totalPlays = myTracks.reduce((sum, t) => sum + (t.playCount || 0), 0);
    const totalUses = myTracks.reduce((sum, t) => sum + (t.useCount || 0), 0);
    const pendingCount = myTracks.filter((t) => (t.status || 'pending') === 'pending').length;
    const approvedCount = myTracks.filter((t) => t.status === 'approved').length;
    const incomingPendingCount = incomingCollaborations.filter(
      (c) => c.status === 'invited'
    ).length;
    const activeCollabCount =
      myCollaborations.filter((c) => c.status === 'accepted').length +
      incomingCollaborations.filter((c) => c.status === 'accepted').length;
    const balancedSplitsCount = mySplitSheets.filter(
      (s) => isExactHundred(s.totalMasterPct) && isExactHundred(s.totalPublishingPct)
    ).length;
    return {
      totalSongs: myTracks.length,
      pendingCount,
      approvedCount,
      totalPlays,
      totalUses,
      incomingPendingCount,
      activeCollabCount,
      balancedSplitsCount,
    };
  }, [myTracks, myCollaborations, incomingCollaborations, mySplitSheets]);

  const visibleTracks = useMemo(() => {
    return filterMusicTracks(myTracks, {
      query: searchQuery,
      genre: genreFilter,
      status: statusFilter,
      artistId: artistFilter === 'All' ? undefined : artistFilter,
      albumId: albumFilter === 'All' ? undefined : albumFilter,
      sortBy,
    });
  }, [myTracks, searchQuery, genreFilter, statusFilter, artistFilter, albumFilter, sortBy]);

  const albumSongCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of myTracks) {
      if (t.albumId) counts.set(t.albumId, (counts.get(t.albumId) || 0) + 1);
    }
    return counts;
  }, [myTracks]);

  const artistSongCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of myTracks) {
      if (t.artistId) counts.set(t.artistId, (counts.get(t.artistId) || 0) + 1);
    }
    return counts;
  }, [myTracks]);

  const splitSheetByTrackId = useMemo(() => {
    const map = new Map<string, MusicSplitSheet>();
    for (const s of mySplitSheets) map.set(s.trackId, s);
    return map;
  }, [mySplitSheets]);

  const topOverviewTracks = useMemo(
    () =>
      [...myTracks]
        .sort(
          (a, b) =>
            (b.playCount || 0) + (b.useCount || 0) * 10 -
            ((a.playCount || 0) + (a.useCount || 0) * 10)
        )
        .slice(0, 5),
    [myTracks]
  );

  // Playback handler
  const handlePlayToggle = (track: MusicTrack) => {
    const el = audioRef.current;
    if (!el) return;
    configureInlineAudioElement(el);
    setPlaybackError(null);

    if (currentTrack?.id === track.id && isPlaying) {
      playRequestIdRef.current += 1;
      el.pause();
      setIsPlaying(false);
      return;
    }

    if (!track.audioUrl?.trim()) {
      setPlaybackError('This track does not have a playable audio URL.');
      setIsPlaying(false);
      return;
    }

    const requestId = ++playRequestIdRef.current;
    const sourceChanged = setAudioSourceIfChanged(el, track.audioUrl);
    if (sourceChanged || currentTrack?.id !== track.id) {
      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.durationSeconds || 0);
    }

    applySafeAudioVolume(el, volume, isMuted);
    el.loop = isLooping;

    void el
      .play()
      .then(() => {
        if (playRequestIdRef.current !== requestId) return;
        setIsPlaying(true);
        setPlaybackError(null);
      })
      .catch((err: unknown) => {
        if (playRequestIdRef.current !== requestId) return;
        const classified = classifyAudioPlaybackError(err);
        if (classified.ignored) return;
        setPlaybackError(classified.message);
        setIsPlaying(false);
      });
  };

  const skipTrack = (dir: -1 | 1) => {
    const list = activeSection === 'overview' ? topOverviewTracks : visibleTracks;
    if (!list.length || !currentTrack) return;
    const idx = list.findIndex((t) => t.id === currentTrack.id);
    const nextIdx = (idx + dir + list.length) % list.length;
    handlePlayToggle(list[nextIdx]);
  };

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      setActiveSection('overview');
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/popup-blocked') {
        setAuthError('Pop-up was blocked by your browser. Allow pop-ups for this site and try again.');
      } else if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in was cancelled before completing.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setMobileNavOpen(false);
    } finally {
      setAuthBusy(false);
    }
  };

  // Profile / Studio Account save
  const handleSaveProfile = async (input: {
    id?: string;
    type: MusicAccountType;
    displayName: string;
    bio?: string;
    logoUrl?: string;
    bannerUrl?: string;
    website?: string;
    location?: string;
    primaryGenre?: MusicGenre;
    socialLinks?: MusicAccountSocialLinks;
  }) => {
    const saved = await saveMusicAccount(input);
    setAccount(saved);
    if (artists.length === 0) {
      const primary = await createMusicArtist({
        accountId: saved.id,
        name: saved.displayName,
        primaryGenre: saved.primaryGenre || preferences.defaultGenre,
      });
      setArtists([primary]);
    }
    setNotice(
      saved.type === 'label'
        ? 'Label profile saved.'
        : 'Creator profile saved.'
    );
  };

  // Artist CRUD
  const openArtistForm = (existing?: MusicArtist) => {
    if (!account) {
      setProfileFormOpen(true);
      return;
    }
    setEditingArtist(existing || null);
    setArtistFormOpen(true);
  };

  const handleSaveArtist = async (input: {
    name: string;
    bio?: string;
    avatarUrl?: string;
    primaryGenre: MusicGenre;
  }) => {
    if (!account) return;
    if (editingArtist) {
      await updateMusicArtist(editingArtist.id, input);
      setArtists((prev) =>
        prev
          .map((a) =>
            a.id === editingArtist.id
              ? { ...a, ...input, updatedAtMs: Date.now() }
              : a
          )
          .sort((a, b) => a.name.localeCompare(b.name))
      );
      setNotice('Artist updated.');
    } else {
      const created = await createMusicArtist({
        accountId: account.id,
        ...input,
      });
      setArtists((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setNotice('Artist added to roster.');
    }
  };

  const handleDeleteArtist = async (artistId: string) => {
    setDeletingId(artistId);
    try {
      await deleteMusicArtist(artistId);
      setArtists((prev) => prev.filter((a) => a.id !== artistId));
      setConfirmDeleteArtistId(null);
      setNotice('Artist removed from roster.');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Unable to delete artist.');
    } finally {
      setDeletingId(null);
    }
  };

  // Release / Album CRUD
  const openAlbumForm = (existing?: MusicAlbum) => {
    if (!account) {
      setProfileFormOpen(true);
      return;
    }
    if (artists.length === 0) {
      openArtistForm();
      return;
    }
    setEditingAlbum(existing || null);
    setAlbumFormOpen(true);
  };

  const handleCreateAlbumInline = async (input: {
    artistId: string;
    artistName: string;
    title: string;
    releaseType: MusicReleaseType;
    releaseYear: number;
    coverUrl: string;
    genre: MusicGenre;
  }): Promise<MusicAlbum> => {
    if (!account) {
      throw new Error('Create a studio profile before creating a release.');
    }
    const created = await createMusicAlbum({
      accountId: account.id,
      ...input,
    });
    setAlbums((prev) => [created, ...prev]);
    return created;
  };

  const handleSaveAlbum = async (input: {
    artistId: string;
    artistName: string;
    title: string;
    releaseType: MusicReleaseType;
    releaseYear: number;
    coverUrl: string;
    genre: MusicGenre;
    selectedTrackIds?: string[];
  }) => {
    if (!account) return;
    const { selectedTrackIds, ...albumFields } = input;
    let savedAlbumId: string;
    if (editingAlbum) {
      await updateMusicAlbum(editingAlbum.id, albumFields);
      savedAlbumId = editingAlbum.id;
      setAlbums((prev) =>
        prev.map((al) =>
          al.id === editingAlbum.id ? { ...al, ...albumFields, updatedAtMs: Date.now() } : al
        )
      );
      setNotice('Release updated.');
    } else {
      const created = await createMusicAlbum({
        accountId: account.id,
        ...albumFields,
      });
      savedAlbumId = created.id;
      setAlbums((prev) => [created, ...prev]);
      setNotice('Release created.');
    }

    if (selectedTrackIds) {
      const targetSet = new Set(selectedTrackIds);
      const tracksToUpdate = myTracks.filter((track) => {
        const isSelected = targetSet.has(track.id);
        const wasInAlbum = track.albumId === savedAlbumId;
        return (isSelected && !wasInAlbum) || (!isSelected && wasInAlbum);
      });
      for (const track of tracksToUpdate) {
        const shouldAttach = targetSet.has(track.id);
        const updated = await updateMusicTrack(
          track.id,
          {
            albumId: shouldAttach ? savedAlbumId : '',
            album: shouldAttach ? albumFields.title : '',
          },
          track
        );
        setMyTracks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      }
    }
  };

  const handleDeleteAlbum = async (albumId: string) => {
    setDeletingId(albumId);
    try {
      await deleteMusicAlbum(albumId);
      setAlbums((prev) => prev.filter((a) => a.id !== albumId));
      setConfirmDeleteAlbumId(null);
      setNotice('Release removed.');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Unable to delete release.');
    } finally {
      setDeletingId(null);
    }
  };

  // Track CRUD (+ optional inline split sheet & collab invites)
  const openTrackForm = (existing?: MusicTrack) => {
    if (!account && !existing) {
      setProfileFormOpen(true);
      return;
    }
    setEditingTrack(existing || null);
    setTrackFormOpen(true);
  };

  const handleSaveTrack = async (
    payload: MusicUploadPayload,
    initialSplitEntries: MusicSplitEntry[] | null
  ) => {
    if (editingTrack) {
      const updated = await updateMusicTrack(editingTrack.id, payload, editingTrack);
      setMyTracks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setNotice(
        updated.status === 'pending' && editingTrack.status === 'approved'
          ? 'Song updated and queued for re-approval.'
          : 'Song details updated.'
      );
      return;
    }

    const created = await createMusicTrack(payload);
    setMyTracks((prev) => [created, ...prev]);

    if (initialSplitEntries && initialSplitEntries.length > 0) {
      try {
        const sheet = await saveMusicSplitSheet({
          trackId: created.id,
          trackTitle: created.title,
          artist: created.artist,
          accountId: account?.id,
          currency: preferences.defaultCurrency,
          status: initialSplitEntries.length > 1 ? 'pending_confirmations' : 'draft',
          entries: initialSplitEntries,
          isExisting: false,
        });
        setMySplitSheets((prev) => [sheet, ...prev.filter((s) => s.trackId !== sheet.trackId)]);

        // Also send collaboration invites for non-owner entries
        const ownerEmail = normalizeCollaboratorEmail(authUser?.email || '');
        const invitedEntries = initialSplitEntries.filter(
          (entry) =>
            !entry.isOwner &&
            normalizeCollaboratorEmail(entry.email) &&
            normalizeCollaboratorEmail(entry.email) !== ownerEmail
        );
        const createdCollabs: MusicCollaboration[] = [];
        for (const entry of invitedEntries) {
          try {
            const c = await createMusicCollaboration({
              ownerName: account?.displayName || authUser?.displayName || 'Creator',
              accountId: account?.id,
              trackId: created.id,
              trackTitle: created.title,
              albumId: created.albumId,
              albumTitle: created.album,
              collaboratorName: entry.name,
              collaboratorEmail: entry.email,
              role: entry.role,
              masterSplitPct: entry.masterPct,
              publishingSplitPct: entry.publishingPct,
            });
            createdCollabs.push(c);
          } catch {
            // Non-blocking if individual invite fails
          }
        }
        if (createdCollabs.length > 0) {
          setMyCollaborations((prev) => [...createdCollabs, ...prev]);
        }
      } catch {
        setStudioError('Song uploaded, but initial split sheet could not be saved.');
      }
    }

    setActiveSection('catalog');
    setNotice('Song uploaded and submitted for approval.');
  };

  const handleDeleteTrack = async (trackId: string) => {
    setDeletingId(trackId);
    try {
      await deleteMusicTrack(trackId);
      setMyTracks((prev) => prev.filter((t) => t.id !== trackId));
      setConfirmDeleteTrackId(null);
      if (currentTrack?.id === trackId) {
        audioRef.current?.pause();
        setIsPlaying(false);
        setCurrentTrack(null);
      }
      setNotice('Song deleted.');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Unable to delete song.');
    } finally {
      setDeletingId(null);
    }
  };

  // Collaborations CRUD
  const openCollabForm = (existing?: MusicCollaboration) => {
    setEditingCollab(existing || null);
    setCollabFormOpen(true);
  };

  const handleSaveCollaboration = async (input: {
    trackId?: string;
    trackTitle?: string;
    albumId?: string;
    albumTitle?: string;
    collaboratorName: string;
    collaboratorEmail: string;
    role: MusicCollaborationRole;
    masterSplitPct: number;
    publishingSplitPct: number;
    notes?: string;
  }) => {
    if (editingCollab) {
      await updateMusicCollaboration(editingCollab.id, input);
      setMyCollaborations((prev) =>
        prev.map((c) =>
          c.id === editingCollab.id ? { ...c, ...input, updatedAtMs: Date.now() } : c
        )
      );
      setNotice('Collaboration updated.');
    } else {
      const created = await createMusicCollaboration({
        ownerName: account?.displayName || authUser?.displayName || 'Creator',
        accountId: account?.id,
        ...input,
      });
      setMyCollaborations((prev) => [created, ...prev]);
      setNotice(`Invitation sent to ${created.collaboratorName}.`);
    }
  };

  const handleDeleteCollaboration = async (collabId: string) => {
    try {
      await deleteMusicCollaboration(collabId);
      setMyCollaborations((prev) => prev.filter((c) => c.id !== collabId));
      setNotice('Collaboration removed.');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Unable to remove collaboration.');
    }
  };

  const handleRespondInvitation = async (
    collabId: string,
    decision: 'accepted' | 'declined'
  ) => {
    try {
      await respondToMusicCollaboration(collabId, decision);
      setIncomingCollaborations((prev) =>
        prev.map((c) =>
          c.id === collabId ? { ...c, status: decision, updatedAtMs: Date.now() } : c
        )
      );
      setNotice(decision === 'accepted' ? 'Collaboration accepted.' : 'Invitation declined.');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Unable to respond to invitation.');
    }
  };

  // Revenue Splits CRUD
  const openCreateSplitForm = (track?: MusicTrack) => {
    if (track) {
      const existing = splitSheetByTrackId.get(track.id);
      if (existing) {
        setEditingSplitSheet(existing);
        setInitialSplitTrack(null);
      } else {
        setEditingSplitSheet(null);
        setInitialSplitTrack(track);
      }
    } else {
      setEditingSplitSheet(null);
      setInitialSplitTrack(myTracks[0] || null);
    }
    setSplitFormOpen(true);
  };

  const openEditSplitForm = (sheet: MusicSplitSheet) => {
    setEditingSplitSheet(sheet);
    setInitialSplitTrack(null);
    setSplitFormOpen(true);
  };

  const handleSaveSplitSheet = async (input: {
    trackId: string;
    trackTitle: string;
    artist: string;
    currency: StudioCurrency;
    status: MusicSplitSheetStatus;
    entries: MusicSplitEntry[];
    notes?: string;
    isExisting: boolean;
  }) => {
    const saved = await saveMusicSplitSheet({
      ...input,
      accountId: account?.id,
    });
    setMySplitSheets((prev) => [
      saved,
      ...prev.filter((s) => s.trackId !== saved.trackId),
    ]);
    setNotice(
      saved.status === 'locked'
        ? `Split sheet for "${saved.trackTitle}" locked.`
        : `Split sheet saved for "${saved.trackTitle}".`
    );
  };

  const handleLockSplitSheet = async (sheet: MusicSplitSheet) => {
    try {
      const locked = await saveMusicSplitSheet({
        trackId: sheet.trackId,
        trackTitle: sheet.trackTitle,
        artist: sheet.artist,
        accountId: sheet.accountId || account?.id,
        currency: sheet.currency,
        status: 'locked',
        entries: sheet.entries,
        notes: sheet.notes,
        isExisting: true,
      });
      setMySplitSheets((prev) =>
        prev.map((s) => (s.trackId === locked.trackId ? locked : s))
      );
      setNotice(`Split sheet for "${locked.trackTitle}" is now locked.`);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Unable to lock split sheet.');
    }
  };

  const handleDeleteSplitSheet = async (trackId: string) => {
    try {
      await deleteMusicSplitSheet(trackId);
      setMySplitSheets((prev) => prev.filter((s) => s.trackId !== trackId));
      setNotice('Split sheet deleted.');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Unable to delete split sheet.');
    }
  };

  // Auth loading gate — professional full-shell skeleton matching workspace layout
  if (!authReady) {
    return <StudioShellSkeleton />;
  }

  // Dedicated Authentication Page (no back arrow)
  if (!authUser) {
    return (
      <MusicAuthPage
        busy={authBusy}
        error={authError}
        onGoogleSignIn={() => void handleSignIn()}
        onDismissError={() => setAuthError(null)}
      />
    );
  }

  const userInitial = (account?.displayName || authUser.displayName || authUser.email || 'C')
    .trim()
    .charAt(0)
    .toUpperCase();

  const renderTrackRow = (track: MusicTrack, showManageActions: boolean) => {
    const status = STATUS_META[track.status || (track.isLegacy ? 'approved' : 'pending')];
    const isActive = currentTrack?.id === track.id && isPlaying;
    const hasSplit = splitSheetByTrackId.has(track.id);
    return (
      <tr key={track.id} className="hover:bg-white/[0.025] transition-colors">
        <td className="px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => handlePlayToggle(track)}
              aria-label={isActive ? `Pause ${track.title}` : `Play ${track.title}`}
              className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-900 cursor-pointer"
            >
              <img
                src={track.coverUrl || defaultCoverImg}
                alt={track.title}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.src = defaultCoverImg;
                }}
                className="h-full w-full object-cover"
              />
              <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-90 hover:opacity-100">
                {isActive ? (
                  <Pause className="h-4 w-4 fill-white" />
                ) : (
                  <Play className="h-4 w-4 fill-white ml-0.5" />
                )}
              </span>
            </button>
            <div className="min-w-0 max-w-[165px] sm:max-w-none">
              <p className="truncate text-sm font-semibold text-white">{track.title}</p>
              <p className="truncate text-xs text-slate-400">
                {track.artist}
                {track.album ? ` · ${track.album}` : ''}
              </p>
              <p className="sm:hidden mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums truncate">
                {formatPlayCount(track.playCount || 0)} plays · {formatUseCount(track.useCount || 0)} uses
              </p>
              {track.reviewNote && track.status === 'rejected' && (
                <p className="mt-0.5 text-[11px] text-rose-300 truncate max-w-xs">
                  Note: {track.reviewNote}
                </p>
              )}
            </div>
          </div>
        </td>
        <td className="hidden md:table-cell px-4 py-3 text-xs text-slate-300 whitespace-nowrap">
          {track.genre}
        </td>
        <td className="hidden lg:table-cell px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
          {formatCountryAvailabilitySummary(track.countryAvailability)}
        </td>
        <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
          <span className={status.className}>{status.label}</span>
        </td>
        <td className="hidden sm:table-cell px-4 py-3 text-right font-mono text-xs text-slate-300 tabular-nums whitespace-nowrap">
          {formatPlayCount(track.playCount || 0)}
        </td>
        <td className="hidden sm:table-cell px-4 py-3 text-right font-mono text-xs text-cyan-300 tabular-nums whitespace-nowrap">
          {formatUseCount(track.useCount || 0)}
        </td>
        <td className="hidden xl:table-cell px-4 py-3 text-right font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
          {formatTrackDuration(track.durationSeconds || 0)}
        </td>
        {showManageActions && (
          <td className="px-4 py-3 sm:px-5 text-right whitespace-nowrap">
            {confirmDeleteTrackId === track.id ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleDeleteTrack(track.id)}
                  disabled={deletingId === track.id}
                  className="min-h-[30px] rounded-md bg-rose-500 px-2.5 text-[11px] font-semibold text-white hover:bg-rose-400 cursor-pointer"
                >
                  {deletingId === track.id ? 'Removing...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTrackId(null)}
                  className="min-h-[30px] rounded-md border border-white/10 px-2 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openCreateSplitForm(track)}
                  title={hasSplit ? 'Manage revenue splits' : 'Set revenue splits'}
                  aria-label={`Revenue splits for ${track.title}`}
                  className={`h-8 w-8 inline-flex items-center justify-center rounded-lg cursor-pointer transition-colors ${
                    hasSplit
                      ? 'text-cyan-300 hover:bg-cyan-500/15'
                      : 'text-slate-400 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <PieChart className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => openTrackForm(track)}
                  aria-label={`Edit ${track.title}`}
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-white/8 hover:text-white cursor-pointer transition-colors"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTrackId(track.id)}
                  aria-label={`Delete ${track.title}`}
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </td>
        )}
      </tr>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0D111A] looma-safe-top looma-safe-bottom">
      <div className="overflow-y-auto overscroll-contain">
        {/* Brand Wordmark (No back arrow) */}
        <div className="flex items-center justify-between px-5 py-5 border-b border-white/8">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-400/20">
              <Music className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-display text-[15px] font-bold tracking-tight text-white truncate whitespace-nowrap">
              Looma Music Studio
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="px-3 py-4 space-y-1" aria-label="Studio navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const showInviteCount =
              item.id === 'collaborations' &&
              studioStats.incomingPendingCount > 0 &&
              preferences.notifyOnCollabInvite;
            const showManagerInviteCount =
              item.id === 'managers' &&
              incomingManagerInvites.filter((m) => m.status === 'invited').length > 0;
            const pendingMgrCount = incomingManagerInvites.filter(
              (m) => m.status === 'invited'
            ).length;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id);
                  if (item.id === 'wallet') setWalletInitialTab('overview');
                  setMobileNavOpen(false);
                }}
                className={`w-full min-h-[38px] flex items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left cursor-pointer transition-colors ${
                  active
                    ? 'bg-cyan-500/12 text-cyan-300'
                    : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium leading-tight">
                      {item.label}
                    </span>
                    {item.subtitle && (
                      <span className="block truncate text-[10px] text-slate-500 leading-tight mt-0.5">
                        {item.subtitle}
                      </span>
                    )}
                  </span>
                </span>
                {showInviteCount && (
                  <span className="font-mono text-[11px] font-semibold text-amber-300 tabular-nums shrink-0">
                    {studioStats.incomingPendingCount}
                  </span>
                )}
                {showManagerInviteCount && (
                  <span className="font-mono text-[11px] font-semibold text-cyan-300 tabular-nums shrink-0">
                    {pendingMgrCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Account Footer (links to dedicated Profile page) */}
      <div className="border-t border-white/8 p-4 space-y-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            setActiveSection('profile');
            setMobileNavOpen(false);
          }}
          className="w-full flex items-center gap-3 min-w-0 rounded-lg p-1.5 -m-1.5 hover:bg-white/[0.04] text-left cursor-pointer transition-colors"
        >
          {account?.logoUrl || authUser.photoURL ? (
            <img
              src={account?.logoUrl || authUser.photoURL || ''}
              alt={account?.displayName || authUser.displayName || 'Creator'}
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-full object-cover border border-white/10"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-white">
              {userInitial}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">
              {account?.displayName || authUser.displayName || 'Creator account'}
            </p>
            <p className="truncate text-[11px] text-slate-400">
              {account
                ? account.type === 'label'
                  ? 'Record label'
                  : 'Solo artist'
                : 'View profile'}
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          disabled={authBusy}
          className="w-full min-h-[36px] inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-xs font-medium text-slate-300 hover:text-white hover:border-white/20 cursor-pointer transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh overflow-x-clip bg-[#090C11] text-slate-100 flex">
      {/* Shared Inline Audio Element */}
      <audio
        ref={audioRef}
        playsInline
        preload="metadata"
        className="hidden"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onEnded={() => {
          if (!isLooping) setIsPlaying(false);
        }}
        onError={(e) => {
          if (!e.currentTarget.getAttribute('src')) return;
          setPlaybackError('This audio preview could not be loaded.');
          setIsPlaying(false);
        }}
      />

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-white/8 sticky top-0 h-dvh">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full border-r border-white/10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className={`flex-1 min-w-0 flex flex-col ${currentTrack ? 'pb-32 sm:pb-24' : 'pb-10'}`}>
        {/* Top Bar (No back arrow) */}
        <header className="sticky top-0 z-30 border-b border-white/8 bg-[#090C11]/90 backdrop-blur-md looma-safe-top">
          <div className="flex items-center justify-between gap-2.5 sm:gap-4 px-3.5 py-3 sm:px-6 sm:py-3.5 lg:px-8">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:text-white cursor-pointer"
              >
                <Menu className="h-4.5 w-4.5" />
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-base sm:text-lg font-bold text-white truncate whitespace-nowrap leading-tight">
                  {SECTION_TITLES[activeSection]}
                </h1>
                <p className="text-[11px] text-slate-400 truncate leading-tight">
                  {SECTION_SUBTITLES[activeSection]}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {activeSection === 'releases' && (
                <button
                  type="button"
                  onClick={() => openAlbumForm()}
                  className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 px-3.5 text-xs font-semibold text-slate-200 hover:border-white/25 hover:text-white whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  New release
                </button>
              )}
              {activeSection === 'artists' && (
                <button
                  type="button"
                  onClick={() => openArtistForm()}
                  className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 px-3.5 text-xs font-semibold text-slate-200 hover:border-white/25 hover:text-white whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add artist
                </button>
              )}
              {activeSection === 'collaborations' && (
                <button
                  type="button"
                  onClick={() => openCollabForm()}
                  className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 px-3.5 text-xs font-semibold text-slate-200 hover:border-white/25 hover:text-white whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Invite
                </button>
              )}
              {activeSection === 'splits' && myTracks.length > 0 && (
                <button
                  type="button"
                  onClick={() => openCreateSplitForm()}
                  className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 px-3.5 text-xs font-semibold text-slate-200 hover:border-white/25 hover:text-white whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  New split sheet
                </button>
              )}
              <button
                type="button"
                onClick={() => authUser && void loadStudioData(authUser)}
                disabled={loadingStudio}
                title="Refresh studio data"
                aria-label="Refresh studio data"
                className="h-[38px] w-[38px] shrink-0 inline-flex items-center justify-center rounded-lg border border-white/12 text-slate-300 hover:border-white/25 hover:text-white disabled:opacity-50 cursor-pointer transition-colors"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingStudio ? 'animate-spin text-cyan-300' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={() => openTrackForm()}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 sm:px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Upload song
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-6xl space-y-6 px-3.5 py-5 sm:px-6 sm:py-6 lg:px-8">
          {/* Notices */}
          {notice && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-200">
              <span className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                {notice}
              </span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-emerald-300 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {studioError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200"
            >
              <span>{studioError}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => authUser && void loadStudioData(authUser)}
                  className="rounded-md border border-rose-400/35 px-2.5 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/20 cursor-pointer"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => setStudioError(null)}
                  aria-label="Dismiss error"
                  className="text-rose-300 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* First-time Studio Setup Prompt */}
          {!loadingStudio && !account && activeSection !== 'settings' && activeSection !== 'profile' && (
            <section className="rounded-xl border border-cyan-400/25 bg-cyan-500/[0.06] p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <h2 className="font-display text-base font-bold text-white">
                  Finish setting up your studio profile
                </h2>
                <p className="text-xs text-slate-300">
                  Choose whether you release music as a solo artist or manage a multi-artist record label.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileFormOpen(true)}
                className="min-h-[40px] shrink-0 inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors"
              >
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                Set up profile
              </button>
            </section>
          )}

          {/* Section-aware Loading Skeleton (prevents flashing 0s / empty states during fetch) */}
          {loadingStudio && (
            <StudioContentSkeleton variant={getSectionSkeletonVariant(activeSection)} />
          )}

          {/* SECTION: OVERVIEW */}
          {!loadingStudio && activeSection === 'overview' && (
            <div className="space-y-6">
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
                  <p className="text-xs text-slate-400 truncate">Catalog songs</p>
                  <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">
                    {studioStats.totalSongs}
                  </p>
                  <p className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums">
                    {studioStats.approvedCount} approved · {studioStats.pendingCount} pending
                  </p>
                </div>
                <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
                  <p className="text-xs text-slate-400 truncate">Clip plays</p>
                  <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">
                    {studioStats.totalPlays.toLocaleString()}
                  </p>
                  <p className="mt-1 text-[11px] sm:text-xs text-slate-500">Across Looma feed</p>
                </div>
                <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
                  <p className="text-xs text-slate-400 truncate">Post attachments</p>
                  <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-cyan-300 tabular-nums">
                    {studioStats.totalUses.toLocaleString()}
                  </p>
                  <p className="mt-1 text-[11px] sm:text-xs text-slate-500">Active posts using your audio</p>
                </div>
                <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
                  <p className="text-xs text-slate-400 truncate">Splits &amp; collabs</p>
                  <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-emerald-400 tabular-nums">
                    {studioStats.balancedSplitsCount}
                  </p>
                  <p className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums">
                    {studioStats.activeCollabCount} active collabs
                  </p>
                </div>
              </section>

              {/* Quick Actions */}
              <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => openTrackForm()}
                  className="min-h-[42px] flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#10151F] px-3 py-2 text-center text-xs font-semibold text-white hover:border-cyan-400/40 cursor-pointer transition-colors"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
                  <span>Upload song</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('posts')}
                  className="min-h-[42px] flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#10151F] px-3 py-2 text-center text-xs font-semibold text-white hover:border-cyan-400/40 cursor-pointer transition-colors"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
                  <span>Music posts ({musicPosts.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('streams')}
                  className="min-h-[42px] flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#10151F] px-3 py-2 text-center text-xs font-semibold text-white hover:border-cyan-400/40 cursor-pointer transition-colors"
                >
                  <Radio className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                  <span>Streams</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('revenue')}
                  className="min-h-[42px] flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#10151F] px-3 py-2 text-center text-xs font-semibold text-white hover:border-cyan-400/40 cursor-pointer transition-colors"
                >
                  <DollarSign className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                  <span>Revenue</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('wallet')}
                  className="min-h-[42px] flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#10151F] px-3 py-2 text-center text-xs font-semibold text-white hover:border-cyan-400/40 cursor-pointer transition-colors"
                >
                  <Wallet className="h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
                  <span>Wallet</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('managers')}
                  className="min-h-[42px] flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#10151F] px-3 py-2 text-center text-xs font-semibold text-white hover:border-cyan-400/40 cursor-pointer transition-colors"
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
                  <span>Managers</span>
                </button>
              </section>

              {/* Top Tracks */}
              <section className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
                <div className="flex items-center justify-between border-b border-white/8 px-5 py-4">
                  <h2 className="font-display text-base font-bold text-white">Top tracks</h2>
                  <button
                    type="button"
                    onClick={() => setActiveSection('catalog')}
                    className="text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
                  >
                    View all
                  </button>
                </div>
                {topOverviewTracks.length === 0 ? (
                  <div className="px-6 py-12 text-center space-y-3">
                    <p className="text-sm text-slate-400">
                      Your studio catalog is empty. Upload your first song to start reaching Looma posts.
                    </p>
                    <button
                      type="button"
                      onClick={() => openTrackForm()}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Upload song
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-white/8 text-xs font-medium text-slate-400">
                          <th className="px-5 py-3">Song</th>
                          <th className="hidden md:table-cell px-4 py-3">Genre</th>
                          <th className="hidden lg:table-cell px-4 py-3">Territory</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="hidden sm:table-cell px-4 py-3 text-right">Plays</th>
                          <th className="hidden sm:table-cell px-4 py-3 text-right">Uses</th>
                          <th className="hidden xl:table-cell px-4 py-3 text-right">Length</th>
                          <th className="px-5 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/6">
                        {topOverviewTracks.map((t) => renderTrackRow(t, true))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* SECTION: CATALOG */}
          {!loadingStudio && activeSection === 'catalog' && (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[1.4fr_auto_auto_auto_auto_auto]">
                <div className="relative sm:col-span-2 lg:col-span-3 xl:col-span-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search title, artist, album, or genre..."
                    className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#10151F] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                  />
                </div>
                <select
                  value={genreFilter}
                  onChange={(e) => setGenreFilter(e.target.value as MusicGenre | 'All')}
                  aria-label="Filter by genre"
                  className="min-h-[40px] rounded-lg border border-white/10 bg-[#10151F] px-3 text-xs text-slate-200 focus:border-cyan-400/60 focus:outline-none"
                >
                  <option value="All">All genres</option>
                  {MUSIC_GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as MusicTrackStatus | 'All')}
                  aria-label="Filter by status"
                  className="min-h-[40px] rounded-lg border border-white/10 bg-[#10151F] px-3 text-xs text-slate-200 focus:border-cyan-400/60 focus:outline-none"
                >
                  <option value="All">All statuses</option>
                  <option value="pending">Pending review</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="removed">Removed</option>
                </select>
                <select
                  value={artistFilter}
                  onChange={(e) => setArtistFilter(e.target.value)}
                  aria-label="Filter by artist"
                  className="min-h-[40px] rounded-lg border border-white/10 bg-[#10151F] px-3 text-xs text-slate-200 focus:border-cyan-400/60 focus:outline-none"
                >
                  <option value="All">All artists</option>
                  {artists.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <select
                  value={albumFilter}
                  onChange={(e) => setAlbumFilter(e.target.value)}
                  aria-label="Filter by release"
                  className="min-h-[40px] rounded-lg border border-white/10 bg-[#10151F] px-3 text-xs text-slate-200 focus:border-cyan-400/60 focus:outline-none"
                >
                  <option value="All">All releases</option>
                  {albums.map((al) => (
                    <option key={al.id} value={al.id}>
                      {al.title}
                    </option>
                  ))}
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Sort songs"
                  className="min-h-[40px] rounded-lg border border-white/10 bg-[#10151F] px-3 text-xs text-slate-200 focus:border-cyan-400/60 focus:outline-none"
                >
                  <option value="latest">Newest</option>
                  <option value="plays">Most played</option>
                  <option value="uses">Most used</option>
                  <option value="title">Title A–Z</option>
                </select>
              </div>

              {(searchQuery.trim() ||
                genreFilter !== 'All' ||
                statusFilter !== 'All' ||
                artistFilter !== 'All' ||
                albumFilter !== 'All') && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>
                    Showing <strong className="text-white font-mono">{visibleTracks.length}</strong> of{' '}
                    <span className="font-mono">{myTracks.length}</span> tracks
                    {albumFilter !== 'All' && (
                      <>
                        {' '}
                        · Release:{' '}
                        <span className="text-cyan-300">
                          {albums.find((a) => a.id === albumFilter)?.title || albumFilter}
                        </span>
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setGenreFilter('All');
                      setStatusFilter('All');
                      setArtistFilter('All');
                      setAlbumFilter('All');
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-white/12 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-cyan-400/40 hover:text-cyan-200 cursor-pointer"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                    Clear filters
                  </button>
                </div>
              )}

              {visibleTracks.length === 0 ? (
                <div className="rounded-2xl border border-white/8 bg-[#10151F] px-6 py-16 text-center space-y-3">
                  <p className="font-display text-base font-bold text-white">No songs found</p>
                  <p className="text-sm text-slate-400">
                    {activeSection === 'catalog' && myTracks.length === 0
                      ? 'Upload your first track to build your Looma Music catalog.'
                      : 'Try clearing your search or filter selections.'}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-white/8 text-xs font-medium text-slate-400">
                          <th className="px-4 py-3 sm:px-5">Song</th>
                          <th className="hidden md:table-cell px-4 py-3">Genre</th>
                          <th className="hidden lg:table-cell px-4 py-3">Territory</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="hidden sm:table-cell px-4 py-3 text-right">Plays</th>
                          <th className="hidden sm:table-cell px-4 py-3 text-right">Uses</th>
                          <th className="hidden xl:table-cell px-4 py-3 text-right">Length</th>
                          {activeSection === 'catalog' && (
                            <th className="px-4 py-3 sm:px-5 text-right">Actions</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/6">
                        {visibleTracks.map((t) =>
                          renderTrackRow(t, activeSection === 'catalog')
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION: RELEASES */}
          {!loadingStudio && activeSection === 'releases' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-400">
                  Group tracks into singles, EPs, and full albums.
                </p>
                <button
                  type="button"
                  onClick={() => openAlbumForm()}
                  className="sm:hidden min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-semibold text-white shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New release
                </button>
              </div>
              {albums.length === 0 ? (
                <div className="rounded-2xl border border-white/8 bg-[#10151F] px-6 py-16 text-center space-y-4">
                  <Disc3 className="mx-auto h-7 w-7 text-slate-500" aria-hidden="true" />
                  <div className="space-y-1">
                    <h3 className="font-display text-base font-bold text-white">No releases yet</h3>
                    <p className="text-sm text-slate-400">
                      Create your first single, EP, or album to organize your catalog.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAlbumForm()}
                    className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create release
                  </button>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {albums.map((album) => {
                    const count = albumSongCounts.get(album.id) || 0;
                    return (
                      <article
                        key={album.id}
                        className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden flex flex-col"
                      >
                        <div className="flex items-center gap-4 p-4">
                          <img
                            src={album.coverUrl || defaultCoverImg}
                            alt={album.title}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.src = defaultCoverImg;
                            }}
                            className="h-18 w-18 shrink-0 rounded-lg object-cover border border-white/10"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <h3 className="font-display text-sm font-bold text-white truncate">
                              {album.title}
                            </h3>
                            <p className="text-xs text-slate-400 truncate">{album.artistName}</p>
                            <p className="text-[11px] text-slate-500 capitalize">
                              {album.releaseType} · {album.releaseYear} · {count} {count === 1 ? 'track' : 'tracks'}
                            </p>
                          </div>
                        </div>
                        <div className="mt-auto flex items-center justify-between border-t border-white/6 px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setAlbumFilter(album.id);
                              setActiveSection('catalog');
                            }}
                            className="text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
                          >
                            View tracks
                          </button>
                          {confirmDeleteAlbumId === album.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingId === album.id}
                                onClick={() => void handleDeleteAlbum(album.id)}
                                className="rounded bg-rose-500 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAlbumId(null)}
                                className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openAlbumForm(album)}
                                aria-label={`Edit ${album.title}`}
                                className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:bg-white/8 hover:text-white cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAlbumId(album.id)}
                                aria-label={`Delete ${album.title}`}
                                className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SECTION: ARTISTS */}
          {!loadingStudio && activeSection === 'artists' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-400">
                  Manage artists across your solo project or label roster.
                </p>
                <button
                  type="button"
                  onClick={() => openArtistForm()}
                  className="sm:hidden min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-semibold text-white shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add artist
                </button>
              </div>
              {artists.length === 0 ? (
                <div className="rounded-2xl border border-white/8 bg-[#10151F] px-6 py-16 text-center space-y-4">
                  <Users className="mx-auto h-7 w-7 text-slate-500" aria-hidden="true" />
                  <div className="space-y-1">
                    <h3 className="font-display text-base font-bold text-white">No artists added</h3>
                    <p className="text-sm text-slate-400">
                      Add your artist profile or roster members before creating releases.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openArtistForm()}
                    className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add artist
                  </button>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {artists.map((artist) => {
                    const count = artistSongCounts.get(artist.id) || 0;
                    return (
                      <article
                        key={artist.id}
                        className="rounded-xl border border-white/8 bg-[#10151F] p-5 flex flex-col gap-4"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          {artist.avatarUrl ? (
                            <img
                              src={artist.avatarUrl}
                              alt={artist.name}
                              referrerPolicy="no-referrer"
                              className="h-12 w-12 shrink-0 rounded-full object-cover border border-white/10"
                            />
                          ) : (
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 text-base font-bold text-cyan-200">
                              {artist.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <h3 className="font-display text-sm font-bold text-white truncate">
                              {artist.name}
                            </h3>
                            <p className="text-xs text-slate-400">
                              {artist.primaryGenre || 'Music'} · {count} {count === 1 ? 'song' : 'songs'}
                            </p>
                          </div>
                        </div>
                        {artist.bio && (
                          <p className="text-xs text-slate-400 line-clamp-2">{artist.bio}</p>
                        )}
                        <div className="mt-auto flex items-center justify-between pt-2 border-t border-white/6">
                          <button
                            type="button"
                            onClick={() => {
                              setArtistFilter(artist.id);
                              setActiveSection('catalog');
                            }}
                            className="text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
                          >
                            View catalog
                          </button>
                          {confirmDeleteArtistId === artist.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingId === artist.id}
                                onClick={() => void handleDeleteArtist(artist.id)}
                                className="rounded bg-rose-500 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteArtistId(null)}
                                className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openArtistForm(artist)}
                                aria-label={`Edit ${artist.name}`}
                                className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:bg-white/8 hover:text-white cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteArtistId(artist.id)}
                                aria-label={`Delete ${artist.name}`}
                                className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SECTION: COLLABORATIONS */}
          {!loadingStudio && activeSection === 'collaborations' && (
            <CollaborationsView
              myCollaborations={myCollaborations}
              incomingCollaborations={incomingCollaborations}
              onInviteClick={() => openCollabForm()}
              onEditCollaboration={(c) => openCollabForm(c)}
              onDeleteCollaboration={handleDeleteCollaboration}
              onRespondInvitation={handleRespondInvitation}
            />
          )}

          {/* SECTION: REVENUE SPLITS */}
          {!loadingStudio && activeSection === 'splits' && (
            <RevenueSplitsView
              mySplitSheets={mySplitSheets}
              sharedSplitSheets={sharedSplitSheets}
              tracks={myTracks}
              defaultCurrency={preferences.defaultCurrency}
              onCreateSplitSheet={(track) => openCreateSplitForm(track)}
              onEditSplitSheet={(sheet) => openEditSplitForm(sheet)}
              onLockSplitSheet={handleLockSplitSheet}
              onDeleteSplitSheet={handleDeleteSplitSheet}
            />
          )}

          {/* SECTION: MUSIC POSTS */}
          {!loadingStudio && activeSection === 'posts' && (
            <MusicPostsView
              posts={musicPosts}
              tracks={myTracks}
              currentTrackId={currentTrack?.id || null}
              isPlaying={isPlaying}
              onPlayTrack={handlePlayToggle}
              onUploadClick={() => openTrackForm()}
              onNavigatePostAnalytics={() => setActiveSection('post_analytics')}
            />
          )}

          {/* SECTION: POST ANALYTICS */}
          {!loadingStudio && activeSection === 'post_analytics' && (
            <div className="space-y-8">
              <PostAnalyticsView
                posts={musicPosts}
                tracks={myTracks}
                onNavigatePosts={() => setActiveSection('posts')}
              />
              <AnalyticsView
                tracks={myTracks}
                splitSheets={mySplitSheets}
                onUploadClick={() => openTrackForm()}
              />
            </div>
          )}

          {/* SECTION: STREAMS */}
          {!loadingStudio && activeSection === 'streams' && (
            <StreamsView
              tracks={myTracks}
              posts={musicPosts}
              splitSheets={mySplitSheets}
              monetizationConfig={monetizationConfig}
              trackMonths={trackMonths}
              ownerEmail={authUser.email || undefined}
              currentTrackId={currentTrack?.id || null}
              isPlaying={isPlaying}
              onPlayTrack={handlePlayToggle}
              onUploadClick={() => openTrackForm()}
            />
          )}

          {/* SECTION: REVENUE */}
          {!loadingStudio && activeSection === 'revenue' && (
            <RevenueView
              tracks={myTracks}
              posts={musicPosts}
              splitSheets={mySplitSheets}
              payouts={payouts}
              monetizationConfig={monetizationConfig}
              trackMonths={trackMonths}
              ownerEmail={authUser.email || undefined}
              defaultCurrency={preferences.defaultCurrency}
              onNavigateSplits={() => setActiveSection('splits')}
              onNavigateWallet={() => setActiveSection('wallet')}
              onUploadClick={() => openTrackForm()}
            />
          )}

          {/* SECTION: WALLET */}
          {!loadingStudio && activeSection === 'wallet' && (
            <WalletView
              tracks={myTracks}
              posts={musicPosts}
              splitSheets={mySplitSheets}
              payoutMethods={payoutMethods}
              payouts={payouts}
              taxProfile={taxProfile}
              monetizationConfig={monetizationConfig}
              trackMonths={trackMonths}
              hasStudioProfile={Boolean(account)}
              ownerEmail={authUser.email || undefined}
              defaultCurrency={preferences.defaultCurrency}
              defaultAccountHolder={account?.displayName || authUser.displayName || ''}
              initialTab={walletInitialTab}
              onAddPayoutMethod={async (input) => {
                const created = await createMusicPayoutMethod({
                  accountId: account?.id,
                  ...input,
                });
                let nextList = [created, ...payoutMethods];
                if (created.isDefault && payoutMethods.length > 0) {
                  await setDefaultMusicPayoutMethod(created.id, nextList);
                  nextList = nextList.map((m) => ({ ...m, isDefault: m.id === created.id }));
                }
                setPayoutMethods(nextList);
                setNotice(`Payout method "${created.label}" added.`);
                return created;
              }}
              onUpdatePayoutMethod={async (methodId, input) => {
                await updateMusicPayoutMethod(methodId, input);
                let nextList = payoutMethods.map((m) =>
                  m.id === methodId ? { ...m, ...input, updatedAtMs: Date.now() } : m
                );
                if (input.isDefault) {
                  await setDefaultMusicPayoutMethod(methodId, nextList);
                  nextList = nextList.map((m) => ({ ...m, isDefault: m.id === methodId }));
                }
                setPayoutMethods(nextList);
                setNotice(`Payout method "${input.label}" updated.`);
              }}
              onSetDefaultMethod={async (methodId) => {
                await setDefaultMusicPayoutMethod(methodId, payoutMethods);
                setPayoutMethods((prev) =>
                  prev.map((m) => ({ ...m, isDefault: m.id === methodId }))
                );
                setNotice('Default payout method updated.');
              }}
              onDeleteMethod={async (methodId) => {
                await deleteMusicPayoutMethod(methodId);
                setPayoutMethods((prev) => prev.filter((m) => m.id !== methodId));
                setNotice('Payout method removed.');
              }}
              onRequestPayout={async (input) => {
                const record = await requestMusicPayout({
                  accountId: account?.id,
                  ...input,
                });
                setPayouts((prev) => [record, ...prev]);
                setNotice(`Withdrawal request ${record.reference} submitted.`);
                return record;
              }}
              onCancelPayout={async (payoutId) => {
                await cancelMusicPayout(payoutId);
                setPayouts((prev) =>
                  prev.map((p) =>
                    p.id === payoutId
                      ? { ...p, status: 'cancelled', updatedAtMs: Date.now() }
                      : p
                  )
                );
                setNotice('Withdrawal request cancelled.');
              }}
              onSaveTaxProfile={async (input) => {
                const saved = await saveMusicTaxProfile({
                  accountId: account?.id,
                  ...input,
                  existing: taxProfile,
                });
                setTaxProfile(saved);
                setNotice('Tax & payout schedule saved.');
                return saved;
              }}
              onNavigateProfile={() => setActiveSection('profile')}
              onNavigateSplits={() => setActiveSection('splits')}
            />
          )}

          {/* SECTION: MANAGERS */}
          {!loadingStudio && activeSection === 'managers' && (
            <ManagersView
              ownerEmail={authUser.email || undefined}
              myManagers={myManagers}
              incomingInvites={incomingManagerInvites}
              onInviteManager={async (input) => {
                const created = await createMusicManager({
                  ownerName: account?.displayName || authUser.displayName || 'Creator',
                  accountId: account?.id,
                  ...input,
                });
                setMyManagers((prev) => [created, ...prev]);
                setNotice(`Team invite sent to ${created.managerName}.`);
                return created;
              }}
              onUpdateManager={async (managerId, updates) => {
                await updateMusicManager(managerId, updates);
                setMyManagers((prev) =>
                  prev.map((m) =>
                    m.id === managerId ? { ...m, ...updates, updatedAtMs: Date.now() } : m
                  )
                );
                setNotice('Team member permissions updated.');
              }}
              onDeleteManager={async (managerId) => {
                await deleteMusicManager(managerId);
                setMyManagers((prev) => prev.filter((m) => m.id !== managerId));
                setNotice('Team member removed.');
              }}
              onRespondManagerInvite={async (managerId, decision) => {
                await respondToMusicManagerInvite(managerId, decision);
                setIncomingManagerInvites((prev) =>
                  prev.map((m) =>
                    m.id === managerId ? { ...m, status: decision, updatedAtMs: Date.now() } : m
                  )
                );
                setNotice(
                  decision === 'active'
                    ? 'You are now an active team member.'
                    : 'Team invitation declined.'
                );
              }}
            />
          )}

          {/* SECTION: PROFILE */}
          {!loadingStudio && activeSection === 'profile' && (
            <StudioProfileView
              authUser={authUser}
              account={account}
              tracks={myTracks}
              albums={albums}
              artists={artists}
              collaborations={myCollaborations}
              incomingCollaborations={incomingCollaborations}
              onEditProfile={() => setProfileFormOpen(true)}
              onNavigateSection={(section) => setActiveSection(section)}
            />
          )}

          {/* SECTION: SETTINGS (No Profile, No Cloudflare Storage) */}
          {!loadingStudio && activeSection === 'settings' && (
            <StudioSettingsView
              userEmail={authUser.email || 'Signed-in creator'}
              preferences={preferences}
              onChangePreferences={handleUpdatePreferences}
              onNavigateWalletTax={() => {
                setWalletInitialTab('tax');
                setActiveSection('wallet');
              }}
              onSignOut={() => void handleSignOut()}
              signingOut={authBusy}
            />
          )}
        </main>
      </div>

      {/* Persistent Audio Player Bar */}
      {currentTrack && (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-[#0D111A]/95 backdrop-blur-md looma-safe-bottom">
          <div className="mx-auto max-w-7xl px-3 py-2.5 sm:px-6 sm:py-3 space-y-1.5 sm:space-y-0">
            <div className="flex items-center justify-between gap-2.5 sm:gap-4">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 sm:max-w-xs">
                <img
                  src={currentTrack.coverUrl || defaultCoverImg}
                  alt={currentTrack.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.src = defaultCoverImg;
                  }}
                  className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-lg object-cover border border-white/10"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-white">{currentTrack.title}</p>
                  <p className="truncate text-[11px] text-slate-400">{currentTrack.artist}</p>
                </div>
              </div>

              <div className="flex flex-col items-center gap-1 shrink-0 sm:flex-1 sm:max-w-md">
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => skipTrack(-1)}
                    aria-label="Previous track"
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <SkipBack className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePlayToggle(currentTrack)}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan-500 text-slate-950 hover:bg-cyan-400 cursor-pointer"
                  >
                    {isPlaying ? (
                      <Pause className="h-4 w-4 fill-slate-950" />
                    ) : (
                      <Play className="h-4 w-4 fill-slate-950 ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => skipTrack(1)}
                    aria-label="Next track"
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <SkipForward className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsLooping((v) => !v)}
                    aria-label="Toggle loop"
                    className={`cursor-pointer ${isLooping ? 'text-cyan-300' : 'text-slate-500 hover:text-slate-300'}`}
                  >
                    <Repeat className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMuted((v) => !v)}
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                    className="md:hidden text-slate-400 hover:text-white cursor-pointer"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <div className="hidden sm:flex w-full items-center gap-2 text-[10px] font-mono text-slate-400 tabular-nums">
                  <span>{formatTrackDuration(Math.floor(currentTime))}</span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, Math.floor(duration || currentTrack.durationSeconds || 1))}
                    value={Math.min(
                      Math.floor(currentTime),
                      Math.max(1, Math.floor(duration || currentTrack.durationSeconds || 1))
                    )}
                    onChange={(e) => {
                      const nextSec = Number(e.target.value);
                      setCurrentTime(nextSec);
                      if (audioRef.current) seekAudioIfReady(audioRef.current, nextSec);
                    }}
                    aria-label="Seek preview"
                    className="flex-1 accent-cyan-500 h-1 cursor-pointer"
                  />
                  <span>{formatTrackDuration(Math.floor(duration || currentTrack.durationSeconds || 0))}</span>
                </div>
                {playbackError && (
                  <p className="hidden sm:block text-[11px] text-amber-300 truncate max-w-full">{playbackError}</p>
                )}
              </div>

              <div className="hidden md:flex items-center gap-2 w-32 shrink-0 justify-end">
                <button
                  type="button"
                  onClick={() => setIsMuted((v) => !v)}
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setVolume(next);
                    setIsMuted(next === 0);
                  }}
                  aria-label="Preview volume"
                  className="w-20 accent-cyan-500 h-1 cursor-pointer"
                />
              </div>
            </div>

            {/* Compact mobile seek bar */}
            <div className="flex sm:hidden w-full items-center gap-2 text-[10px] font-mono text-slate-400 tabular-nums">
              <span>{formatTrackDuration(Math.floor(currentTime))}</span>
              <input
                type="range"
                min={0}
                max={Math.max(1, Math.floor(duration || currentTrack.durationSeconds || 1))}
                value={Math.min(
                  Math.floor(currentTime),
                  Math.max(1, Math.floor(duration || currentTrack.durationSeconds || 1))
                )}
                onChange={(e) => {
                  const nextSec = Number(e.target.value);
                  setCurrentTime(nextSec);
                  if (audioRef.current) seekAudioIfReady(audioRef.current, nextSec);
                }}
                aria-label="Seek preview"
                className="flex-1 min-w-0 accent-cyan-500 h-1 cursor-pointer"
              />
              <span>{formatTrackDuration(Math.floor(duration || currentTrack.durationSeconds || 0))}</span>
            </div>
            {playbackError && (
              <p className="sm:hidden text-[11px] text-amber-300 truncate max-w-full">{playbackError}</p>
            )}
          </div>
        </div>
      )}

      {/* Full-Screen Forms */}
      {profileFormOpen && (
        <FullScreenProfileForm
          initialAccount={account}
          fallbackName={authUser.displayName || ''}
          defaultGenre={preferences.defaultGenre}
          onClose={() => setProfileFormOpen(false)}
          onSave={handleSaveProfile}
        />
      )}

      {artistFormOpen && (
        <FullScreenArtistForm
          existingArtist={editingArtist}
          defaultGenre={preferences.defaultGenre}
          onClose={() => {
            setArtistFormOpen(false);
            setEditingArtist(null);
          }}
          onSave={handleSaveArtist}
        />
      )}

      {albumFormOpen && (
        <FullScreenAlbumForm
          existingAlbum={editingAlbum}
          artists={artists}
          tracks={myTracks}
          defaultGenre={preferences.defaultGenre}
          onClose={() => {
            setAlbumFormOpen(false);
            setEditingAlbum(null);
          }}
          onSave={handleSaveAlbum}
        />
      )}

      {trackFormOpen && (
        <FullScreenTrackForm
          existingTrack={editingTrack}
          account={account}
          artists={artists}
          albums={albums}
          preferences={preferences}
          ownerEmail={authUser.email || ''}
          onClose={() => {
            setTrackFormOpen(false);
            setEditingTrack(null);
          }}
          onCreateAlbumInline={handleCreateAlbumInline}
          onSave={handleSaveTrack}
        />
      )}

      {collabFormOpen && (
        <FullScreenCollaborationForm
          existingCollab={editingCollab}
          tracks={myTracks}
          albums={albums}
          existingCollaborations={myCollaborations}
          onClose={() => {
            setCollabFormOpen(false);
            setEditingCollab(null);
          }}
          onSave={handleSaveCollaboration}
        />
      )}

      {splitFormOpen && (
        <FullScreenSplitForm
          existingSheet={editingSplitSheet}
          tracks={myTracks}
          initialTrack={initialSplitTrack}
          ownerName={account?.displayName || authUser.displayName || 'Primary Creator'}
          ownerEmail={authUser.email || ''}
          defaultCurrency={preferences.defaultCurrency}
          defaultOwnerRole={preferences.defaultOwnerRole}
          onClose={() => {
            setSplitFormOpen(false);
            setEditingSplitSheet(null);
            setInitialSplitTrack(null);
          }}
          onSave={handleSaveSplitSheet}
        />
      )}
    </div>
  );
}
