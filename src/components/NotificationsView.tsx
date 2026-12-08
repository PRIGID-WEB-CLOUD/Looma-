import { useEffect, useMemo, useState } from 'react';
import { Bell, BellRing, Megaphone, MoreVertical, Trash2 } from 'lucide-react';
import type { UserProfile } from '../types/social';
import type { BusinessNotification, BusinessProfile } from '../types/business';
import {
  formatRelativeTime,
  type ActivityNotificationItem,
} from '../utils/socialLogic';
import {
  formatActivityNotificationDisplay,
  groupNotificationsByTime,
} from '../utils/screensRefactorLogic';
import type { PushPermissionState } from '../services/notifications';
import { Avatar } from './Avatar';
import { SwipeableRow } from './SwipeableRow';
import { VerifiedBadge } from './VerifiedBadge';

interface NotificationsViewProps {
  profile: UserProfile;
  notifications: ActivityNotificationItem[];
  activeBusinessProfile?: BusinessProfile | null;
  businessNotifications?: BusinessNotification[];
  onMarkBusinessNotificationRead?: (id: string) => Promise<void> | void;
  onMarkAllBusinessNotificationsRead?: () => Promise<void> | void;
  onDeleteBusinessNotification?: (id: string) => Promise<void> | void;
  onDeleteSelectedBusinessNotifications?: (ids: string[]) => Promise<void> | void;
  onClearAllBusinessNotifications?: () => Promise<void> | void;
  verifiedAuthorIds?: string[];
  pushPermission: PushPermissionState;
  onEnablePush: () => Promise<PushPermissionState>;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDeleteNotification: (id: string) => Promise<void> | void;
  onClearAllNotifications?: () => Promise<void> | void;
  onOpenNotification?: (notif: ActivityNotificationItem) => void;
  onOpenBusinessNotification?: (notif: BusinessNotification) => void;
}

