import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Bell,
  Bookmark,
  Bug,
  Building2,
  Eye,
  FileText,
  Film,
  Globe,
  HelpCircle,
  KeyRound,
  LogOut,
  MessageSquare,
  Music,
  Palette,
  Scale,
  ShieldBan,
  ShoppingBag,
  Trash2,
  UserPen,
} from 'lucide-react';
import type { MemberModerationRecord, ModerationAppeal } from '../../admin/adminLogic';
import type { BusinessProfile } from '../types/business';
import type { PushPermissionState } from '../services/notifications';
import type {
  ChatThread,
  ThemeMode,
  ThemePreference,
  UserPrivateSettings,
  UserProfile,
  VerificationRequest,
} from '../types/social';
import { openCookiePreferencesModal } from '../utils/cookieConsentLogic';
import { resolveCountryOption } from '../utils/countries';
import type {
  LegalDocId,
  PolicyAcceptanceHistoryEntry,
  PrivacyRequestRecord,
  PrivacyRequestType,
} from '../utils/legalLogic';
import { readMarketplacePrefs } from '../utils/marketplacePrefs';
import {
  APP_VERSION,
  canShowVerificationStatusRow,
  canSubmitAccountDeletion,
  normalizeVideoAutoplay,
  resolveNotificationSectionState,
  type DeleteConfirmationMethod,
  type LinkedSignInMethod,
  type SettingsSubRoute,
} from '../utils/settingsLogic';
import { AppearanceScreen } from './settings/AppearanceScreen';
import { BlockedMutedScreen } from './settings/BlockedMutedScreen';
import { ClearCacheScreen } from './settings/ClearCacheScreen';
import { EditProfileScreen } from './settings/EditProfileScreen';
import { MarketplaceRegionScreen } from './settings/MarketplaceRegionScreen';
import { MediaPreferencesScreen } from './settings/MediaPreferencesScreen';
import { NotificationsScreen } from './settings/NotificationsScreen';
import { PrivacyDataRightsScreen } from './settings/PrivacyDataRightsScreen';
import { PrivacyScreen } from './settings/PrivacyScreen';
import { ReportBugScreen } from './settings/ReportBugScreen';
import { SecuritySignInScreen } from './settings/SecuritySignInScreen';
import { SettingsConfirmDialog } from './settings/SettingsConfirmDialog';
import { SettingsSegmentedControl } from './settings/SettingsControls';
import { SettingsHeader } from './settings/SettingsHeader';
import { SettingsLayout } from './settings/SettingsLayout';
import { SettingsRow } from './settings/SettingsRow';
import { SettingsSection } from './settings/SettingsSection';
import { SavedAudioList } from './SavedAudioList';
import { SupportScreen } from './settings/SupportScreen';
import { VerificationStatusScreen } from './settings/VerificationStatusScreen';

