import { useMemo, useState } from 'react';
import { BellOff, ShieldBan } from 'lucide-react';
import type { ChatThread, UserProfile } from '../../types/social';
import { Avatar } from '../Avatar';
import { SettingsConfirmDialog } from './SettingsConfirmDialog';
import { SettingsEmptyState } from './SettingsEmptyState';
import { SettingsSubScreen } from './SettingsSubScreen';
import { SettingsTabs } from './SettingsTabs';

type BlockedMutedTab = 'blocked' | 'muted';

interface BlockedMutedScreenProps {
  blockedUserIds: string[];
  knownUsers: UserProfile[];
  mutedChatIds: string[];
  threads: ChatThread[];
  onUnblockUser: (targetUid: string) => Promise<void>;
  onUnmuteChat: (chatId: string) => void;
  onBack: () => void;
}

export function BlockedMutedScreen({
  blockedUserIds,
  knownUsers,
  mutedChatIds,
  threads,
  onUnblockUser,
  onUnmuteChat,
  onBack,
}: BlockedMutedScreenProps) {
  const [activeTab, setActiveTab] = useState<BlockedMutedTab>('blocked');
  const [pendingUnblock, setPendingUnblock] = useState<{
    uid: string;
    name: string;
  } | null>(null);
  const [unblocking, setUnblocking] = useState(false);

  const usersByUid = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of knownUsers) {
      if (u?.uid) map.set(u.uid, u);
    }
    return map;
  }, [knownUsers]);

  const blockedEntries = useMemo(
    () =>
      blockedUserIds.map((uid) => {
        const user = usersByUid.get(uid);
        return {
          uid,
          displayName: user?.displayName || 'Looma member',
          handle: user?.handle ? `@${user.handle}` : '',
          avatarUrl: user?.avatarUrl || '',
        };
      }),
    [blockedUserIds, usersByUid]
  );

  const mutedEntries = useMemo(() => {
    const threadsById = new Map<string, ChatThread>();
    for (const t of threads) {
      threadsById.set(t.id, t);
    }
    return mutedChatIds.map((chatId) => {
      const thread = threadsById.get(chatId);
      return {
        chatId,
        title: thread?.title || 'Muted conversation',
        subtitle: thread?.partnerHandle
          ? `@${thread.partnerHandle.replace(/^@+/, '')}`
          : thread?.isGroup
            ? 'Group chat'
            : 'Direct chat',
        avatarUrl: thread?.partnerAvatar || '',
      };
    });
  }, [mutedChatIds, threads]);

  const handleConfirmUnblock = async () => {
    if (!pendingUnblock || unblocking) return;
    setUnblocking(true);
    try {
      await onUnblockUser(pendingUnblock.uid);
      setPendingUnblock(null);
    } finally {
      setUnblocking(false);
    }
  };

  return (
    <SettingsSubScreen
      title="Blocked & Muted"
      onBack={onBack}
      padded={false}
      testId="settings-blocked-muted-screen"
    >
      <SettingsTabs<BlockedMutedTab>
        ariaLabel="Blocked and muted lists"
        testId="blocked-muted-tabs"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'blocked', label: 'Blocked', count: blockedEntries.length },
          { id: 'muted', label: 'Muted chats', count: mutedEntries.length },
        ]}
      />

      {activeTab === 'blocked' ? (
        blockedEntries.length === 0 ? (
          <SettingsEmptyState
            testId="blocked-empty-state"
            icon={<ShieldBan className="w-5 h-5" />}
            title="No blocked accounts"
            description="Accounts you block will appear here. They cannot message you or interact with your posts."
          />
        ) : (
          <ul className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {blockedEntries.map((entry) => (
              <li
                key={entry.uid}
                className="min-h-[64px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar src={entry.avatarUrl} name={entry.displayName} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {entry.displayName}
                    </p>
                    {entry.handle && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {entry.handle}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPendingUnblock({ uid: entry.uid, name: entry.displayName })
                  }
                  className="shrink-0 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 cursor-pointer"
                >
                  Unblock
                </button>
              </li>
            ))}
          </ul>
        )
      ) : mutedEntries.length === 0 ? (
        <SettingsEmptyState
          testId="muted-empty-state"
          icon={<BellOff className="w-5 h-5" />}
          title="No muted chats"
          description="Conversations you mute will appear here. You can unmute them at any time."
        />
      ) : (
        <ul className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
          {mutedEntries.map((entry) => (
            <li
              key={entry.chatId}
              className="min-h-[64px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar src={entry.avatarUrl} name={entry.title} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {entry.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {entry.subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onUnmuteChat(entry.chatId)}
                className="shrink-0 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 cursor-pointer"
              >
                Unmute
              </button>
            </li>
          ))}
        </ul>
      )}

      <SettingsConfirmDialog
        open={Boolean(pendingUnblock)}
        title={`Unblock ${pendingUnblock?.name || 'this account'}?`}
        description="They will be able to view your public posts and message you according to your privacy settings."
        confirmLabel={unblocking ? 'Unblocking...' : 'Unblock'}
        loading={unblocking}
        onConfirm={handleConfirmUnblock}
        onCancel={() => setPendingUnblock(null)}
        testId="unblock-confirm-dialog"
      />
    </SettingsSubScreen>
  );
}
