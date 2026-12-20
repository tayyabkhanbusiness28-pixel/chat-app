'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  Bell,
  Check,
  CheckCheck,
  CircleDot,
  FileText,
  Home,
  Image as ImageIcon,
  LogOut,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  Moon,
  MoreVertical,
  Phone,
  PhoneCall,
  Pin,
  Plus,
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
import { useChatStore } from '@/store/useChatStore';
import { cn, formatConversationTime } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs } from '@/components/ui/tabs';
import { DropdownItem, DropdownMenu } from '@/components/ui/dropdown-menu';

const SIDEBAR_TABS = [
  { value: 'all', label: 'All' },
  { value: 'direct', label: 'Direct' },
  { value: 'groups', label: 'Groups' },
  { value: 'archived', label: 'Archived' },
];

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
  const { socket, connected } = useSocket();
  const sidebarTab = useChatStore((s) => s.sidebarTab);
  const setSidebarTab = useChatStore((s) => s.setSidebarTab);
  const unseenStatusCount = useChatStore((s) => s.unseenStatusCount);
  const setUnseenStatusCount = useChatStore((s) => s.setUnseenStatusCount);

  const [search, setSearch] = useState('');
  const [notifList, setNotifList] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);

  useEffect(() => {
    if (!user?._id) return undefined;
    const syncUnseenStatuses = () => {
      fetch('/api/statuses', { cache: 'no-store', credentials: 'same-origin' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.ok) setUnseenStatusCount(d.unseenTotal || 0);
        })
        .catch(() => {});
    };
    syncUnseenStatuses();
    if (!socket) return undefined;
    socket.on('status:new', syncUnseenStatuses);
    socket.on('status:viewed', syncUnseenStatuses);
    socket.on('status:deleted', syncUnseenStatuses);
    return () => {
      socket.off('status:new', syncUnseenStatuses);
      socket.off('status:viewed', syncUnseenStatuses);
      socket.off('status:deleted', syncUnseenStatuses);
    };
  }, [user?._id, socket, setUnseenStatusCount]);

  const { groupConvs, peopleConvs, archivedConvs, onlineUsers } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const groups = [];
    const people = [];
    const archived = [];
    const online = [];

    for (const conv of conversations || []) {
      const meta = resolveConversationMeta(conv, user?._id);
      if (!conv.isGroup && !conv.isArchived && meta.online) {
        online.push({ convId: conv._id, name: meta.name, avatar: meta.avatar });
      }
      const preview = conv.lastMessage?.content || '';
      const matches =
        !q || meta.name.toLowerCase().includes(q) || preview.toLowerCase().includes(q);
      if (!matches) continue;

      if (conv.isArchived) archived.push(conv);
      else if (conv.isGroup) groups.push(conv);
      else people.push(conv);
    }

    return { groupConvs: groups, peopleConvs: people, archivedConvs: archived, onlineUsers: online };
  }, [conversations, search, user?._id]);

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

  function renderConversationRow(conv) {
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

    const lastMsgMine =
      lastMsg && String(lastMsg.sender?._id || lastMsg.sender) === String(user?._id);
    const othersCount = (conv.participants || []).length - 1;
    const lastMsgRead =
      lastMsgMine &&
      othersCount > 0 &&
      (lastMsg.readBy || []).some((id) => String(id) !== String(user?._id));

    return (
      <div
        key={conv._id}
        onClick={() => onSelectConversation(conv._id)}
        className={cn(
          'group flex items-center justify-between gap-2.5 rounded-2xl px-2.5 py-2 transition-all duration-150 cursor-pointer',
          isActive
            ? 'bg-accent-primary/10 ring-1 ring-accent-primary/30'
            : 'hover:bg-surface-2/85'
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar
            src={meta.avatar}
            name={meta.name}
            online={meta.online}
            showStatus={!meta.isGroup}
            size="md"
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-1">
                <span className="truncate text-[13px] font-semibold text-ink-primary">
                  {meta.name}
                </span>
                {conv.isPinned && <Pin className="h-3 w-3 shrink-0 text-accent-primary" />}
                {conv.isMuted && <VolumeX className="h-3 w-3 shrink-0 text-ink-muted" />}
              </div>
              <span className="shrink-0 text-[10px] text-ink-muted">
                {formatConversationTime(conv.lastMessageAt)}
              </span>
            </div>

            <div className="mt-0.5 flex items-center justify-between gap-2">
              <p
                className={cn(
                  'flex min-w-0 items-center gap-1 truncate text-[11px]',
                  typingNames.length > 0
                    ? 'font-medium text-accent-secondary'
                    : conv.unreadCount > 0
                    ? 'font-medium text-ink-primary'
                    : 'text-ink-muted'
                )}
              >
                {MediaIcon && <MediaIcon className="h-3 w-3 shrink-0 text-accent-secondary" />}
                <span className="truncate">{previewText}</span>
              </p>

              <div className="flex shrink-0 items-center gap-1">
                {conv.unreadCount > 0 ? (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-status-ok px-1.5 text-[10px] font-bold text-white shadow-xs">
                    {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                  </span>
                ) : lastMsgMine ? (
                  lastMsgRead ? (
                    <CheckCheck className="h-3.5 w-3.5 text-accent-primary" />
                  ) : (
                    <Check className="h-3.5 w-3.5 text-ink-muted" />
                  )
                ) : null}

                <div onClick={(e) => e.stopPropagation()}>
                  <DropdownMenu
                    trigger={
                      <button
                        type="button"
                        aria-label="Conversation options"
                        className="hidden rounded-lg p-0.5 text-ink-muted hover:bg-surface-2 hover:text-ink-primary group-hover:inline-flex cursor-pointer"
                      >
                        <MoreVertical className="h-3.5 w-3.5" />
                      </button>
                    }
                  >
                    <DropdownItem onClick={() => toggleConvFlag(conv._id, 'pin')}>
                      <Pin className="h-3.5 w-3.5" /> {conv.isPinned ? 'Unpin' : 'Pin Chat'}
                    </DropdownItem>
                    <DropdownItem onClick={() => toggleConvFlag(conv._id, 'mute')}>
                      {conv.isMuted ? (
                        <Volume2 className="h-3.5 w-3.5" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" />
                      )}
                      {conv.isMuted ? 'Unmute' : 'Mute'}
                    </DropdownItem>
                    <DropdownItem onClick={() => toggleConvFlag(conv._id, 'archive')}>
                      <Archive className="h-3.5 w-3.5" />
                      {conv.isArchived ? 'Unarchive' : 'Archive'}
                    </DropdownItem>
                  </DropdownMenu>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col gap-3 md:w-auto md:flex-row md:gap-4 shrink-0">
      {/* Column 1: Floating Indigo Navigation Rail (Desktop) */}
      <nav
        aria-label="Primary Sidebar Navigation"
        className="relative hidden h-full w-[68px] shrink-0 flex-col items-center justify-between rounded-3xl bg-accent-primary py-5 text-white shadow-md md:flex"
      >
        <div className="flex flex-col items-center gap-6 w-full">
          {/* Top User Avatar */}
          <button
            type="button"
            title={`${user?.name || 'Profile'} — Open Settings`}
            onClick={onOpenSettings}
            className="relative rounded-full ring-2 ring-white/40 transition-transform hover:scale-105 cursor-pointer"
          >
            <Avatar src={user?.avatar} name={user?.name} size="md" />
            <span
              title={connected ? 'Real-time connected' : 'Sync mode'}
              className={cn(
                'absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-accent-primary',
                connected ? 'bg-status-ok' : 'bg-status-warn'
              )}
            />
          </button>

          {/* Rail Icons */}
          <div className="flex w-full flex-col items-center gap-2">
            <Link
              href="/dashboard"
              title="Dashboard"
              className="flex h-11 w-full items-center justify-center text-white/75 transition-all hover:bg-white/10 hover:text-white"
            >
              <Home className="h-5 w-5" />
            </Link>

            <button
              type="button"
              title="Chats"
              onClick={() => setSidebarTab('all')}
              className={cn(
                'relative flex h-11 w-full items-center justify-center transition-all cursor-pointer',
                sidebarTab !== 'archived'
                  ? 'bg-white/15 text-white'
                  : 'text-white/75 hover:bg-white/10 hover:text-white'
              )}
            >
              {sidebarTab !== 'archived' && (
                <span className="absolute right-0 top-2 bottom-2 w-1 rounded-l-full bg-white" />
              )}
              <MessageSquare className="h-5 w-5" />
            </button>

            <Link
              href="/status"
              title="Status Updates"
              className="relative flex h-11 w-full items-center justify-center text-white/75 transition-all hover:bg-white/10 hover:text-white"
            >
              <CircleDot className="h-5 w-5" />
              {unseenStatusCount > 0 && (
                <span className="absolute right-3.5 top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-status-ok px-1 text-[9px] font-bold text-white">
                  {unseenStatusCount}
                </span>
              )}
            </Link>

            <div className="relative flex w-full justify-center">
              <button
                type="button"
                title="Notifications"
                onClick={openNotifications}
                className="relative flex h-11 w-full items-center justify-center text-white/75 transition-all hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <Bell className="h-5 w-5" />
                {unreadNotifications > 0 && (
                  <span className="absolute right-3.5 top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-status-ok px-1 text-[9px] font-bold text-white">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              {showNotifs && (
                <div className="absolute left-[76px] top-0 z-50 w-72 rounded-2xl border border-border-subtle bg-surface-1 p-3 text-ink-primary shadow-xl">
                  <div className="mb-2 flex items-center justify-between border-b border-border-subtle pb-1.5">
                    <span className="text-xs font-semibold">Notifications</span>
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
                        className="rounded-xl border border-border-subtle bg-surface-2 p-2.5 text-xs"
                      >
                        <p className="font-semibold text-ink-primary">{n.title}</p>
                        <p className="mt-0.5 line-clamp-2 text-ink-muted">{n.body}</p>
                      </div>
                    ))}
                  </ScrollArea>
                </div>
              )}
            </div>

            <Link
              href="/calls"
              title="Call History"
              className="flex h-11 w-full items-center justify-center text-white/75 transition-all hover:bg-white/10 hover:text-white"
            >
              <PhoneCall className="h-5 w-5" />
            </Link>

            <button
              type="button"
              title="Archived Chats"
              onClick={() => setSidebarTab(sidebarTab === 'archived' ? 'all' : 'archived')}
              className={cn(
                'relative flex h-11 w-full items-center justify-center transition-all cursor-pointer',
                sidebarTab === 'archived'
                  ? 'bg-white/15 text-white'
                  : 'text-white/75 hover:bg-white/10 hover:text-white'
              )}
            >
              {sidebarTab === 'archived' && (
                <span className="absolute right-0 top-2 bottom-2 w-1 rounded-l-full bg-white" />
              )}
              <Archive className="h-5 w-5" />
            </button>

            <button
              type="button"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              onClick={toggleTheme}
              className="flex h-11 w-full items-center justify-center text-white/75 transition-all hover:bg-white/10 hover:text-white cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>

            <button
              type="button"
              title="Settings"
              onClick={onOpenSettings}
              className="flex h-11 w-full items-center justify-center text-white/75 transition-all hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Bottom Sign Out */}
        <button
          type="button"
          title="Sign Out"
          onClick={logout}
          className="flex h-11 w-full items-center justify-center text-white/80 transition-all hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <LogOut className="h-5 w-5" />
        </button>
      </nav>

      {/* Column 2: Search + Floating Groups & People Cards */}
      <aside className="flex h-full w-full flex-col gap-3.5 md:w-[310px] lg:w-[340px]">
        {/* Mobile Top Profile Bar */}
        <div className="flex items-center justify-between rounded-2xl border border-border-subtle/70 bg-surface-1 px-3.5 py-2.5 shadow-sm md:hidden">
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <Avatar src={user?.avatar} name={user?.name} online showStatus size="sm" />
            <div>
              <p className="text-xs font-bold text-ink-primary">{user?.name}</p>
              <p className="text-[10px] text-ink-muted">ChatWave</p>
            </div>
          </button>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={toggleTheme} title="Toggle theme">
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={onOpenSettings} title="Settings">
              <Settings className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={logout} title="Sign Out">
              <LogOut className="h-4 w-4 text-status-err" />
            </Button>
          </div>
        </div>

        {/* Floating Search Card */}
        <div className="flex items-center gap-2 rounded-2xl border border-border-subtle/60 bg-surface-1 px-3 py-2 shadow-sm">
          <Search className="h-4 w-4 shrink-0 text-ink-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            className="h-8 border-none bg-transparent px-1 text-sm shadow-none focus-visible:ring-0"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="rounded p-1 text-ink-muted hover:text-ink-primary cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <Button
            size="sm"
            onClick={onOpenNewChat}
            title="New Chat or Group"
            className="h-8 rounded-xl px-2.5 text-xs shrink-0"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span>New</span>
          </Button>
        </div>

        {/* All / Direct / Groups / Archived Filter Tabs */}
        <Tabs tabs={SIDEBAR_TABS} value={sidebarTab} onChange={setSidebarTab} />

        {/* Live Online Users Strip */}
        {onlineUsers.length > 0 && sidebarTab !== 'archived' && (
          <div className="flex items-center gap-2 overflow-x-auto rounded-2xl border border-border-subtle/60 bg-surface-1 px-3 py-2 shadow-sm">
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-status-ok">
              Online ({onlineUsers.length})
            </span>
            <div className="flex items-center gap-1.5">
              {onlineUsers.slice(0, 8).map((u) => (
                <button
                  key={u.convId}
                  type="button"
                  onClick={() => onSelectConversation(u.convId)}
                  title={`Chat with ${u.name}`}
                  className="shrink-0 rounded-full transition-transform hover:scale-105 cursor-pointer"
                >
                  <Avatar src={u.avatar} name={u.name} online showStatus size="sm" />
                </button>
              ))}
            </div>
          </div>
        )}

        {sidebarTab === 'archived' ? (
          /* Archived Chats Card */
          <div className="flex min-h-0 flex-1 flex-col rounded-3xl border border-border-subtle/60 bg-surface-1 p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-ink-primary">Archived</h2>
              <button
                type="button"
                onClick={() => setSidebarTab('all')}
                className="text-xs font-medium text-accent-primary hover:underline cursor-pointer"
              >
                Back to Chats
              </button>
            </div>
            <ScrollArea className="flex-1 space-y-1 pr-1">
              {archivedConvs.length === 0 ? (
                <p className="py-10 text-center text-xs text-ink-muted">No archived chats.</p>
              ) : (
                archivedConvs.map(renderConversationRow)
              )}
            </ScrollArea>
          </div>
        ) : sidebarTab === 'direct' ? (
          <div className="flex min-h-0 flex-1 flex-col rounded-3xl border border-border-subtle/60 bg-surface-1 p-4 shadow-sm">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-base font-bold tracking-tight text-ink-primary">Direct Chats</h2>
              <button
                type="button"
                onClick={onOpenNewChat}
                title="Start Direct Chat"
                className="rounded-lg p-1 text-ink-muted transition-colors hover:bg-surface-2 hover:text-accent-primary cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <ScrollArea className="flex-1 space-y-1 pr-1">
              {peopleConvs.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-muted">No direct conversations.</p>
              ) : (
                peopleConvs.map(renderConversationRow)
              )}
            </ScrollArea>
          </div>
        ) : sidebarTab === 'groups' ? (
          <div className="flex min-h-0 flex-1 flex-col rounded-3xl border border-border-subtle/60 bg-surface-1 p-4 shadow-sm">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-base font-bold tracking-tight text-ink-primary">Groups</h2>
              <button
                type="button"
                onClick={onOpenNewChat}
                title="Create Group"
                className="rounded-lg p-1 text-ink-muted transition-colors hover:bg-surface-2 hover:text-accent-primary cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <ScrollArea className="flex-1 space-y-1 pr-1">
              {groupConvs.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-muted">No group conversations.</p>
              ) : (
                groupConvs.map(renderConversationRow)
              )}
            </ScrollArea>
          </div>
        ) : (
          <>
            {/* Groups Card */}
            <div className="flex max-h-[42%] min-h-[160px] flex-col rounded-3xl border border-border-subtle/60 bg-surface-1 p-4 shadow-sm">
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="text-base font-bold tracking-tight text-ink-primary">Groups</h2>
                <button
                  type="button"
                  onClick={onOpenNewChat}
                  title="Create Group"
                  className="rounded-lg p-1 text-ink-muted transition-colors hover:bg-surface-2 hover:text-accent-primary cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <ScrollArea className="flex-1 space-y-1 pr-1">
                {loading && (
                  <p className="py-4 text-center text-xs text-ink-muted">Loading groups...</p>
                )}
                {!loading && groupConvs.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-6 text-center">
                    <Users className="h-6 w-6 text-ink-muted/40" />
                    <p className="mt-1.5 text-xs text-ink-muted">No group chats yet</p>
                  </div>
                )}
                {groupConvs.map(renderConversationRow)}
              </ScrollArea>
            </div>

            {/* People Card */}
            <div className="flex min-h-0 flex-1 flex-col rounded-3xl border border-border-subtle/60 bg-surface-1 p-4 shadow-sm">
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="text-base font-bold tracking-tight text-ink-primary">People</h2>
                <button
                  type="button"
                  onClick={onOpenNewChat}
                  title="Start Direct Chat"
                  className="rounded-lg p-1 text-ink-muted transition-colors hover:bg-surface-2 hover:text-accent-primary cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <ScrollArea className="flex-1 space-y-1 pr-1">
                {loading && (
                  <p className="py-4 text-center text-xs text-ink-muted">Loading people...</p>
                )}
                {!loading && peopleConvs.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <MessageSquare className="h-6 w-6 text-ink-muted/40" />
                    <p className="mt-1.5 text-xs text-ink-muted">
                      Click &ldquo;New&rdquo; above to message someone.
                    </p>
                  </div>
                )}
                {peopleConvs.map(renderConversationRow)}
              </ScrollArea>
            </div>
          </>
        )}

        {/* Mobile Bottom Navigation */}
        <nav className="grid grid-cols-5 rounded-2xl bg-accent-primary px-1 py-1.5 text-white shadow-md md:hidden">
          <button
            type="button"
            onClick={() => setSidebarTab('all')}
            className={cn(
              'flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium cursor-pointer',
              sidebarTab !== 'archived' ? 'text-white font-semibold' : 'text-white/75'
            )}
          >
            <MessageSquare className="h-4 w-4" />
            Chats
          </button>
          <Link
            href="/status"
            className="relative flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium text-white/80"
          >
            <CircleDot className="h-4 w-4" />
            Status
          </Link>
          <Link
            href="/calls"
            className="flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium text-white/80"
          >
            <PhoneCall className="h-4 w-4" />
            Calls
          </Link>
          <Link
            href="/dashboard"
            className="flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium text-white/80"
          >
            <Home className="h-4 w-4" />
            Stats
          </Link>
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium text-white/80 cursor-pointer"
          >
            <Settings className="h-4 w-4" />
            Settings
          </button>
        </nav>
      </aside>
    </div>
  );
}