interface ProfileSettingsViewProps {
  activeSection?: SettingsSubRoute;
  onNavigateSection?: (section: SettingsSubRoute) => void;
  profile: UserProfile;
  privateSettings: UserPrivateSettings;
  accountEmail?: string | null;
  hasPasswordProvider?: boolean;
  linkedSignInMethods?: LinkedSignInMethod[];
  theme: ThemeMode;
  themePreference: ThemePreference;
  pushPermission: PushPermissionState;
  categories?: string[];
  blockedUserIds?: string[];
  knownUsers?: UserProfile[];
  mutedChatIds?: string[];
  threads?: ChatThread[];
  manageableBusinesses?: BusinessProfile[];
  onSetTheme: (theme: ThemePreference) => void;
  onEnablePush: () => Promise<PushPermissionState>;
  onRefreshPushPermission?: () => Promise<PushPermissionState>;
  onCheckHandleAvailability?: (handle: string) => Promise<'available' | 'taken'>;
  onChangePassword?: (currentPassword: string, newPassword: string) => Promise<void>;
  onSendPasswordReset?: (email: string) => Promise<void>;
  onUnblockUser?: (targetUid: string) => Promise<void>;
  onUnmuteChat?: (chatId: string) => void;
  onOpenMyOrders?: () => void;
  onOpenSavedItems?: () => void;
  onSwitchToBusiness?: (businessProfileId: string) => void;
  onCreateBusiness?: () => void;
  onSubmitBugReport?: (input: {
    description: string;
    screenshotUrl?: string;
    appVersion: string;
  }) => Promise<void>;
  onLogout: () => Promise<void>;
  onDeleteAccount?: (options?: { password?: string }) => Promise<void>;
  onOpenLegal?: (docId: LegalDocId) => void;
  onUpdateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  onUpdatePrivateSettings: (
    updates: Partial<UserPrivateSettings>
  ) => Promise<void>;
  onBack: () => void;
  userVerificationRequest?: VerificationRequest | null;
  onSubmitVerificationRequest?: (
    reason: string,
    links: string[],
    documentUrls?: string[],
    paymentMeta?: {
      paymentRequired?: boolean;
      paymentStatus?: 'not_required' | 'unpaid' | 'pending' | 'waived';
      paymentReference?: string;
      billingMode?: 'one_time' | 'monthly' | 'annual';
      paymentCurrency?: string;
      paymentAmountMinor?: number;
    }
  ) => Promise<{ ok: boolean; requestId?: string; error?: string }>;
  onResubmitVerificationRequest?: (
    requestId: string,
    reason: string,
    links: string[],
    documentUrls?: string[]
  ) => Promise<{ ok: boolean; error?: string }>;
  policyHistory?: PolicyAcceptanceHistoryEntry[];
  privacyRequests?: PrivacyRequestRecord[];
  userAppeals?: ModerationAppeal[];
  memberModeration?: MemberModerationRecord | null;
  onExportData?: () => Promise<void>;
  onSubmitPrivacyRequest?: (input: {
    requestType: PrivacyRequestType;
    jurisdiction: string;
    details: string;
  }) => Promise<PrivacyRequestRecord>;
  onSubmitAppeal?: (input: {
    reason: string;
    reportId?: string;
    targetId?: string;
  }) => Promise<ModerationAppeal>;
}

