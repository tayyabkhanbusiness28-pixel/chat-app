'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  Bell,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  MessageSquareCode,
  MessageSquarePlus,
  Mic,
  Moon,
  MoreVertical,
  Phone,
  PhoneCall,
  Pin,
  Search,
  Settings,
  Sun,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useSocket } from '@/context/SocketContext';
import { cn, formatConversationTime } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { DropdownItem, DropdownMenu } from '@/components/ui/dropdown-menu';

const MESSAGE_PREVIEW_ICONS = {
  image: { icon: ImageIcon, label: 'Photo' },
  video: { icon: Video, label: 'Video' },
  voice: { icon: Mic, label: 'Voice message' },
  document: { icon: FileText, label: 'Document' },
  call: { icon: Phone, label: 'Call' },
};

function resolveConversationMeta(conv, currentUserId) {
  if (conv.isGroup) {
    return {
      name: conv.group?.name || 'Group Chat',
      avatar: conv.group?.avatar || '',
      online: (conv.group?.members || []).some(
        (m) => String(m._id) !== String(currentUserId) && m.isOnline
      ),
      memberCount: conv.group?.members?.length || 0,
      isGroup: true,
    };
  }
  const other = (conv.participants || []).find((p) => String(p._id) !== String(currentUserId));
  return {
    name: other?.name || 'Direct Message',
    avatar: other?.avatar || '',
    online: Boolean(other?.isOnline),
    memberCount: 2,
    isGroup: false,
  };
}