export function NotificationsView({
  profile,
  notifications,
  activeBusinessProfile = null,
  businessNotifications = [],
  onMarkBusinessNotificationRead,
  onMarkAllBusinessNotificationsRead,
  onDeleteBusinessNotification,
  onClearAllBusinessNotifications,
  verifiedAuthorIds = [],
  pushPermission,
  onEnablePush,
  onMarkRead,
  onMarkAllRead,
  onDeleteNotification,
  onClearAllNotifications,
  onOpenNotification,
  onOpenBusinessNotification,
}: NotificationsViewProps) {
  const activeScope = activeBusinessProfile ? 'business' : 'personal';
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearBusy, setClearBusy] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-activity-menu-root="true"]')) return;
      setMenuOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const verifiedSet = useMemo(() => {
    const ids = new Set(verifiedAuthorIds);
    if (profile.isVerified) ids.add(profile.uid);
    return ids;
  }, [verifiedAuthorIds, profile.isVerified, profile.uid]);

  const personalGroups = useMemo(
    () => groupNotificationsByTime(notifications),
    [notifications]
  );

  const businessGroups = useMemo(
    () => groupNotificationsByTime(businessNotifications),
    [businessNotifications]
  );

  const hasAnyItems =
    activeScope === 'business'
      ? businessNotifications.length > 0
      : notifications.length > 0;

  const hasUnread =
    activeScope === 'business'
      ? businessNotifications.some((n) => !n.read)
      : notifications.some((n) => !n.read);

  const canClearAll =
    activeScope === 'business'
      ? Boolean(onClearAllBusinessNotifications || onDeleteBusinessNotification)
      : Boolean(onClearAllNotifications);

  const showTurnOnNotificationsBanner =
    pushPermission !== 'granted' && pushPermission !== 'unsupported';

  const handleEnableNotifications = async () => {
    if (enablingPush) return;
    setEnablingPush(true);
    try {
      await onEnablePush();
    } finally {
      setEnablingPush(false);
    }
  };

  const handleConfirmClearAll = async () => {
    if (clearBusy) return;
    setClearBusy(true);
    try {
      if (activeScope === 'business') {
        if (onClearAllBusinessNotifications) {
          await onClearAllBusinessNotifications();
        } else if (onDeleteBusinessNotification) {
          for (const item of businessNotifications) {
            await onDeleteBusinessNotification(item.id);
          }
        }
      } else if (onClearAllNotifications) {
        await onClearAllNotifications();
      }
      setConfirmClearOpen(false);
    } finally {
      setClearBusy(false);
    }
  };

  return (
    <section
      aria-label="Activity"
      data-testid={
        activeScope === 'business'
          ? 'business-notifications-view'
          : 'personal-notifications-view'
      }
      className="space-y-3"
    >
      {/* Simple Title Row: "Activity", small "Mark all read" text button, and ⋮ menu */}
      <div className="flex items-center justify-between gap-2 px-1">
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white tracking-tight">
          Activity
        </h1>

        <div className="flex items-center gap-1">
          {hasAnyItems && (
            <button
              type="button"
              disabled={!hasUnread}
              onClick={() => {
                if (activeScope === 'business') {
                  void onMarkAllBusinessNotificationsRead?.();
                } else {
                  onMarkAllRead();
                }
              }}
              data-testid="activity-mark-all-read"
              className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              Mark all read
            </button>
          )}

          {hasAnyItems && canClearAll && (
            <div className="relative" data-activity-menu-root="true">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Activity options"
                aria-expanded={menuOpen}
                data-testid="activity-overflow-menu-button"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <MoreVertical className="w-4 h-4" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-10 z-30 w-40 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setConfirmClearOpen(true);
                    }}
                    data-testid="activity-clear-all-option"
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Clear all</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Small "Turn on notifications" banner — shown ONLY when notifications are off */}
      {showTurnOnNotificationsBanner && (
        <div
          data-testid="turn-on-notifications-banner"
          className="rounded-xl bg-blue-50/90 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60 px-3.5 py-2.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <BellRing
              className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0"
              aria-hidden="true"
            />
            <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
              Notifications are off
            </p>
          </div>
          <button
            type="button"
            disabled={enablingPush}
            onClick={() => void handleEnableNotifications()}
            data-testid="turn-on-notifications-button"
            className="min-h-[32px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-60"
          >
            {enablingPush ? 'Turning on...' : 'Turn on notifications'}
          </button>
        </div>
      )}

      {/* Notification Stream Grouped by Today and Earlier */}
      {activeScope === 'business' && activeBusinessProfile ? (
        <div data-testid="business-notifications-list" className="space-y-4">
          {businessGroups.length === 0 ? (
            <div
              data-testid="business-notifications-empty"
              className="py-16 text-center space-y-2"
            >
              <Bell className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No notifications yet
              </p>
            </div>
          ) : (
            businessGroups.map((group) => (
              <div key={group.id} className="space-y-1.5">
                <h2 className="px-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {group.label}
                </h2>
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                  {group.items.map((notif) => {
                    const formatted = formatActivityNotificationDisplay({
                      actorName: notif.actorName,
                      type: notif.type,
                      title: notif.title,
                      body: notif.body,
                    });
                    return (
                      <SwipeableRow
                        key={notif.id}
                        actions={
                          onDeleteBusinessNotification
                            ? [
                                {
                                  id: 'delete',
                                  label: 'Delete',
                                  tone: 'danger',
                                  icon: <Trash2 className="w-4 h-4" aria-hidden="true" />,
                                  onClick: () =>
                                    void onDeleteBusinessNotification(notif.id),
                                },
                              ]
                            : []
                        }
                      >
                        <button
                          type="button"
                          data-testid={`business-notification-item-${notif.id}`}
                          onClick={() => {
                            void onMarkBusinessNotificationRead?.(notif.id);
                            onOpenBusinessNotification?.(notif);
                          }}
                          className="w-full px-3.5 py-3 flex items-start gap-3 text-left bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                        >
                          <div className="shrink-0 pt-0.5">
                            <Avatar
                              src={notif.actorAvatar}
                              name={formatted.actorName}
                              size="md"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm text-slate-800 dark:text-slate-200 leading-snug">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {formatted.actorName}
                              </span>{' '}
                              <span>{formatted.actionText}</span>
                              <span className="text-xs text-slate-400 ml-1.5 tabular-nums whitespace-nowrap">
                                {formatRelativeTime(notif.createdAtMs)}
                              </span>
                            </p>
                            {formatted.bodyText && (
                              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                                {formatted.bodyText}
                              </p>
                            )}
                          </div>
                          {!notif.read && (
                            <span
                              aria-label="Unread"
                              data-testid="unread-blue-dot"
                              className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-2"
                            />
                          )}
                        </button>
                      </SwipeableRow>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div data-testid="personal-notifications-list" className="space-y-4">
          {personalGroups.length === 0 ? (
            <div
              data-testid="personal-notifications-empty"
              className="py-16 text-center space-y-2"
            >
              <Bell className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No notifications yet
              </p>
            </div>
          ) : (
            personalGroups.map((group) => (
              <div key={group.id} className="space-y-1.5">
                <h2 className="px-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {group.label}
                </h2>
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                  {group.items.map((notif) => {
                    const formatted = formatActivityNotificationDisplay(notif);
                    return (
                      <SwipeableRow
                        key={notif.id}
                        actions={[
                          {
                            id: 'delete',
                            label: 'Delete',
                            tone: 'danger',
                            icon: <Trash2 className="w-4 h-4" aria-hidden="true" />,
                            onClick: () => void onDeleteNotification(notif.id),
                          },
                        ]}
                      >
                        <button
                          type="button"
                          data-testid={`notification-item-${notif.id}`}
                          onClick={() => {
                            if (!notif.read) {
                              onMarkRead(notif.id);
                            }
                            onOpenNotification?.(notif);
                          }}
                          className="w-full px-3.5 py-3 flex items-start gap-3 text-left bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                        >
                          <div className="shrink-0 pt-0.5">
                            {notif.isAnnouncement ? (
                              <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                                <Megaphone className="w-4 h-4" aria-hidden="true" />
                              </div>
                            ) : (
                              <Avatar
                                src={notif.actorAvatar}
                                name={formatted.actorName}
                                size="md"
                              />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="text-sm text-slate-800 dark:text-slate-200 leading-snug">
                              <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1 align-baseline">
                                <span>{formatted.actorName}</span>
                                {!notif.isAnnouncement &&
                                  notif.actorId &&
                                  verifiedSet.has(notif.actorId) && (
                                    <VerifiedBadge size={13} />
                                  )}
                              </span>{' '}
                              <span>{formatted.actionText}</span>
                              <span className="text-xs text-slate-400 ml-1.5 tabular-nums whitespace-nowrap">
                                {formatRelativeTime(notif.createdAtMs)}
                              </span>
                            </p>
                            {formatted.bodyText && (
                              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                                {formatted.bodyText}
                              </p>
                            )}
                          </div>

                          {!notif.read && (
                            <span
                              aria-label="Unread"
                              data-testid="unread-blue-dot"
                              className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-2"
                            />
                          )}
                        </button>
                      </SwipeableRow>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Clear All Confirmation Modal */}
      {confirmClearOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="clear-activity-title"
          data-testid="clear-all-notifications-dialog"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !clearBusy && setConfirmClearOpen(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h2
                id="clear-activity-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Clear all notifications?
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                All activity notifications will be removed from your list.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={clearBusy}
                onClick={() => setConfirmClearOpen(false)}
                className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearBusy}
                onClick={() => void handleConfirmClearAll()}
                data-testid="confirm-clear-all-notifications"
                className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {clearBusy ? 'Clearing...' : 'Clear all'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
