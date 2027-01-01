import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Award,
  ChevronDown,
  DollarSign,
  ExternalLink,
  FileWarning,
  Flag,
  LayoutDashboard,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  MessagesSquare,
  Moon,
  Music,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Avatar } from '../src/components/Avatar';
import { LoomaLogo } from '../src/components/LoomaLogo';
import type {
  Post,
  PostCategory,
  PostCategoryRecord,
  StoryGroup,
  ThemeMode,
  UserProfile,
} from '../src/types/social';
import type {
  MarketplaceOrder,
  MarketplaceProduct,
  MarketplaceStore,
  OrderStatus,
  PaymentStatus,
  ProductStatus,
  StorePublishStatus,
} from '../src/types/marketplace';
import type {
  LegalDocId,
  PrivacyRequestRecord,
  PrivacyRequestStatus,
} from '../src/utils/legalLogic';
import type {
  MusicMonetizationConfig,
  MusicPayoutRecord,
  MusicPayoutStatus,
  MusicTrack,
  MusicTrackStatus,
} from '../src/types/music';
import type { MonetizationConfig, MonetizationLedgerSummary } from '../src/utils/monetizationLogic';
import {
  computeExtendedWorkspaceMetrics,
  filterAdminPosts,
  formatAdminRoleLabel,
  type AdminAccessInquiry,
  type AdminAuditEntry,
  type AdminAuthorizationResult,
  type AdminCommentItem,
  type AdminFeatureFlags,
  type AdminModerationState,
  type AdminRoleEntry,
  type AdminRoleLevel,
  type AnnouncementAudience,
  type AnnouncementSeverity,
  type BackgroundJobItem,
  type CommunityGuidelinesConfig,
  type ContentReport,
  type LegalPolicyConfig,
  type MemberAccountStatus,
  type MemberModerationRecord,
  type ModerationAppeal,
  type PlatformAnnouncement,
  type R2MediaObjectItem,
  type ReportStatus,
  type SystemHealthProbe,
  type VerificationDecision,
  type VerificationRequest,
} from './adminLogic';
import { isCommsAuthorizedRole } from '../src/utils/commsPrivacyLogic';
import { OverviewAnalyticsSection } from './components/OverviewAnalyticsSection';
import { TeamRolesSection } from './components/TeamRolesSection';
import { UsersDirectorySection } from './components/UsersDirectorySection';
import { ContentModerationSection } from './components/ContentModerationSection';
import { ReportsAppealsSection } from './components/ReportsAppealsSection';
import { GovernanceSection } from './components/GovernanceSection';
import { SystemOpsSection } from './components/SystemOpsSection';
import { CommsMediaOpsSection } from './components/CommsMediaOpsSection';
import { VerificationRequestsSection } from './components/VerificationRequestsSection';
import { CommerceOpsSection } from './components/CommerceOpsSection';
import { MonetizationSection } from './components/MonetizationSection';
import { MusicReviewSection } from './components/MusicReviewSection';

export type AdminSectionId =
  | 'overview'
  | 'reports'
  | 'verification'
  | 'moderation'
  | 'music'
  | 'comms'
  | 'commerce'
  | 'monetization'
  | 'users'
  | 'members'
  | 'governance'
  | 'system';

interface NavItemDef {
  id: AdminSectionId;
  label: string;
  group: string;
  icon: typeof LayoutDashboard;
}

const SECTION_GROUPS: Array<{
  title: string;
  items: NavItemDef[];
}> = [
  {
    title: 'Workspace',
    items: [
      { id: 'overview', label: 'Overview', group: 'Workspace', icon: LayoutDashboard },
      { id: 'reports', label: 'Reports & Appeals', group: 'Workspace', icon: Flag },
      { id: 'verification', label: 'Verification', group: 'Workspace', icon: Award },
    ],
  },
  {
    title: 'Content',
    items: [
      { id: 'moderation', label: 'Posts & Stories', group: 'Content', icon: FileWarning },
      { id: 'music', label: 'Music Review', group: 'Content', icon: Music },
      { id: 'comms', label: 'Chats, Calls & Media', group: 'Content', icon: MessagesSquare },
    ],
  },
  {
    title: 'Commerce',
    items: [
      { id: 'commerce', label: 'Marketplace', group: 'Commerce', icon: ShoppingBag },
      { id: 'monetization', label: 'Monetization', group: 'Commerce', icon: DollarSign },
    ],
  },
  {
    title: 'Platform',
    items: [
      { id: 'users', label: 'Users', group: 'Platform', icon: Users },
      { id: 'members', label: 'Team & Roles', group: 'Platform', icon: ShieldAlert },
      { id: 'governance', label: 'Governance', group: 'Platform', icon: Megaphone },
      { id: 'system', label: 'System & Audit', group: 'Platform', icon: Activity },
    ],
  },
];

const ALL_NAV_ITEMS: NavItemDef[] = SECTION_GROUPS.flatMap((g) => g.items);