export default function LeftSidebar({
  conversations,
  activeConvId,
  onSelectConversation,
  onOpenNewChat,
  onOpenSettings,
  onRefreshConversations,
  typingByConv,
  loading,
}) {
  const { user, logout, unreadNotifications, setUnreadNotifications } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { connected } = useSocket();

  const [filterTab, setFilterTab] = useState('all');
  const [search, setSearch] = useState('');
  const [notifList, setNotifList] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);

  const counts = useMemo(() => {
    let allUnread = 0;
    let personalUnread = 0;
    let groupUnread = 0;
    let archivedCount = 0;
    let onlineContacts = 0;
    const onlineItems = [];

    for (const conv of conversations || []) {
      const meta = resolveConversationMeta(conv, user?._id);
      if (meta.online) {
        onlineContacts += 1;
        if (!conv.isArchived) {
          onlineItems.push({ convId: conv._id, name: meta.name, avatar: meta.avatar });
        }
      }
      if (conv.isArchived) {
        archivedCount += 1;
        continue;
      }
      const unread = conv.unreadCount || 0;
      allUnread += unread;
      if (conv.isGroup) groupUnread += unread;
      else personalUnread += unread;
    }

    return { allUnread, personalUnread, groupUnread, archivedCount, onlineContacts, onlineItems };
  }, [conversations, user?._id]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (conversations || []).filter((conv) => {
      if (filterTab === 'archived') {
        if (!conv.isArchived) return false;
      } else {
        if (conv.isArchived) return false;
        if (filterTab === 'personal' && conv.isGroup) return false;
        if (filterTab === 'groups' && !conv.isGroup) return false;
      }

      if (!q) return true;
      const meta = resolveConversationMeta(conv, user?._id);
      const preview = conv.lastMessage?.content || '';
      return meta.name.toLowerCase().includes(q) || preview.toLowerCase().includes(q);
    });
  }, [conversations, filterTab, search, user?._id]);

  async function toggleConvFlag(convId, action) {
    const res = await fetch(`/api/conversations/${convId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      onRefreshConversations();
      toast.success(`Conversation ${action} updated`);
    } else {
      toast.error('Could not update conversation');
    }
  }

  async function openNotifications() {
    const next = !showNotifs;
    setShowNotifs(next);
    if (next) {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setNotifList(data.notifications || []);
        await fetch('/api/notifications', { method: 'PATCH' });
        setUnreadNotifications(0);
      }
    }
  }

  const filterTabs = [
    { value: 'all', label: 'All', badge: counts.allUnread },
    { value: 'personal', label: 'Direct', badge: counts.personalUnread },
    { value: 'groups', label: 'Groups', badge: counts.groupUnread },
    { value: 'archived', label: 'Archived', badge: counts.archivedCount, muted: true },
  ];

  return (
    <aside className="flex h-full w-full shrink-0 flex-col border-r border-border-subtle bg-surface-1 md:w-80 lg:w-[356px]">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-primary text-white shadow-sm ring-2 ring-accent-primary/20">
            <MessageSquareCode className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-ink-primary">ChatWave</span>
              <span
                title={connected ? 'Real-time Socket.IO active' : 'Reconnecting'}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium',
                  connected
                    ? 'bg-status-ok/15 text-status-ok'
                    : 'bg-status-warn/15 text-status-warn'
                )}
              >
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    connected ? 'bg-status-ok animate-pulse' : 'bg-status-warn'
                  )}
                />
                {connected ? 'Live' : 'Sync'}
              </span>
            </div>
            <p className="text-[11px] text-ink-muted">
              {counts.onlineContacts} active chat{counts.onlineContacts === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Link href="/calls" title="Call History" className="hidden md:inline-flex">
            <Button
              variant="ghost"
              size="icon"
              className="transition-transform hover:scale-105"
            >
              <PhoneCall className="h-4 w-4" />
            </Button>
          </Link>
          <Link href="/dashboard" title="Analytics Dashboard" className="hidden md:inline-flex">
            <Button
              variant="ghost"
              size="icon"
              className="transition-transform hover:scale-105"
            >
              <LayoutDashboard className="h-4 w-4" />
            </Button>
          </Link>

          <div className="relative">
            <Button
              variant="ghost"
              size="icon"
              title="Notifications"
              onClick={openNotifications}
              className="transition-transform hover:scale-105"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-primary px-1 text-[10px] font-bold text-white shadow">
                  {unreadNotifications}
                </span>
              )}
            </Button>

            {showNotifs && (
              <div className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-border-subtle bg-surface-1 p-3 shadow-xl">
                <div className="mb-2 flex items-center justify-between border-b border-border-subtle pb-1.5">
                  <span className="text-xs font-semibold text-ink-primary">Notifications</span>
                  <button
                    type="button"
                    onClick={() => setShowNotifs(false)}
                    className="text-[11px] text-ink-muted hover:text-ink-primary cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <ScrollArea className="max-h-60 space-y-2 pr-1">
                  {notifList.length === 0 && (
                    <p className="py-5 text-center text-xs text-ink-muted">
                      You&apos;re all caught up.
                    </p>
                  )}
                  {notifList.map((n) => (
                    <div
                      key={n._id}
                      className="rounded-xl border border-border-subtle bg-surface-2 p-2.5 text-xs transition-colors hover:border-accent-primary/40"
                    >
                      <p className="font-semibold text-ink-primary">{n.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-ink-muted">{n.body}</p>
                    </div>
                  ))}
                </ScrollArea>
              </div>
            )}
          </div>

          <Button
            variant="ghost"
            size="icon"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            onClick={toggleTheme}
            className="transition-transform hover:scale-105"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-status-warn" />
            ) : (
              <Moon className="h-4 w-4 text-accent-primary" />
            )}
          </Button>

          <Button
            variant="ghost"
            size="icon"
            title="Profile & Settings"
            onClick={onOpenSettings}
            className="hidden md:inline-flex transition-transform hover:scale-105"
          >
            <Settings className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* User Profile Card + New Chat CTA */}
      <div className="border-b border-border-subtle p-3">
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-border-subtle bg-surface-2/70 p-2.5 transition-colors hover:bg-surface-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer group"
          >
            <Avatar src={user?.avatar} name={user?.name} online showStatus size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-ink-primary group-hover:text-accent-primary transition-colors">
                {user?.name || 'ChatWave User'}
              </p>
              <p className="truncate text-[11px] text-ink-muted">
                {user?.bio || `@${user?.username || 'member'}`}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              size="sm"
              onClick={onOpenNewChat}
              className="rounded-xl px-3 shadow-xs transition-transform hover:-translate-y-0.5"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>New</span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="Sign Out"
              onClick={logout}
              className="h-8 w-8 hover:bg-status-err/10"
            >
              <LogOut className="h-4 w-4 text-status-err" />
            </Button>
          </div>
        </div>
      </div>

      {/* Search Bar & Filter Pills */}
      <div className="space-y-2.5 border-b border-border-subtle px-3 py-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search people, groups, or messages..."
            className="pl-9 pr-8 rounded-xl bg-surface-2/80 focus-visible:bg-surface-1"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-2.5 rounded p-0.5 text-ink-muted hover:text-ink-primary cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1 rounded-xl border border-border-subtle bg-surface-2 p-1">
          {filterTabs.map((t) => {
            const active = filterTab === t.value;
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => setFilterTab(t.value)}
                className={cn(
                  'flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[11px] font-medium transition-all cursor-pointer',
                  active
                    ? 'bg-surface-1 text-ink-primary shadow-xs'
                    : 'text-ink-muted hover:text-ink-primary'
                )}
              >
                <span className="truncate">{t.label}</span>
                {t.badge > 0 && (
                  <span
                    className={cn(
                      'inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold',
                      t.muted
                        ? 'bg-surface-2 text-ink-muted border border-border-subtle'
                        : 'bg-accent-primary text-white'
                    )}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {counts.onlineItems.length > 0 && (
          <div className="pt-1">
            <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              <span>Online Now</span>
              <span className="text-status-ok">{counts.onlineItems.length} active</span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {counts.onlineItems.slice(0, 10).map((item) => (
                <button
                  key={item.convId}
                  type="button"
                  title={`Chat with ${item.name}`}
                  onClick={() => onSelectConversation(item.convId)}
                  className="group flex shrink-0 flex-col items-center gap-1 cursor-pointer"
                >
                  <Avatar
                    src={item.avatar}
                    name={item.name}
                    online
                    showStatus
                    size="sm"
                    className="transition-transform duration-150 group-hover:scale-105"
                  />
                  <span className="max-w-[44px] truncate text-[10px] text-ink-muted group-hover:text-ink-primary">
                    {item.name.split(' ')[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Conversation List */}
      <ScrollArea className="flex-1 p-2 space-y-1">
        {loading && (
          <div className="space-y-2 p-2">
            {[1, 2, 3, 4].map((skeleton) => (
              <div
                key={skeleton}
                className="flex items-center gap-3 rounded-xl border border-border-subtle/50 bg-surface-2/40 p-3 animate-pulse"
              >
                <div className="h-10 w-10 rounded-full bg-surface-2" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-2/3 rounded bg-surface-2" />
                  <div className="h-2.5 w-1/2 rounded bg-surface-2" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2.5 px-4 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border-subtle bg-surface-2 text-ink-muted">
              {filterTab === 'archived' ? (
                <Archive className="h-5 w-5" />
              ) : filterTab === 'groups' ? (
                <Users className="h-5 w-5" />
              ) : (
                <MessageSquare className="h-5 w-5" />
              )}
            </div>
            <div>
              <p className="text-xs font-semibold text-ink-primary">
                {search ? 'No matching chats' : `No ${filterTab === 'all' ? '' : filterTab} conversations`}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                {search
                  ? 'Try another name or keyword.'
                  : 'Click "New" above to start a direct chat or group.'}
              </p>
            </div>
            {!search && (
              <Button size="sm" variant="secondary" onClick={onOpenNewChat}>
                <MessageSquarePlus className="h-3.5 w-3.5" /> Start Conversation
              </Button>
            )}
          </div>
        )}

        {filtered.map((conv) => {
          const meta = resolveConversationMeta(conv, user?._id);
          const isActive = conv._id === activeConvId;
          const typingNames = Object.values(typingByConv?.[conv._id] || {});
          const lastMsg = conv.lastMessage;
          const mediaHint =
            lastMsg && !lastMsg.deletedForEveryone && !lastMsg.content
              ? MESSAGE_PREVIEW_ICONS[lastMsg.type]
              : null;
          const MediaIcon = mediaHint?.icon;

          const previewText =
            typingNames.length > 0
              ? `${typingNames[0]} is typing...`
              : lastMsg
              ? lastMsg.deletedForEveryone
                ? 'This message was deleted'
                : lastMsg.content || mediaHint?.label || 'Attachment'
              : 'Start the conversation';

          return (
            <div
              key={conv._id}
              onClick={() => onSelectConversation(conv._id)}
              className={cn(
                'group relative flex items-center justify-between gap-2.5 rounded-2xl border px-3 py-2.5 transition-all duration-150 cursor-pointer',
                isActive
                  ? 'border-accent-primary/40 bg-accent-primary/12 shadow-xs'
                  : 'border-transparent hover:border-border-subtle hover:bg-surface-2/85 hover:translate-x-0.5'
              )}
            >
              {isActive && (
                <span className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-accent-primary" />
              )}

              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar
                  src={meta.avatar}
                  name={meta.name}
                  online={meta.online}
                  showStatus={!meta.isGroup}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-ink-primary">
                        {meta.name}
                      </span>
                      {meta.isGroup && (
                        <span
                          title={`${meta.memberCount} members`}
                          className="inline-flex items-center gap-0.5 rounded-md bg-accent-secondary/15 px-1.5 py-0.5 text-[10px] font-medium text-accent-secondary"
                        >
                          <Users className="h-2.5 w-2.5" />
                          {meta.memberCount}
                        </span>
                      )}
                      {conv.isPinned && <Pin className="h-3 w-3 shrink-0 text-accent-primary" />}
                      {conv.isMuted && <VolumeX className="h-3 w-3 shrink-0 text-ink-muted" />}
                    </div>
                    <span className="shrink-0 text-[10px] font-medium text-ink-muted">
                      {formatConversationTime(conv.lastMessageAt)}
                    </span>
                  </div>

                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <p
                      className={cn(
                        'flex min-w-0 items-center gap-1 truncate text-xs',
                        typingNames.length > 0
                          ? 'font-medium text-accent-secondary'
                          : conv.unreadCount > 0
                          ? 'font-medium text-ink-primary'
                          : 'text-ink-muted'
                      )}
                    >
                      {MediaIcon && <MediaIcon className="h-3.5 w-3.5 shrink-0 text-accent-secondary" />}
                      <span className="truncate">{previewText}</span>
                    </p>

                    {conv.unreadCount > 0 && (
                      <Badge className="h-5 min-w-5 shrink-0 justify-center border-none bg-accent-primary px-1.5 text-[10px] font-bold text-white shadow-xs">
                        {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                <DropdownMenu
                  trigger={
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Conversation options"
                      className="h-7 w-7 opacity-60 transition-opacity group-hover:opacity-100"
                    >
                      <MoreVertical className="h-3.5 w-3.5" />
                    </Button>
                  }
                >
                  <DropdownItem onClick={() => toggleConvFlag(conv._id, 'pin')}>
                    <Pin className="h-3.5 w-3.5" /> {conv.isPinned ? 'Unpin Chat' : 'Pin Chat'}
                  </DropdownItem>
                  <DropdownItem onClick={() => toggleConvFlag(conv._id, 'mute')}>
                    {conv.isMuted ? (
                      <Volume2 className="h-3.5 w-3.5" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5" />
                    )}
                    {conv.isMuted ? 'Unmute Notifications' : 'Mute Notifications'}
                  </DropdownItem>
                  <DropdownItem onClick={() => toggleConvFlag(conv._id, 'archive')}>
                    <Archive className="h-3.5 w-3.5" />
                    {conv.isArchived ? 'Unarchive Chat' : 'Archive Chat'}
                  </DropdownItem>
                </DropdownMenu>
              </div>
            </div>
          );
        })}
      </ScrollArea>

      {/* Desktop Quick Settings & Theme Bar */}
      <div className="hidden items-center justify-between border-t border-border-subtle bg-surface-2/40 px-3 py-2 md:flex">
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink-primary cursor-pointer"
        >
          <Settings className="h-3.5 w-3.5" />
          <span>Settings</span>
        </button>

        <div className="flex items-center gap-1">
          <Link
            href="/calls"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink-primary"
          >
            <PhoneCall className="h-3.5 w-3.5" />
            <span>Calls</span>
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink-primary"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            <span>Stats</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-surface-1 px-2 py-1 text-[11px] font-medium text-ink-primary transition-colors hover:border-accent-primary/50 cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3 w-3 text-status-warn" /> Light
              </>
            ) : (
              <>
                <Moon className="h-3 w-3 text-accent-primary" /> Dark
              </>
            )}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Bottom Navigation */}
      <nav className="grid grid-cols-5 border-t border-border-subtle bg-surface-1 px-1 py-1.5 md:hidden">
        <button
          type="button"
          onClick={() => setFilterTab('all')}
          className={cn(
            'flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium cursor-pointer',
            filterTab === 'all' ? 'text-accent-primary' : 'text-ink-muted'
          )}
        >
          <MessageSquare className="h-4 w-4" />
          Chats
        </button>
        <button
          type="button"
          onClick={() => setFilterTab('groups')}
          className={cn(
            'flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium cursor-pointer',
            filterTab === 'groups' ? 'text-accent-primary' : 'text-ink-muted'
          )}
        >
          <Users className="h-4 w-4" />
          Groups
        </button>
        <button
          type="button"
          onClick={() => setFilterTab('archived')}
          className={cn(
            'flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium cursor-pointer',
            filterTab === 'archived' ? 'text-accent-primary' : 'text-ink-muted'
          )}
        >
          <Archive className="h-4 w-4" />
          Archived
        </button>
        <Link
          href="/dashboard"
          className="flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium text-ink-muted hover:text-ink-primary"
        >
          <LayoutDashboard className="h-4 w-4" />
          Stats
        </Link>
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium text-ink-muted hover:text-ink-primary cursor-pointer"
        >
          <Settings className="h-4 w-4" />
          Settings
        </button>
      </nav>
    </aside>
  );
}