export function ProfileSettingsView({
  activeSection = 'menu',
  onNavigateSection,
  profile,
  privateSettings,
  accountEmail,
  hasPasswordProvider = false,
  linkedSignInMethods = [],
  theme,
  themePreference,
  pushPermission,
  categories = [],
  blockedUserIds = [],
  knownUsers = [],
  mutedChatIds = [],
  threads = [],
  manageableBusinesses = [],
  onSetTheme,
  onEnablePush,
  onRefreshPushPermission,
  onCheckHandleAvailability,
  onChangePassword,
  onSendPasswordReset,
  onUnblockUser,
  onUnmuteChat,
  onOpenMyOrders,
  onOpenSavedItems,
  onSwitchToBusiness,
  onCreateBusiness,
  onSubmitBugReport,
  onLogout,
  onDeleteAccount,
  onOpenLegal,
  onUpdateProfile,
  onUpdatePrivateSettings,
  onBack,
  userVerificationRequest,
  onSubmitVerificationRequest,
  onResubmitVerificationRequest,
  policyHistory = [],
  privacyRequests = [],
  userAppeals = [],
  memberModeration = null,
  onExportData,
  onSubmitPrivacyRequest,
  onSubmitAppeal,
}: ProfileSettingsViewProps) {
  const [localSection, setLocalSection] = useState<SettingsSubRoute>(activeSection);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteMethod, setDeleteMethod] = useState<DeleteConfirmationMethod>(
    hasPasswordProvider ? 'password' : 'keyword'
  );
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(
    null
  );

  const [businessPickerOpen, setBusinessPickerOpen] = useState(false);

  useEffect(() => {
    setLocalSection(activeSection);
  }, [activeSection]);

  useEffect(() => {
    setDeleteMethod(hasPasswordProvider ? 'password' : 'keyword');
  }, [hasPasswordProvider]);

  const currentSection = onNavigateSection ? activeSection : localSection;

  const [enteredSubScreenFromMenu, setEnteredSubScreenFromMenu] = useState(false);

  const openSection = (next: SettingsSubRoute) => {
    setEnteredSubScreenFromMenu(currentSection === 'menu' && next !== 'menu');
    if (onNavigateSection) {
      onNavigateSection(next);
    } else {
      setLocalSection(next);
    }
  };

  const handleSubScreenBack = () => {
    if (
      enteredSubScreenFromMenu &&
      typeof window !== 'undefined' &&
      window.history.length > 1 &&
      onNavigateSection
    ) {
      setEnteredSubScreenFromMenu(false);
      window.history.back();
      return;
    }
    setEnteredSubScreenFromMenu(false);
    openSection('menu');
  };

  const displayEmail = accountEmail || privateSettings.email || null;

  // Render active sub-screen
  if (currentSection === 'profile') {
    return (
      <EditProfileScreen
        profile={profile}
        categories={categories}
        onCheckHandleAvailability={onCheckHandleAvailability}
        onUpdateProfile={onUpdateProfile}
        onBack={handleSubScreenBack}
      />
    );
  }

  if (currentSection === 'security') {
    return (
      <SecuritySignInScreen
        accountEmail={displayEmail}
        linkedMethods={linkedSignInMethods}
        hasPasswordProvider={hasPasswordProvider}
        onChangePassword={onChangePassword}
        onSendPasswordReset={onSendPasswordReset}
        onBack={handleSubScreenBack}
      />
    );
  }

  if (currentSection === 'blocked-muted') {
    return (
      <BlockedMutedScreen
        blockedUserIds={blockedUserIds}
        knownUsers={knownUsers}
        mutedChatIds={mutedChatIds}
        threads={threads}
        onUnblockUser={onUnblockUser || (async () => {})}
        onUnmuteChat={onUnmuteChat || (() => {})}
        onBack={handleSubScreenBack}
      />
    );
  }

  if (currentSection === 'appearance') {
    return (
      <AppearanceScreen
        themePreference={themePreference}
        onSetTheme={onSetTheme}
        onBack={handleSubScreenBack}
      />
    );
  }

  if (currentSection === 'notifications') {
    return (
      <NotificationsScreen
        privateSettings={privateSettings}
        pushPermission={pushPermission}
        onEnablePush={onEnablePush}
        onRefreshPushPermission={onRefreshPushPermission}
        onUpdatePrivateSettings={onUpdatePrivateSettings}
        onBack={handleSubScreenBack}
      />
    );
  }

  if (currentSection === 'media') {
    return (
      <MediaPreferencesScreen
        privateSettings={privateSettings}
        onUpdatePrivateSettings={onUpdatePrivateSettings}
        onBack={handleSubScreenBack}
      />
    );
  }

  if (currentSection === 'marketplace-region') {
    return (
      <MarketplaceRegionScreen
        uid={profile.uid}
        fallbackLocation={profile.location}
        onBack={handleSubScreenBack}
      />
    );
  }

  if (currentSection === 'privacy') {
    return (
      <PrivacyScreen
        privateSettings={privateSettings}
        onUpdatePrivateSettings={onUpdatePrivateSettings}
        onBack={handleSubScreenBack}
      />
    );
  }

  if (currentSection === 'data-rights') {
    return (
      <PrivacyDataRightsScreen
        policyHistory={policyHistory}
        privacyRequests={privacyRequests}
        userAppeals={userAppeals}
        memberModeration={memberModeration}
        onExportData={
          onExportData ||
          (async () => {
            throw new Error('Data export is unavailable right now.');
          })
        }
        onSubmitPrivacyRequest={
          onSubmitPrivacyRequest ||
          (async () => {
            throw new Error('Privacy requests are unavailable right now.');
          })
        }
        onSubmitAppeal={onSubmitAppeal}
        onOpenLegal={onOpenLegal}
        onBack={handleSubScreenBack}
      />
    );
  }

  if (currentSection === 'support') {
    return (
      <SupportScreen
        onOpenReportBug={() => openSection('report-bug')}
        onBack={handleSubScreenBack}
      />
    );
  }

  if (currentSection === 'report-bug') {
    return (
      <ReportBugScreen
        onSubmitBugReport={
          onSubmitBugReport ||
          (async () => {
            throw new Error('Bug reporting is not available right now.');
          })
        }
        onBack={handleSubScreenBack}
      />
    );
  }

  if (currentSection === 'verification') {
    return (
      <VerificationStatusScreen
        theme={theme}
        isVerified={profile.isVerified}
        userVerificationRequest={userVerificationRequest}
        onSubmitVerificationRequest={onSubmitVerificationRequest}
        onResubmitVerificationRequest={onResubmitVerificationRequest}
        onBack={handleSubScreenBack}
      />
    );
  }

  if (currentSection === 'clear-cache') {
    return <ClearCacheScreen onBack={handleSubScreenBack} />;
  }

  if (currentSection === 'saved-audio') {
    return (
      <SettingsLayout
        header={<SettingsHeader title="Saved audio" onBack={handleSubScreenBack} />}
      >
        <div className="px-4 py-4">
          <SavedAudioList />
        </div>
      </SettingsLayout>
    );
  }

  // Main Settings Menu (flat grouped list)
  const themeLabel =
    themePreference === 'dark'
      ? 'Dark'
      : themePreference === 'light'
        ? 'Light'
        : 'System';
  const autoplayLabel =
    normalizeVideoAutoplay(privateSettings.videoAutoplay) === 'always'
      ? 'Always'
      : normalizeVideoAutoplay(privateSettings.videoAutoplay) === 'never'
        ? 'Never'
        : 'Wi-Fi only';
  const marketPrefs = readMarketplacePrefs(profile.uid, profile.location);
  const marketRegionLabel =
    marketPrefs.country === 'ALL'
      ? 'All regions'
      : resolveCountryOption(marketPrefs.country)?.name || marketPrefs.country;
  const visibilityLabel =
    privateSettings.profileVisibility === 'followers'
      ? 'Followers only'
      : 'Public';
  const messagePrivacyLabel =
    privateSettings.messagePrivacy === 'following'
      ? 'People you follow'
      : 'Everyone';
  const showVerificationRow = canShowVerificationStatusRow({
    isVerified: profile.isVerified,
    requestStatus: userVerificationRequest?.status,
  });

  const handleBusinessProfileRowClick = () => {
    if (manageableBusinesses.length === 1 && onSwitchToBusiness) {
      onSwitchToBusiness(manageableBusinesses[0].id);
      return;
    }
    if (manageableBusinesses.length > 1) {
      setBusinessPickerOpen((prev) => !prev);
      return;
    }
    onCreateBusiness?.();
  };

  const canDelete = canSubmitAccountDeletion({
    method: deleteMethod,
    confirmText: deleteConfirmText,
    password: deletePassword,
    hasPasswordProvider,
  });

  const handleConfirmLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await onLogout();
      setLogoutConfirmOpen(false);
    } finally {
      setLoggingOut(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (!onDeleteAccount || deletingAccount || !canDelete) return;
    setDeleteAccountError(null);
    setDeletingAccount(true);
    try {
      await onDeleteAccount(
        deleteMethod === 'password' && hasPasswordProvider
          ? { password: deletePassword }
          : undefined
      );
      setDeleteDialogOpen(false);
    } catch (err) {
      setDeleteAccountError(
        err instanceof Error ? err.message : 'Unable to delete your account.'
      );
      setDeletingAccount(false);
    }
  };

  return (
    <SettingsLayout
      testId="settings-screen"
      header={
        <SettingsHeader
          title="Settings"
          onBack={onBack}
          backLabel="Back to Profile"
        />
      }
    >
      {/* ACCOUNT */}
      <SettingsSection title="Account">
        <SettingsRow
          icon={<UserPen className="w-5 h-5" />}
          label="Edit profile"
          value={`@${profile.handle}`}
          onClick={() => openSection('profile')}
          testId="settings-row-edit-profile"
        />
        <SettingsRow
          icon={<KeyRound className="w-5 h-5" />}
          label="Security & Sign-In"
          onClick={() => openSection('security')}
          testId="settings-row-security"
        />
        <SettingsRow
          icon={<ShieldBan className="w-5 h-5" />}
          label="Blocked & Muted"
          value={
            blockedUserIds.length + mutedChatIds.length > 0
              ? String(blockedUserIds.length + mutedChatIds.length)
              : undefined
          }
          onClick={() => openSection('blocked-muted')}
          testId="settings-row-blocked-muted"
        />
      </SettingsSection>

      {/* PREFERENCES */}
      <SettingsSection title="Preferences">
        <SettingsRow
          icon={<Palette className="w-5 h-5" />}
          label="Appearance"
          value={themeLabel}
          onClick={() => openSection('appearance')}
          testId="settings-row-appearance"
        />
        <SettingsRow
          icon={<Bell className="w-5 h-5" />}
          label="Notifications"
          value={
            resolveNotificationSectionState({
              pushEnabled: privateSettings.pushEnabled,
              permissionState: pushPermission,
            }).masterChecked
              ? 'On'
              : 'Off'
          }
          onClick={() => openSection('notifications')}
          testId="settings-row-notifications"
        />
        <SettingsRow
          icon={<Film className="w-5 h-5" />}
          label="Media"
          value={privateSettings.dataSaver ? 'Data saver' : autoplayLabel}
          onClick={() => openSection('media')}
          testId="settings-row-media"
        />
        <SettingsRow
          icon={<Globe className="w-5 h-5" />}
          label="Marketplace region and currency"
          value={marketRegionLabel}
          onClick={() => openSection('marketplace-region')}
          testId="settings-row-marketplace-region"
        />
      </SettingsSection>

      {/* PRIVACY */}
      <SettingsSection title="Privacy">
        <SettingsRow
          icon={<Eye className="w-5 h-5" />}
          label="Profile visibility"
          value={visibilityLabel}
          onClick={() => openSection('privacy')}
          testId="settings-row-profile-visibility"
        />
        <SettingsRow
          icon={<MessageSquare className="w-5 h-5" />}
          label="Who can message you"
          value={messagePrivacyLabel}
          onClick={() => openSection('privacy')}
          testId="settings-row-message-privacy"
        />
        <SettingsRow
          icon={<Scale className="w-5 h-5" />}
          label="Data Rights, Export & Appeals"
          value={privacyRequests.length > 0 ? `${privacyRequests.length} active` : undefined}
          onClick={() => openSection('data-rights')}
          testId="settings-row-data-rights"
        />
      </SettingsSection>

      {/* SHOP */}
      <SettingsSection title="Shop">
        <SettingsRow
          icon={<ShoppingBag className="w-5 h-5" />}
          label="My orders"
          onClick={onOpenMyOrders}
          disabled={!onOpenMyOrders}
          testId="settings-row-my-orders"
        />
        <SettingsRow
          icon={<Bookmark className="w-5 h-5" />}
          label="Saved items"
          onClick={onOpenSavedItems}
          disabled={!onOpenSavedItems}
          testId="settings-row-saved-items"
        />
        <SettingsRow
          icon={<Music className="w-5 h-5" />}
          label="Saved audio"
          onClick={() => openSection('saved-audio')}
          testId="settings-row-saved-audio"
        />
        <SettingsRow
          icon={<Building2 className="w-5 h-5" />}
          label="Business profile"
          value={
            manageableBusinesses.length === 1
              ? `Switch to ${manageableBusinesses[0].displayName}`
              : manageableBusinesses.length > 1
                ? `${manageableBusinesses.length} profiles`
                : 'Create'
          }
          onClick={handleBusinessProfileRowClick}
          disabled={!onSwitchToBusiness && !onCreateBusiness}
          testId="settings-row-business-profile"
        />
        {businessPickerOpen && manageableBusinesses.length > 1 && (
          <div className="bg-slate-50/70 dark:bg-slate-900/50 divide-y divide-slate-200/70 dark:divide-slate-800/70">
            {manageableBusinesses.map((bp) => (
              <SettingsRow
                key={bp.id}
                label={`Switch to ${bp.displayName}`}
                value={`@${bp.slug}`}
                onClick={() => {
                  setBusinessPickerOpen(false);
                  onSwitchToBusiness?.(bp.id);
                }}
              />
            ))}
            {onCreateBusiness && (
              <SettingsRow
                label="Create new business profile"
                onClick={() => {
                  setBusinessPickerOpen(false);
                  onCreateBusiness();
                }}
              />
            )}
          </div>
        )}
      </SettingsSection>

      {/* HELP */}
      <SettingsSection title="Help">
        <SettingsRow
          icon={<HelpCircle className="w-5 h-5" />}
          label="Support"
          onClick={() => openSection('support')}
          testId="settings-row-support"
        />
        <SettingsRow
          icon={<Bug className="w-5 h-5" />}
          label="Report a bug"
          onClick={() => openSection('report-bug')}
          testId="settings-row-report-bug"
        />
        {showVerificationRow && (
          <SettingsRow
            icon={<BadgeCheck className="w-5 h-5" />}
            label="Verification status"
            value={
              userVerificationRequest?.status === 'pending' ||
              userVerificationRequest?.status === 'under_review'
                ? 'In review'
                : userVerificationRequest?.status === 'rejected' ||
                    userVerificationRequest?.status === 'more_info_required'
                  ? 'Action needed'
                  : 'Apply'
            }
            onClick={() => openSection('verification')}
            testId="settings-row-verification"
          />
        )}
        <SettingsRow
          icon={<Trash2 className="w-5 h-5" />}
          label="Clear cache"
          onClick={() => openSection('clear-cache')}
          testId="settings-row-clear-cache"
        />
      </SettingsSection>

      {/* LEGAL */}
      {onOpenLegal && (
        <div
          data-testid="settings-legal-row"
          className="px-4 sm:px-5 pt-6 pb-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400"
        >
          <button
            type="button"
            onClick={() => onOpenLegal('terms')}
            className="min-h-[36px] inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Legal Center</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenLegal('privacy')}
            className="min-h-[36px] inline-flex items-center hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
          >
            Privacy
          </button>
          <button
            type="button"
            onClick={() => onOpenLegal('cookies')}
            className="min-h-[36px] inline-flex items-center hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
          >
            Cookies
          </button>
          <button
            type="button"
            onClick={() => onOpenLegal('guidelines')}
            className="min-h-[36px] inline-flex items-center hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
          >
            Community Standards
          </button>
          <button
            type="button"
            onClick={() => onOpenLegal('child-safety')}
            className="min-h-[36px] inline-flex items-center hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
          >
            Child Safety
          </button>
          <button
            type="button"
            onClick={() => openCookiePreferencesModal()}
            className="min-h-[36px] inline-flex items-center hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
          >
            Cookie Settings
          </button>
        </div>
      )}

      {/* BOTTOM: Log out, visually separated Delete Account red text link, and read-only App Version */}
      <div className="mt-4 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
        <SettingsRow
          icon={<LogOut className="w-5 h-5" />}
          label={loggingOut ? 'Logging out...' : 'Log out'}
          onClick={() => setLogoutConfirmOpen(true)}
          showChevron={false}
          disabled={loggingOut}
          testId="settings-logout-button"
        />
      </div>

      <div className="px-4 sm:px-5 pt-6 pb-2 space-y-4">
        {onDeleteAccount && (
          <div>
            <button
              type="button"
              data-testid="settings-delete-account-link"
              onClick={() => {
                setDeleteConfirmText('');
                setDeletePassword('');
                setDeleteAccountError(null);
                setDeleteDialogOpen(true);
              }}
              className="min-h-[48px] px-1 inline-flex items-center text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
            >
              Delete Account
            </button>
          </div>
        )}

        <p
          data-testid="settings-app-version"
          className="text-xs text-slate-400 dark:text-slate-500"
        >
          Version {APP_VERSION}
        </p>
      </div>

      {/* Log out confirmation dialog */}
      <SettingsConfirmDialog
        open={logoutConfirmOpen}
        title="Log out?"
        description="You will be signed out of Looma on this device. You can sign back in anytime."
        confirmLabel={loggingOut ? 'Logging out...' : 'Log out'}
        loading={loggingOut}
        onConfirm={handleConfirmLogout}
        onCancel={() => setLogoutConfirmOpen(false)}
        testId="logout-confirm-dialog"
      />

      {/* Delete Account confirmation dialog */}
      <SettingsConfirmDialog
        open={deleteDialogOpen}
        title="Delete Account"
        description="This permanently deletes your account and all your data. This action cannot be undone."
        confirmLabel={deletingAccount ? 'Deleting...' : 'Delete account'}
        tone="danger"
        loading={deletingAccount}
        confirmDisabled={!canDelete}
        onConfirm={handleConfirmDeleteAccount}
        onCancel={() => {
          setDeleteDialogOpen(false);
          setDeleteConfirmText('');
          setDeletePassword('');
          setDeleteAccountError(null);
        }}
        testId="settings-delete-confirm-dialog"
      >
        <div className="space-y-3">
          {hasPasswordProvider && (
            <SettingsSegmentedControl<DeleteConfirmationMethod>
              ariaLabel="Delete confirmation method"
              value={deleteMethod}
              onChange={(next) => {
                setDeleteMethod(next);
                setDeleteAccountError(null);
              }}
              options={[
                { value: 'password', label: 'Enter password' },
                { value: 'keyword', label: 'Type DELETE' },
              ]}
            />
          )}

          {deleteAccountError && (
            <div
              role="alert"
              className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-xs font-medium text-red-700 dark:text-red-300 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{deleteAccountError}</span>
            </div>
          )}

          {deleteMethod === 'password' && hasPasswordProvider ? (
            <div>
              <label htmlFor="delete-account-password" className="sr-only">
                Enter your password to confirm account deletion
              </label>
              <input
                id="delete-account-password"
                type="password"
                autoComplete="current-password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-red-200 dark:border-red-800 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500/30"
              />
            </div>
          ) : (
            <div>
              <label htmlFor="delete-account-confirm" className="sr-only">
                Type DELETE to confirm account deletion
              </label>
              <input
                id="delete-account-confirm"
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="Type DELETE to confirm"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-red-200 dark:border-red-800 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500/30"
              />
            </div>
          )}
        </div>
      </SettingsConfirmDialog>
    </SettingsLayout>
  );
}
