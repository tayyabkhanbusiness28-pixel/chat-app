'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  Check,
  CheckCheck,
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
  Search,
  Settings,
  Sun,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { format, isToday, isYesterday } from 'date-fns';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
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

function formatCardTimestamp(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  if (isToday(d)) return `Today, ${format(d, 'h.mma').toLowerCase()}`;
  if (isYesterday(d)) return `Yesterday, ${format(d, 'h.mma').toLowerCase()}`;
  return format(d, 'EEEE, h.mma').toLowerCase();
}

function resolveConversationMeta(conv, currentUserId) {
  if (conv.isGroup) {
    return {
      name: conv.group?.name || 'Group Chat',
      avatar: conv.group?.avatar || '',
      online: (conv.group?.members || []).some(
        (m) => String(m._id) !== String(currentUserId) && m.isOnline
      ),
      isGroup: true,
    };
  }
  const other = (conv.participants || []).find((p) => String(p._id) !== String(currentUserId));
  return {
    name: other?.name || 'Direct Message',
    avatar: other?.avatar || '',
    online: Boolean(other?.isOnline),
    isGroup: false,
  };
}

export default function LeftSidebar({
  conversations,
  activeConvId,
  activeView = 'chats',
  onChangeView,
  onSelectConversation,
  onOpenNewChat,
  onOpenSettings,
  onRefreshConversations,
  typingByConv,
  loading,
}) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [search, setSearch] = useState('');

  const { groups, people, archived } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const gList = [];
    const pList = [];
    const aList = [];

    for (const conv of conversations || []) {
      const meta = resolveConversationMeta(conv, user?._id);
      const preview = conv.lastMessage?.content || '';
      if (q && !meta.name.toLowerCase().includes(q) && !preview.toLowerCase().includes(q)) {
        continue;
      }
      if (conv.isArchived) {
        aList.push(conv);
      } else if (conv.isGroup) {
        gList.push(conv);
      } else {
        pList.push(conv);
      }
    }

    return { groups: gList, people: pList, archived: aList };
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

    const lastSentByMe =
      lastMsg && String(lastMsg.sender?._id || lastMsg.sender) === String(user?._id);
    const othersCount = (conv.participants || []).length - 1;
    const isLastRead =
      lastSentByMe &&
      othersCount > 0 &&
      (lastMsg.readBy || []).filter((id) => String(id) !== String(user?._id)).length >= 1;

    return (
      <div
        key={conv._id}
        onClick={() => onSelectConversation(conv._id)}
        className={cn(
          'group flex items-center justify-between gap-2.5 rounded-2xl border-b border-border-subtle/50 px-2.5 py-2.5 last:border-b-0 transition-all duration-150 cursor-pointer',
          isActive
            ? 'bg-accent-primary/10 rounded-2xl border-b-transparent'
            : 'hover:bg-surface-2/80 hover:rounded-2xl'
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
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1">
                <span className="truncate text-sm font-semibold text-ink-primary">{meta.name}</span>
                {conv.isPinned && <Pin className="h-3 w-3 shrink-0 text-accent-primary" />}
                {conv.isMuted && <VolumeX className="h-3 w-3 shrink-0 text-ink-muted" />}
              </div>
              <span className="shrink-0 text-[10px] text-ink-muted">
                {formatCardTimestamp(conv.lastMessageAt)}
              </span>
            </div>

            <div className="mt-0.5 flex items-center justify-between gap-2">
              <p
                className={cn(
                  'flex min-w-0 items-center gap-1 truncate text-xs',
                  typingNames.length > 0 ? 'font-medium text-accent-secondary' : 'text-ink-muted'
                )}
              >
                {MediaIcon && <MediaIcon className="h-3 w-3 shrink-0 text-accent-secondary" />}
                <span className="truncate">{previewText}</span>
              </p>

              <div className="flex shrink-0 items-center gap-1">
                {conv.unreadCount > 0 ? (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-status-ok px-1.5 text-[10px] font-bold text-white shadow-2xs">
                    {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                  </span>
                ) : lastSentByMe ? (
                  isLastRead ? (
                    <CheckCheck className="h-3.5 w-3.5 text-accent-primary" />
                  ) : (
                    <Check className="h-3.5 w-3.5 text-ink-muted" />
                  )
                ) : null}

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="opacity-0 transition-opacity group-hover:opacity-100"
                >
                  <DropdownMenu
                    trigger={
                      <button
                        type="button"
                        aria-label="Conversation menu"
                        className="rounded-md p-0.5 text-ink-muted hover:bg-surface-2 hover:text-ink-primary cursor-pointer"
                      >
                        <MoreVertical className="h-3.5 w-3.5" />
                      </button>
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
    <div className="flex h-full w-full shrink-0 flex-col gap-3 md:w-[320px] lg:w-[348px]">
      {/* Mobile Top Profile Bar */}
      <div className="flex items-center justify-between rounded-2xl border border-border-subtle bg-surface-1 px-3 py-2 shadow-xs md:hidden">
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <Avatar src={user?.avatar} name={user?.name} online showStatus size="sm" />
          <div>
            <p className="text-xs font-bold text-ink-primary">{user?.name}</p>
            <p className="text-[10px] text-ink-muted">@{user?.username}</p>
          </div>
        </button>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={toggleTheme} title="Toggle Theme">
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={logout} title="Sign Out">
            <LogOut className="h-4 w-4 text-status-err" />
          </Button>
        </div>
      </div>

      {/* Floating Search Card */}
      <div className="flex items-center gap-2 rounded-2xl border border-border-subtle bg-surface-1 px-3 py-2 shadow-xs">
        <Search className="h-4 w-4 shrink-0 text-ink-muted" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search"
          className="h-8 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0"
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
          className="h-8 shrink-0 rounded-xl px-2.5"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          <span>New</span>
        </Button>
      </div>

      {/* Archived View OR Split Groups + People Cards */}
      {activeView === 'archived' ? (
        <div className="flex flex-1 flex-col overflow-hidden rounded-3xl border border-border-subtle bg-surface-1 p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-ink-primary">Archived Chats</h2>
            <Button variant="ghost" size="sm" onClick={() => onChangeView('chats')}>
              Back
            </Button>
          </div>
          <ScrollArea className="flex-1 space-y-1 pr-1">
            {archived.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Archive className="h-8 w-8 text-ink-muted/40" />
                <p className="mt-2 text-xs text-ink-muted">No archived conversations</p>
              </div>
            ) : (
              archived.map(renderConversationRow)
            )}
          </ScrollArea>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-3 overflow-hidden">
          {/* Groups Card */}
          <section className="flex max-h-[42%] flex-col overflow-hidden rounded-3xl border border-border-subtle bg-surface-1 p-4 shadow-xs">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-base font-bold text-ink-primary">Groups</h2>
              <button
                type="button"
                onClick={onOpenNewChat}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-accent-primary hover:bg-accent-primary/10 cursor-pointer"
              >
                <Users className="h-3 w-3" /> New
              </button>
            </div>
            <ScrollArea className="flex-1 pr-1">
              {loading && (
                <p className="py-4 text-center text-xs text-ink-muted">Loading groups...</p>
              )}
              {!loading && groups.length === 0 && (
                <p className="py-5 text-center text-xs text-ink-muted">
                  No group chats yet. Click New to create one.
                </p>
              )}
              {groups.map(renderConversationRow)}
            </ScrollArea>
          </section>

          {/* People Card */}
          <section className="flex flex-1 flex-col overflow-hidden rounded-3xl border border-border-subtle bg-surface-1 p-4 shadow-xs">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-base font-bold text-ink-primary">People</h2>
              <span className="text-[11px] font-medium text-ink-muted">
                {people.filter((p) => resolveConversationMeta(p, user?._id).online).length} online
              </span>
            </div>
            <ScrollArea className="flex-1 pr-1">
              {loading && (
                <p className="py-6 text-center text-xs text-ink-muted">Loading people...</p>
              )}
              {!loading && people.length === 0 && (
                <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                  <MessageSquare className="h-7 w-7 text-ink-muted/40" />
                  <p className="text-xs text-ink-muted">
                    No direct chats yet. Click New to message someone.
                  </p>
                </div>
              )}
              {people.map(renderConversationRow)}
            </ScrollArea>
          </section>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="grid grid-cols-5 rounded-2xl border border-border-subtle bg-surface-1 px-1 py-1.5 shadow-xs md:hidden">
        <button
          type="button"
          onClick={() => onChangeView('chats')}
          className={cn(
            'flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium cursor-pointer',
            activeView === 'chats' ? 'text-accent-primary' : 'text-ink-muted'
          )}
        >
          <MessageSquare className="h-4 w-4" />
          Chats
        </button>
        <Link
          href="/calls"
          className="flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium text-ink-muted"
        >
          <PhoneCall className="h-4 w-4" />
          Calls
        </Link>
        <button
          type="button"
          onClick={() => onChangeView(activeView === 'archived' ? 'chats' : 'archived')}
          className={cn(
            'flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium cursor-pointer',
            activeView === 'archived' ? 'text-accent-primary' : 'text-ink-muted'
          )}
        >
          <Archive className="h-4 w-4" />
          Archived
        </button>
        <Link
          href="/dashboard"
          className="flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium text-ink-muted"
        >
          <Home className="h-4 w-4" />
          Stats
        </Link>
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium text-ink-muted cursor-pointer"
        >
          <Settings className="h-4 w-4" />
          Settings
        </button>
      </nav>
    </div>
  );
}
