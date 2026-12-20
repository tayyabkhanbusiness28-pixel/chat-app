'use client';

import { useEffect, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  LogOut,
  Search,
  Settings,
  Users,
  X,
  Download,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatLastSeen } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs } from '@/components/ui/tabs';

export default function RightSidebar({
  conversation,
  currentUserId,
  onClose,
  onOpenGroupManage,
  onRefreshConversations,
  onSearchInChat,
}) {
  const [tab, setTab] = useState('media');
  const [assets, setAssets] = useState({ media: [], documents: [] });
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);

  useEffect(() => {
    if (!conversation?._id) return;
    fetch(`/api/conversations/${conversation._id}?include=assets`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) setAssets({ media: d.media || [], documents: d.documents || [] });
      })
      .catch(() => {});
  }, [conversation?._id, conversation?.lastMessageAt]);

  useEffect(() => {
    if (!conversation?._id || !searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      fetch(
        `/api/messages?conversationId=${conversation._id}&q=${encodeURIComponent(
          searchQuery.trim()
        )}&limit=25`,
        { cache: 'no-store' }
      )
        .then((r) => r.json())
        .then((d) => setSearchResults(d.messages || []))
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [conversation?._id, searchQuery]);

  if (!conversation) return null;

  const isGroup = conversation.isGroup;
  const otherUser = !isGroup
    ? (conversation.participants || []).find((p) => String(p._id) !== String(currentUserId))
    : null;
  const group = conversation.group;
  const title = isGroup ? group?.name : otherUser?.name;
  const subtitle = isGroup
    ? `${group?.members?.length || 0} members`
    : otherUser?.isOnline
    ? 'Online now'
    : formatLastSeen(otherUser?.lastSeen);
  const avatar = isGroup ? group?.avatar : otherUser?.avatar;
  const adminIds = new Set((group?.admins || []).map((a) => String(a._id || a)));

  async function leaveGroup() {
    if (!group?._id) return;
    const res = await fetch(`/api/groups/${group._id}/leave`, { method: 'POST' });
    if (res.ok) {
      toast.success(`Left "${group.name}"`);
      onRefreshConversations?.();
      onClose?.();
    } else {
      toast.error('Failed to leave group');
    }
  }

  return (
    <aside className="flex h-full w-full flex-col overflow-hidden border-l border-border-subtle/60 bg-surface-1 shadow-sm lg:w-80 lg:rounded-3xl lg:border shrink-0">
      <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
        <span className="text-sm font-semibold">
          {isGroup ? 'Group Details' : 'Contact Info'}
        </span>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Profile Header */}
        <div className="flex flex-col items-center text-center">
          <Avatar
            src={avatar}
            name={title}
            online={Boolean(otherUser?.isOnline)}
            showStatus={!isGroup}
            size="xl"
          />
          <h3 className="mt-3 text-base font-bold">{title}</h3>
          <p className="text-xs text-ink-muted">{subtitle}</p>
          {(isGroup ? group?.description : otherUser?.bio) && (
            <p className="mt-2 rounded-xl border border-border-subtle bg-surface-2 px-3 py-2 text-xs text-ink-muted w-full">
              {isGroup ? group.description : otherUser.bio}
            </p>
          )}
          {isGroup && (
            <div className="mt-3 flex gap-2 w-full">
              <Button
                variant="secondary"
                size="sm"
                className="flex-1"
                onClick={onOpenGroupManage}
              >
                <Settings className="h-3.5 w-3.5" /> Manage
              </Button>
              <Button variant="outline" size="sm" onClick={leaveGroup}>
                <LogOut className="h-3.5 w-3.5 text-status-err" /> Leave
              </Button>
            </div>
          )}
        </div>

        {/* Search inside Conversation */}
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Search in Conversation
          </p>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-ink-muted" />
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                onSearchInChat?.(e.target.value);
              }}
              placeholder="Find messages..."
              className="pl-8 text-xs"
            />
          </div>
          {searchQuery.trim() && (
            <div className="max-h-36 space-y-1.5 overflow-y-auto">
              {searchResults.length === 0 && (
                <p className="text-[11px] text-ink-muted">No matching messages.</p>
              )}
              {searchResults.map((m) => (
                <div
                  key={m._id}
                  className="rounded-lg border border-border-subtle bg-surface-2 p-2 text-xs"
                >
                  <span className="font-semibold">{m.sender?.name}: </span>
                  <span className="text-ink-muted">{m.content}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Media / Docs / Members Tabs */}
        <div className="space-y-3">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'media', label: `Media (${assets.media.length})` },
              { value: 'docs', label: `Docs (${assets.documents.length})` },
              ...(isGroup ? [{ value: 'members', label: `Members (${group?.members?.length || 0})` }] : []),
            ]}
          />

          {tab === 'media' && (
            <div>
              {assets.media.length === 0 ? (
                <div className="flex flex-col items-center gap-1 py-6 text-xs text-ink-muted">
                  <ImageIcon className="h-6 w-6 opacity-40" />
                  No shared photos or videos yet
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1.5">
                  {assets.media.map((item, idx) => (
                    <a
                      key={`${item.messageId}-${idx}`}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="aspect-square overflow-hidden rounded-lg border border-border-subtle bg-surface-2"
                    >
                      {item.kind === 'video' ? (
                        <video src={item.url} className="h-full w-full object-cover" />
                      ) : (
                        <img
                          src={item.url}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'docs' && (
            <div className="space-y-2">
              {assets.documents.length === 0 && (
                <div className="flex flex-col items-center gap-1 py-6 text-xs text-ink-muted">
                  <FileText className="h-6 w-6 opacity-40" />
                  No shared documents or voice notes
                </div>
              )}
              {assets.documents.map((doc, idx) => (
                <a
                  key={`${doc.messageId}-${idx}`}
                  href={doc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-2 px-3 py-2 text-xs hover:border-accent-secondary"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-accent-secondary" />
                    <span className="truncate font-medium">{doc.name}</span>
                  </div>
                  <Download className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                </a>
              ))}
            </div>
          )}

          {tab === 'members' && isGroup && (
            <div className="space-y-2">
              {(group?.members || []).map((m) => (
                <div
                  key={m._id}
                  className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-2 px-3 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar src={m.avatar} name={m.name} online={m.isOnline} showStatus size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{m.name}</p>
                      <p className="truncate text-[10px] text-ink-muted">@{m.username}</p>
                    </div>
                  </div>
                  {adminIds.has(String(m._id)) && <Badge>Admin</Badge>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
