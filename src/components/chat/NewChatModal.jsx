'use client';

import { useEffect, useState } from 'react';
import { Loader2, Search, Users, MessageSquarePlus, Check } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { Tabs } from '@/components/ui/tabs';

export default function NewChatModal({ open, onOpenChange, onConversationReady }) {
  const [mode, setMode] = useState('direct');
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);

  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    fetch(`/api/users?q=${encodeURIComponent(query)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (active) setUsers(data.users || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, query]);

  async function startDirectChat(userId) {
    setCreating(true);
    try {
      const res = await fetch('/api/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId: userId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not start conversation');
        return;
      }
      onConversationReady(data.conversation);
      onOpenChange(false);
    } finally {
      setCreating(false);
    }
  }

  function toggleMember(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function createGroup(e) {
    e.preventDefault();
    if (groupName.trim().length < 2) {
      toast.error('Group name must be at least 2 characters.');
      return;
    }
    setCreating(true);
    try {
      const res = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: groupName,
          description: groupDesc,
          memberIds: selectedIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not create group');
        return;
      }
      toast.success(`Group "${groupName}" created`);
      setGroupName('');
      setGroupDesc('');
      setSelectedIds([]);
      onConversationReady(data.conversation);
      onOpenChange(false);
    } finally {
      setCreating(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Start Conversation"
      description="Message someone directly or launch a new group."
    >
      <Tabs
        value={mode}
        onChange={setMode}
        tabs={[
          { value: 'direct', label: 'Direct Message' },
          { value: 'group', label: 'Create Group' },
        ]}
      />

      {mode === 'group' && (
        <form id="create-group-form" onSubmit={createGroup} className="mt-3 space-y-2.5">
          <Input
            required
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder="Group name (e.g. Engineering)"
          />
          <Textarea
            value={groupDesc}
            onChange={(e) => setGroupDesc(e.target.value)}
            placeholder="Group description (optional)"
            className="min-h-[54px]"
          />
        </form>
      )}

      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search users by name, username, or email..."
          className="pl-9"
        />
      </div>

      <div className="mt-3 max-h-60 space-y-1.5 overflow-y-auto pr-1">
        {loading && (
          <div className="flex items-center justify-center py-6 text-xs text-ink-muted">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Finding users...
          </div>
        )}
        {!loading && users.length === 0 && (
          <p className="py-6 text-center text-xs text-ink-muted">
            No matching users found. Register another account to test multi-user chat.
          </p>
        )}
        {users.map((u) => {
          const isSelected = selectedIds.includes(u._id);
          return (
            <button
              key={u._id}
              type="button"
              disabled={creating}
              onClick={() => (mode === 'direct' ? startDirectChat(u._id) : toggleMember(u._id))}
              className="flex w-full items-center justify-between rounded-xl border border-transparent bg-surface-2 px-3 py-2 text-left transition-colors hover:border-accent-primary/40 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar src={u.avatar} name={u.name} online={u.isOnline} showStatus size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink-primary">{u.name}</p>
                  <p className="truncate text-xs text-ink-muted">@{u.username}</p>
                </div>
              </div>
              {mode === 'direct' ? (
                <MessageSquarePlus className="h-4 w-4 shrink-0 text-accent-primary" />
              ) : (
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                    isSelected
                      ? 'border-accent-primary bg-accent-primary text-white'
                      : 'border-border-subtle'
                  }`}
                >
                  {isSelected && <Check className="h-3.5 w-3.5" />}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {mode === 'group' && (
        <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
          <span className="text-xs text-ink-muted">
            {selectedIds.length} member(s) selected
          </span>
          <Button type="submit" form="create-group-form" disabled={creating}>
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}
            Create Group
          </Button>
        </div>
      )}
    </Dialog>
  );
}