interface AdminViewProps {
  theme: ThemeMode;
  authReady: boolean;
  checkingAdminDoc: boolean;
  adminAuth: AdminAuthorizationResult;
  currentProfile: UserProfile;
  accountEmail: string | null;
  firestoreConnected: boolean | null;
  syncErrors?: Record<string, string>;
  authError: string | null;
  communityUsers: UserProfile[];
  posts: Post[];
  storyGroups: StoryGroup[];
  comments?: AdminCommentItem[];
  effectiveRole?: AdminRoleLevel | null;
  getAuthToken?: () => Promise<string | null>;
  onlineUserIds: string[];
  moderation: AdminModerationState;
  memberModerationRecords: Record<string, MemberModerationRecord>;
  adminRoles: AdminRoleEntry[];
  reports: ContentReport[];
  appeals: ModerationAppeal[];
  announcements: PlatformAnnouncement[];
  guidelines: CommunityGuidelinesConfig;
  termsConfig: LegalPolicyConfig;
  privacyConfig: LegalPolicyConfig;
  featureFlags: AdminFeatureFlags;
  auditLogs: AdminAuditEntry[];
  inquiries: AdminAccessInquiry[];
  privacyRequests?: PrivacyRequestRecord[];
  onReviewPrivacyRequest?: (
    requestId: string,
    status: Exclude<PrivacyRequestStatus, 'submitted'>,
    reviewerNote: string
  ) => Promise<{ ok: boolean; error?: string }>;
  healthProbes: SystemHealthProbe[];
  jobs: BackgroundJobItem[];
  checkingHealth: boolean;
  autoMaintenanceEnabled?: boolean;
  r2Objects?: R2MediaObjectItem[];
  r2TotalBytes?: number;
  r2Loading?: boolean;
  r2Error?: string | null;
  onSetTheme: (theme: ThemeMode) => void;
  onSignInGoogle: () => Promise<void>;
  onSignInEmail?: (email: string, password: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onToggleHidePost: (postId: string) => void;
  onEditPost?: (
    postId: string,
    updates: {
      caption: string;
      category: PostCategory;
      imageUrl: string;
      linkUrl?: string;
      mediaTitle?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeletePost: (postId: string) => Promise<void>;
  onDeleteStory: (storyId: string) => Promise<void>;
  onDeleteComment?: (
    postId: string,
    commentId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onSetMemberStatus: (
    targetUid: string,
    status: MemberAccountStatus,
    reason: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onSanitizeProfile?: (
    targetUid: string,
    input: {
      displayName: string;
      handle: string;
      bio: string;
      location: string;
      avatarUrl: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onSendWarning?: (
    targetUid: string,
    title: string,
    body: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onPurgeUser?: (targetUid: string) => Promise<{ ok: boolean; error?: string }>;
  onAssignRole: (input: {
    uid: string;
    email: string;
    displayName: string;
    role: AdminRoleLevel;
  }) => Promise<{ ok: boolean; error?: string }>;
  onRevokeRole: (uid: string) => Promise<{ ok: boolean; error?: string }>;
  onResolveReport: (
    reportId: string,
    status: ReportStatus,
    resolutionAction: string,
    extraAction?: 'hide-post' | 'restrict-author'
  ) => Promise<void>;
  onReviewAppeal: (
    appealId: string,
    decision: 'approved' | 'rejected',
    reviewerNote: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onPublishAnnouncement: (input: {
    title: string;
    body: string;
    severity: AnnouncementSeverity;
    audience: AnnouncementAudience;
  }) => Promise<{ ok: boolean; error?: string }>;
  onToggleAnnouncement: (id: string) => Promise<void>;
  onDeleteAnnouncement?: (id: string) => Promise<void>;
  onSaveLegalPolicy: (
    docId: LegalDocId,
    input: {
      version: string;
      summary: string;
      rulesText: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateInquiryStatus: (id: string, status: AdminAccessInquiry['status']) => void;
  onToggleFeatureFlag: (
    key: keyof Omit<AdminFeatureFlags, 'updatedBy' | 'updatedAtMs'>
  ) => Promise<void>;
  onRunHealthProbes: () => Promise<void>;
  onRunBackgroundJob: (jobId: string) => Promise<void>;
  onToggleAutoMaintenance?: () => void;
  onToggleVerify?: (
    targetUid: string,
    isVerified: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  onUploadMedia?: (
    file: File,
    folder: 'posts' | 'stories'
  ) => Promise<{ ok: boolean; url?: string; kind?: string; error?: string }>;
  categories?: PostCategoryRecord[];
  onLoadR2Objects?: (prefix?: string) => Promise<void>;
  onDeleteR2Object?: (key: string) => Promise<{ ok: boolean; error?: string }>;
  verificationRequests: VerificationRequest[];
  onReviewVerificationRequest: (
    requestId: string,
    targetUid: string,
    decision: VerificationDecision,
    note?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  marketplaceStores?: MarketplaceStore[];
  marketplaceProducts?: MarketplaceProduct[];
  marketplaceOrders?: MarketplaceOrder[];
  onSaveMarketplaceStore?: (input: {
    id?: string;
    slug: string;
    name: string;
    tagline: string;
    ownerUid: string;
    ownerHandle: string;
    logoUrl: string;
    bannerUrl: string;
    category: string;
    currency: string;
    publishStatus: StorePublishStatus;
    externalStoreId?: string;
    verified: boolean;
    featured: boolean;
    isCreate: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onSaveMarketplaceProduct?: (input: {
    id?: string;
    storeId: string;
    storeName: string;
    storeSlug: string;
    ownerUid: string;
    title: string;
    description: string;
    category: string;
    priceCents: number;
    compareAtPriceCents?: number;
    currency: string;
    imageUrl: string;
    stock: number;
    status: ProductStatus;
    featured: boolean;
    tag?: string;
    isCreate: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDeleteMarketplaceProduct?: (productId: string) => Promise<{ ok: boolean; error?: string }>;
  onDeleteMarketplaceStore?: (storeId: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateMarketplaceOrder?: (
    orderId: string,
    updates: { status: OrderStatus; paymentStatus: PaymentStatus }
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteMarketplaceOrder?: (orderId: string) => Promise<{ ok: boolean; error?: string }>;
  onCleanupCommerceDatabase?: (options?: {
    clearAllOrders?: boolean;
  }) => Promise<{ ok: boolean; summary?: string; error?: string }>;
  monetizationConfig?: MonetizationConfig;
  monetizationLedger?: MonetizationLedgerSummary | null;
  monetizationLedgerLoading?: boolean;
  monetizationLedgerError?: string | null;
  onRefreshMonetizationLedger?: () => Promise<void>;
  onSaveMonetizationConfig?: (
    nextConfig: MonetizationConfig,
    options?: { syncCommerce?: boolean }
  ) => Promise<{ ok: boolean; syncedCommerce?: boolean; syncError?: string; error?: string }>;
  musicTracks?: MusicTrack[];
  musicTracksLoading?: boolean;
  onRefreshMusicTracks?: () => Promise<void>;
  onReviewMusicTrack?: (
    trackId: string,
    decision: {
      status: MusicTrackStatus;
      reviewNote?: string;
      isTrending?: boolean;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  musicPayouts?: MusicPayoutRecord[];
  musicPayoutsLoading?: boolean;
  onRefreshMusicPayouts?: () => Promise<void>;
  onUpdateMusicPayoutStatus?: (
    payoutId: string,
    decision: {
      status: MusicPayoutStatus;
      receiptNumber?: string;
      note?: string;
      failureReason?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  musicMonetizationConfig?: MusicMonetizationConfig;
  musicMonetizationLoading?: boolean;
  onSaveMusicMonetizationConfig?: (
    config: Omit<MusicMonetizationConfig, 'id' | 'updatedBy' | 'updatedAtMs'>
  ) => Promise<{ ok: boolean; error?: string }>;
}

function resolveInitialSection(): AdminSectionId {
  if (typeof window === 'undefined') return 'overview';
  const params = new URLSearchParams(window.location.search || '');
  const raw = (params.get('tab') || params.get('section') || '').trim().toLowerCase();
  const valid = ALL_NAV_ITEMS.find((item) => item.id === raw);
  return valid ? valid.id : 'overview';
}

export function AdminView({
  theme,
  authReady,
  checkingAdminDoc,
  adminAuth,
  currentProfile,
  accountEmail,
  firestoreConnected,
  syncErrors = {},
  authError,
  communityUsers,
  posts,
  storyGroups,
  comments = [],
  effectiveRole = null,
  getAuthToken,
  onlineUserIds,
  moderation,
  memberModerationRecords,
  adminRoles,
  reports,
  appeals,
  announcements,
  guidelines,
  termsConfig,
  privacyConfig,
  featureFlags,
  auditLogs,
  inquiries,
  privacyRequests = [],
  onReviewPrivacyRequest,
  healthProbes,
  jobs,
  checkingHealth,
  autoMaintenanceEnabled = false,
  r2Objects = [],
  r2TotalBytes = 0,
  r2Loading = false,
  r2Error = null,
  onSetTheme,
  onSignInGoogle,
  onSignInEmail,
  onSignOut,
  onToggleHidePost,
  onEditPost,
  onDeletePost,
  onDeleteStory,
  onDeleteComment,
  onSetMemberStatus,
  onSanitizeProfile,
  onSendWarning,
  onPurgeUser,
  onAssignRole,
  onRevokeRole,
  onResolveReport,
  onReviewAppeal,
  onPublishAnnouncement,
  onToggleAnnouncement,
  onDeleteAnnouncement,
  onSaveLegalPolicy,
  onUpdateInquiryStatus,
  onToggleFeatureFlag,
  onRunHealthProbes,
  onRunBackgroundJob,
  onToggleAutoMaintenance,
  onToggleVerify,
  onUploadMedia,
  categories = [],
  onLoadR2Objects,
  onDeleteR2Object,
  verificationRequests = [],
  onReviewVerificationRequest,
  marketplaceStores = [],
  marketplaceProducts = [],
  marketplaceOrders = [],
  onSaveMarketplaceStore,
  onDeleteMarketplaceStore,
  onSaveMarketplaceProduct,
  onDeleteMarketplaceProduct,
  onUpdateMarketplaceOrder,
  onDeleteMarketplaceOrder,
  onCleanupCommerceDatabase,
  monetizationConfig,
  monetizationLedger = null,
  monetizationLedgerLoading = false,
  monetizationLedgerError = null,
  onRefreshMonetizationLedger,
  onSaveMonetizationConfig,
  musicTracks = [],
  musicTracksLoading = false,
  onRefreshMusicTracks,
  onReviewMusicTrack,
  musicPayouts = [],
  musicPayoutsLoading = false,
  onRefreshMusicPayouts,
  onUpdateMusicPayoutStatus,
  musicMonetizationConfig,
  musicMonetizationLoading = false,
  onSaveMusicMonetizationConfig,
}: AdminViewProps) {
  const [section, setSection] = useState<AdminSectionId>(resolveInitialSection);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [adminProfileModalOpen, setAdminProfileModalOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const [showEmailLogin, setShowEmailLogin] = useState(false);
  const [adminLoginEmail, setAdminLoginEmail] = useState('');
  const [adminLoginPassword, setAdminLoginPassword] = useState('');
  const [emailSubmitting, setEmailSubmitting] = useState(false);
  const [postSearch, setPostSearch] = useState('');
  const [postCategory, setPostCategory] = useState<'All' | PostCategory | 'Hidden'>('All');

  useEffect(() => {
    if (!userMenuOpen && !adminProfileModalOpen && !mobileSidebarOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (userMenuOpen && userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
        setAdminProfileModalOpen(false);
        setMobileSidebarOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [adminProfileModalOpen, mobileSidebarOpen, userMenuOpen]);

  const allMembers = useMemo(() => {
    const byUid = new Map<string, UserProfile>();
    if (currentProfile.uid) {
      byUid.set(currentProfile.uid, currentProfile);
    }
    for (const user of communityUsers) {
      if (user.uid) {
        byUid.set(user.uid, user);
      }
    }
    return Array.from(byUid.values());
  }, [communityUsers, currentProfile]);

  const metrics = useMemo(
    () =>
      computeExtendedWorkspaceMetrics({
        currentProfile,
        communityUsers,
        posts,
        storyGroups,
        onlineUserIds,
        moderation,
        memberModerationRecords,
        inquiries,
        reports,
        appeals,
        announcements,
        adminRoles,
      }),
    [
      adminRoles,
      announcements,
      appeals,
      communityUsers,
      currentProfile,
      inquiries,
      memberModerationRecords,
      moderation,
      onlineUserIds,
      posts,
      reports,
      storyGroups,
    ]
  );

  const staffCategoryNames = useMemo(
    () => categories.map((c) => c.name).filter(Boolean),
    [categories]
  );

  const restrictedUidsCombined = useMemo(
    () =>
      Array.from(
        new Set([
          ...moderation.restrictedUids,
          ...Object.values(memberModerationRecords)
            .filter((r) => r.status === 'restricted')
            .map((r) => r.uid),
        ])
      ),
    [memberModerationRecords, moderation.restrictedUids]
  );

  const filteredPosts = useMemo(
    () => filterAdminPosts(posts, postSearch, postCategory, moderation.hiddenPostIds),
    [moderation.hiddenPostIds, postCategory, postSearch, posts]
  );

  const enrichedComments = useMemo(() => {
    const postCaptionMap = new Map<string, string>();
    for (const post of posts) {
      postCaptionMap.set(post.id, post.caption || post.mediaTitle || '');
    }
    return comments.map((c) => ({
      ...c,
      postCaption: c.postCaption || postCaptionMap.get(c.postId) || '',
    }));
  }, [comments, posts]);

  const hiddenSet = useMemo(() => new Set(moderation.hiddenPostIds), [moderation.hiddenPostIds]);
  const restrictedSet = useMemo(
    () => new Set(restrictedUidsCombined),
    [restrictedUidsCombined]
  );

  useEffect(() => {
    if (firestoreConnected === false) {
      console.warn('[AdminConsole] Unable to reach database server connectivity check.');
    }
    const entries = Object.entries(syncErrors);
    if (entries.length > 0) {
      console.warn('[AdminConsole] Data sync issues:', Object.fromEntries(entries));
    }
  }, [firestoreConnected, syncErrors]);

  const pendingVerificationsCount = useMemo(
    () =>
      verificationRequests.filter(
        (r) => r.status === 'pending' || r.status === 'under_review'
      ).length,
    [verificationRequests]
  );

  const pendingOrdersCount = useMemo(
    () => marketplaceOrders.filter((o) => o.status === 'PENDING').length,
    [marketplaceOrders]
  );

  const pendingMusicCount = useMemo(
    () =>
      musicTracks.filter((t) => (t.status || (t.isLegacy ? 'approved' : 'pending')) === 'pending')
        .length,
    [musicTracks]
  );

  const getSectionBadgeCount = (itemId: AdminSectionId): number => {
    if (itemId === 'verification') return pendingVerificationsCount;
    if (itemId === 'music') return pendingMusicCount;
    if (itemId === 'commerce') return pendingOrdersCount;
    if (itemId === 'reports') return metrics.openReports + metrics.pendingAppeals;
    if (itemId === 'governance') return metrics.pendingInquiries;
    return 0;
  };

  // Loading state while verifying session or /admins/{uid}
  if (!authReady || checkingAdminDoc) {
    return (
      <div
        data-testid="admin-loading"
        className="min-h-screen bg-[#F6F8FB] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex items-center justify-center p-6"
      >
        <div className="w-full max-w-sm rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] p-6 space-y-4">
          <LoomaLogo />
          <div className="space-y-2">
            <div className="h-3.5 w-44 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-3 w-64 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Verifying administrator access...
          </p>
        </div>
      </div>
    );
  }

  // Signed-out or unauthorized Admin Gate (modern split desktop layout)
  if (!adminAuth.isAdmin) {
    const isUnauthenticated = adminAuth.reason === 'unauthenticated';
    return (
      <div
        data-testid="admin-access-denied"
        className="min-h-screen bg-[#F6F8FB] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 grid lg:grid-cols-2 transition-colors"
      >
        <aside className="hidden lg:flex flex-col justify-between bg-[#0F172A] text-white p-12 border-r border-slate-800">
          <div className="brightness-0 invert">
            <LoomaLogo />
          </div>
          <div className="max-w-md space-y-4">
            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-balance">
              Operations, trust, and catalog control in one place.
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Manage reports, verification, music reviews, marketplace operations, and member governance with audited staff permissions.
            </p>
          </div>
          <p className="text-xs text-slate-400">
            Looma Admin · Restricted to authorized staff
          </p>
        </aside>

        <div className="flex flex-col min-h-screen">
          <header className="h-14 px-5 sm:px-8 border-b border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] flex items-center justify-between lg:justify-end gap-4 looma-safe-header-bar">
            <div className="lg:hidden">
              <LoomaLogo />
            </div>
            <button
              type="button"
              onClick={() => onSetTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </header>

          <main className="flex-1 flex items-center justify-center p-5 sm:p-10">
            <section className="w-full max-w-md space-y-6">
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Restricted staff console
                </p>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  {isUnauthenticated ? 'Sign in to Looma Admin' : 'Staff role required'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isUnauthenticated
                    ? 'Use an authorized Looma staff Google account or email credentials to continue.'
                    : adminAuth.reason === 'unverified'
                      ? 'Verify your account email before staff access can be checked.'
                      : `Signed in as ${accountEmail || currentProfile.displayName} (@${currentProfile.handle}). This account does not have staff access.`}
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300"
                >
                  {authError}
                </div>
              )}

              <div className="space-y-3">
                {isUnauthenticated ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void onSignInGoogle()}
                      className="w-full min-h-[44px] px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" aria-hidden="true" />
                      <span>Continue with Google</span>
                    </button>
                    {onSignInEmail && (
                      <button
                        type="button"
                        onClick={() => setShowEmailLogin((prev) => !prev)}
                        className="w-full min-h-[44px] px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        {showEmailLogin ? 'Hide email sign in' : 'Sign in with email'}
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="w-full min-h-[44px] px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Sign out and switch account
                  </button>
                )}
              </div>

              {isUnauthenticated && onSignInEmail && showEmailLogin && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!adminLoginEmail.trim() || !adminLoginPassword) return;
                    setEmailSubmitting(true);
                    try {
                      await onSignInEmail(adminLoginEmail.trim(), adminLoginPassword);
                    } finally {
                      setEmailSubmitting(false);
                    }
                  }}
                  className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4"
                >
                  <div>
                    <label
                      htmlFor="admin-login-email"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                    >
                      Staff email
                    </label>
                    <input
                      id="admin-login-email"
                      type="email"
                      required
                      value={adminLoginEmail}
                      onChange={(e) => setAdminLoginEmail(e.target.value)}
                      placeholder="operator@looma.app"
                      className="w-full min-h-[42px] px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-login-password"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                    >
                      Password
                    </label>
                    <input
                      id="admin-login-password"
                      type="password"
                      required
                      value={adminLoginPassword}
                      onChange={(e) => setAdminLoginPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full min-h-[42px] px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={emailSubmitting}
                    className="w-full min-h-[44px] px-4 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-blue-600 dark:hover:bg-blue-500 dark:hover:text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {emailSubmitting ? 'Signing in...' : 'Sign in'}
                  </button>
                </form>
              )}
            </section>
          </main>
        </div>
      </div>
    );
  }

  const activeSectionMeta = ALL_NAV_ITEMS.find((item) => item.id === section) || ALL_NAV_ITEMS[0];
  const assignedAdminEntry = adminRoles.find((entry) => entry.uid === currentProfile.uid);
  const activeRoleLabel =
    adminAuth.reason === 'ok-admin-doc'
      ? formatAdminRoleLabel(assignedAdminEntry?.role || 'staff')
      : 'Staff';

  const resolvedEffectiveRole: AdminRoleLevel | null =
    effectiveRole ??
    (adminAuth.reason === 'ok-admin-doc' ? assignedAdminEntry?.role || null : 'staff');
  const canAccessCommsSection =
    adminAuth.reason === 'ok-admin-doc' && isCommsAuthorizedRole(assignedAdminEntry?.role || effectiveRole);

  const renderSidebarNav = (closeOnSelect: boolean) => (
    <div className="space-y-5">
      {SECTION_GROUPS.map((group) => (
        <div key={group.title} className="space-y-1">
          <p className="px-2.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500 tracking-wide">
            {group.title}
          </p>
          <div className="space-y-0.5">
            {group.items
              .filter((item) => item.id !== 'comms' || canAccessCommsSection)
              .map((item) => {
                const Icon = item.icon;
                const isActive = item.id === section;
                const badgeCount = getSectionBadgeCount(item.id);

                return (
                  <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    setSection(item.id);
                    if (closeOnSelect) setMobileSidebarOpen(false);
                  }}
                  className={`w-full min-h-[38px] px-2.5 rounded-lg flex items-center justify-between gap-2 text-sm transition-colors cursor-pointer text-left whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {badgeCount > 0 && (
                    <span
                      className={`font-mono text-xs tabular-nums shrink-0 ${
                        isActive
                          ? 'text-blue-700 dark:text-blue-300 font-semibold'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div
      data-testid="admin-dashboard"
      className="min-h-screen bg-[#F6F8FB] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex transition-colors"
    >
      {/* Desktop Sidebar (248px) */}
      <aside
        aria-label="Admin console sections"
        className="hidden lg:flex lg:w-[248px] shrink-0 flex-col justify-between border-r border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] sticky top-0 h-screen"
      >
        <div className="flex flex-col min-h-0 flex-1">
          <div className="h-14 px-5 border-b border-slate-200/70 dark:border-slate-800/70 flex items-center shrink-0">
            <LoomaLogo />
          </div>
          <nav className="flex-1 overflow-y-auto px-3 py-4">{renderSidebarNav(false)}</nav>
        </div>

        <div className="p-3 border-t border-slate-200/70 dark:border-slate-800/70 space-y-2 shrink-0">
          <button
            type="button"
            onClick={() => setAdminProfileModalOpen(true)}
            className="w-full p-2 rounded-lg hover:bg-slate-100/80 dark:hover:bg-slate-800/60 flex items-center gap-2.5 min-w-0 text-left transition-colors cursor-pointer"
          >
            <Avatar src={currentProfile.avatarUrl} name={currentProfile.displayName} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {currentProfile.displayName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {activeRoleLabel} · {accountEmail || `@${currentProfile.handle}`}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact 56px Top Bar */}
        <header className="sticky top-0 z-20 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm looma-safe-header-bar">
          <div className="h-14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <Menu className="w-4 h-4" aria-hidden="true" />
              </button>
              <nav aria-label="Breadcrumb" className="flex items-center gap-2 min-w-0 text-sm">
                <span className="hidden sm:inline text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                  {activeSectionMeta.group}
                </span>
                <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                  /
                </span>
                <h1 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                  {activeSectionMeta.label}
                </h1>
              </nav>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {section === 'monetization' && onRefreshMonetizationLedger && (
                <button
                  type="button"
                  onClick={() => void onRefreshMonetizationLedger()}
                  disabled={monetizationLedgerLoading}
                  aria-label="Refresh ledger"
                  title="Refresh ledger"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${monetizationLedgerLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              )}

              <a
                href="/feed"
                className="hidden sm:inline-flex min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <span>Open feed</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              </a>

              <button
                type="button"
                onClick={() => onSetTheme(theme === 'dark' ? 'light' : 'dark')}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Moon className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  aria-label="Administrator account options"
                  className="min-h-[36px] pl-1 pr-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Avatar src={currentProfile.avatarUrl} name={currentProfile.displayName} size="sm" />
                  <span className="hidden md:inline text-sm font-medium max-w-[130px] truncate text-slate-800 dark:text-slate-100">
                    {currentProfile.displayName}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                </button>

                {userMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-2 w-60 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-lg p-1.5 z-50 space-y-0.5"
                  >
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {currentProfile.displayName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {activeRoleLabel} · {accountEmail || `@${currentProfile.handle}`}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setAdminProfileModalOpen(true);
                      }}
                      className="w-full min-h-[38px] px-3 rounded-lg text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4 text-slate-400" aria-hidden="true" />
                      <span>Staff profile</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setSection('system');
                      }}
                      className="w-full min-h-[38px] px-3 rounded-lg text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-slate-400" aria-hidden="true" />
                      <span>System &amp; flags</span>
                    </button>

                    <a
                      href="/feed"
                      className="w-full min-h-[38px] px-3 rounded-lg text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <ExternalLink className="w-4 h-4 text-slate-400" aria-hidden="true" />
                      <span>Open main feed</span>
                    </a>

                    <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setUserMenuOpen(false);
                          void onSignOut();
                        }}
                        className="w-full min-h-[38px] px-3 rounded-lg text-left text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" aria-hidden="true" />
                        <span>Sign out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Contextual Status Banners */}
        {(featureFlags.maintenanceMode ||
          firestoreConnected === false ||
          Object.keys(syncErrors).length > 0) && (
          <div className="px-4 sm:px-6 lg:px-8 pt-5 max-w-[1280px] w-full mx-auto space-y-2">
            {featureFlags.maintenanceMode && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-sm text-amber-900 dark:text-amber-200">
                Maintenance mode is on. Member feeds show a scheduled maintenance notice.
              </div>
            )}
            {firestoreConnected === false && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-sm text-red-800 dark:text-red-200"
              >
                Unable to reach the server right now. Check your connection and try again.
              </div>
            )}
            {Object.keys(syncErrors).length > 0 && (
              <div
                role="alert"
                className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-sm text-amber-900 dark:text-amber-200"
              >
                Some admin data couldn&apos;t load right now. Try refreshing.
              </div>
            )}
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-[calc(3rem+var(--looma-safe-bottom,0px))] max-w-[1280px] w-full mx-auto">
          {section === 'overview' && (
            <OverviewAnalyticsSection
              metrics={metrics}
              posts={posts}
              hiddenSet={hiddenSet}
              announcements={announcements}
              pendingVerificationsCount={pendingVerificationsCount}
              pendingMusicCount={pendingMusicCount}
              pendingOrdersCount={pendingOrdersCount}
              onNavigateSection={setSection}
            />
          )}

          {section === 'verification' && (
            <VerificationRequestsSection
              requests={verificationRequests}
              onReviewRequest={onReviewVerificationRequest}
            />
          )}

          {section === 'music' && (
            <MusicReviewSection
              tracks={musicTracks}
              loading={musicTracksLoading}
              onRefresh={onRefreshMusicTracks}
              onReviewTrack={
                onReviewMusicTrack ||
                (async () => ({ ok: false, error: 'Music review handler unavailable.' }))
              }
              payouts={musicPayouts}
              payoutsLoading={musicPayoutsLoading}
              onRefreshPayouts={onRefreshMusicPayouts}
              onUpdatePayoutStatus={onUpdateMusicPayoutStatus}
              monetizationConfig={musicMonetizationConfig}
              monetizationLoading={musicMonetizationLoading}
              onSaveMonetizationConfig={onSaveMusicMonetizationConfig}
            />
          )}

          {section === 'commerce' && (
            <CommerceOpsSection
              currentProfile={currentProfile}
              communityUsers={allMembers}
              stores={marketplaceStores}
              products={marketplaceProducts}
              orders={marketplaceOrders}
              marketplaceEnabled={featureFlags.marketplaceEnabled}
              onToggleMarketplaceFlag={() => onToggleFeatureFlag('marketplaceEnabled')}
              onUploadMedia={onUploadMedia}
              onSaveStore={
                onSaveMarketplaceStore ||
                (async () => ({ ok: false, error: 'Store management unavailable.' }))
              }
              onDeleteStore={
                onDeleteMarketplaceStore ||
                (async () => ({ ok: false, error: 'Store deletion unavailable.' }))
              }
              onSaveProduct={
                onSaveMarketplaceProduct ||
                (async () => ({ ok: false, error: 'Product management unavailable.' }))
              }
              onDeleteProduct={
                onDeleteMarketplaceProduct ||
                (async () => ({ ok: false, error: 'Product deletion unavailable.' }))
              }
              onUpdateOrder={
                onUpdateMarketplaceOrder ||
                (async () => ({ ok: false, error: 'Order update unavailable.' }))
              }
              onDeleteOrder={
                onDeleteMarketplaceOrder ||
                (async () => ({ ok: false, error: 'Order deletion unavailable.' }))
              }
              onCleanupDatabase={
                onCleanupCommerceDatabase ||
                (async () => ({ ok: false, error: 'Database cleanup unavailable.' }))
              }
            />
          )}

          {section === 'members' && (
            <TeamRolesSection
              currentAdminUid={currentProfile.uid}
              adminRoles={adminRoles}
              communityUsers={allMembers}
              onAssignRole={onAssignRole}
              onRevokeRole={onRevokeRole}
            />
          )}

          {section === 'users' && (
            <UsersDirectorySection
              currentAdminUid={currentProfile.uid}
              communityUsers={communityUsers}
              onlineUserIds={onlineUserIds}
              restrictedSet={restrictedSet}
              moderationRecords={memberModerationRecords}
              onSetMemberStatus={onSetMemberStatus}
              onToggleVerify={onToggleVerify}
              onSanitizeProfile={onSanitizeProfile}
              onSendWarning={onSendWarning}
              onPurgeUser={onPurgeUser}
            />
          )}

          {section === 'moderation' && (
            <ContentModerationSection
              posts={filteredPosts}
              storyGroups={storyGroups}
              comments={enrichedComments}
              categories={staffCategoryNames}
              hiddenSet={hiddenSet}
              postSearch={postSearch}
              postCategory={postCategory}
              onChangePostSearch={setPostSearch}
              onChangePostCategory={setPostCategory}
              onToggleHidePost={onToggleHidePost}
              onEditPost={onEditPost}
              onDeletePost={onDeletePost}
              onDeleteStory={onDeleteStory}
              onDeleteComment={onDeleteComment}
            />
          )}

          {section === 'monetization' && monetizationConfig && (
            <MonetizationSection
              config={monetizationConfig}
              ledgerSummary={monetizationLedger}
              ledgerLoading={monetizationLedgerLoading}
              ledgerError={monetizationLedgerError}
              canEdit={Boolean(adminAuth.isAdmin)}
              onRefreshLedger={onRefreshMonetizationLedger || (async () => {})}
              onSaveConfig={
                onSaveMonetizationConfig ||
                (async () => ({ ok: false, error: 'Monetization save handler unavailable.' }))
              }
            />
          )}

          {section === 'reports' && (
            <ReportsAppealsSection
              reports={reports}
              appeals={appeals}
              onResolveReport={onResolveReport}
              onReviewAppeal={onReviewAppeal}
            />
          )}

          {section === 'comms' && (
            <CommsMediaOpsSection
              effectiveRole={canAccessCommsSection ? resolvedEffectiveRole : null}
              getAuthToken={getAuthToken || (async () => null)}
              r2Objects={r2Objects}
              r2TotalBytes={r2TotalBytes}
              r2Loading={r2Loading}
              r2Error={r2Error}
              onLoadR2Objects={onLoadR2Objects || (async () => {})}
              onDeleteR2Object={
                onDeleteR2Object ||
                (async () => ({ ok: false, error: 'Storage deletion unavailable.' }))
              }
            />
          )}

          {section === 'governance' && (
            <GovernanceSection
              announcements={announcements}
              guidelines={guidelines}
              termsConfig={termsConfig}
              privacyConfig={privacyConfig}
              inquiries={inquiries}
              onPublishAnnouncement={onPublishAnnouncement}
              onToggleAnnouncement={onToggleAnnouncement}
              onDeleteAnnouncement={onDeleteAnnouncement}
              onSaveLegalPolicy={onSaveLegalPolicy}
              onUpdateInquiryStatus={onUpdateInquiryStatus}
              privacyRequests={privacyRequests}
              onReviewPrivacyRequest={onReviewPrivacyRequest}
            />
          )}

          {section === 'system' && (
            <SystemOpsSection
              featureFlags={featureFlags}
              auditLogs={auditLogs}
              healthProbes={healthProbes}
              jobs={jobs}
              checkingHealth={checkingHealth}
              autoMaintenanceEnabled={autoMaintenanceEnabled}
              onToggleAutoMaintenance={onToggleAutoMaintenance}
              onToggleFlag={onToggleFeatureFlag}
              onRunHealthProbes={onRunHealthProbes}
              onRunBackgroundJob={onRunBackgroundJob}
            />
          )}
        </main>
      </div>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation Sidebar"
          className="fixed inset-0 z-50 lg:hidden"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-2xl z-10">
            <div className="flex flex-col min-h-0 flex-1">
              <div className="h-14 px-4 border-b border-slate-200/70 dark:border-slate-800/70 flex items-center justify-between shrink-0 looma-safe-header-bar">
                <LoomaLogo />
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label="Close navigation menu"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <nav aria-label="Admin sections" className="flex-1 overflow-y-auto px-3 py-4">
                {renderSidebarNav(true)}
              </nav>
            </div>

            <div className="p-4 border-t border-slate-200/70 dark:border-slate-800/70 space-y-2.5 looma-safe-footer-bar shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar src={currentProfile.avatarUrl} name={currentProfile.displayName} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {currentProfile.displayName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {activeRoleLabel} · {accountEmail || `@${currentProfile.handle}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Minimal Staff Profile Modal */}
      {adminProfileModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin Profile Details"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200/70 dark:border-slate-800/70 flex items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Staff profile
              </h2>
              <button
                type="button"
                onClick={() => setAdminProfileModalOpen(false)}
                aria-label="Close staff profile"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div className="flex items-center gap-3.5">
                <Avatar src={currentProfile.avatarUrl} name={currentProfile.displayName} size="lg" />
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {currentProfile.displayName}
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 truncate">
                    @{currentProfile.handle} · {activeRoleLabel}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {accountEmail || 'Authorized Looma staff'}
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-slate-100 dark:divide-slate-800/70 border-t border-b border-slate-100 dark:border-slate-800/70 text-sm">
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Account ID</dt>
                  <dd className="font-mono text-xs text-slate-900 dark:text-slate-100 truncate">
                    {currentProfile.uid}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Connection</dt>
                  <dd
                    className={`text-xs font-medium ${
                      firestoreConnected === false
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {firestoreConnected === false ? 'Offline' : 'Connected'}
                  </dd>
                </div>
              </dl>

              <div className="flex items-center justify-end gap-2">
                <a
                  href="/feed"
                  className="min-h-[38px] px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Main feed</span>
                </a>
                <button
                  type="button"
                  onClick={() => setAdminProfileModalOpen(false)}
                  className="min-h-[38px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
