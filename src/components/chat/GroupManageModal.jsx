'use client';

import { useEffect, useState } from 'react';
import { Camera, Loader2, Shield, Trash2, UserPlus, UserMinus } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';

export default function GroupManageModal({
  open,
  onOpenChange,
  conversation,
  currentUserId,
  onUpdated,
}) {
  const group = conversation?.group;
  const isAdmin = (group?.admins || []).some(
    (a) => String(a._id || a) === String(currentUserId)
  );

  const [name, setName] = useState(group?.name || '');
  const [description, setDescription] = useState(group?.description || '');
  const [avatar, setAvatar] = useState(group?.avatar || '');
  const [allUsers, setAllUsers] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !group) return;
    setName(group.name || '');
    setDescription(group.description || '');
    setAvatar(group.avatar || '');
    fetch('/api/users', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setAllUsers(d.users || []))
      .catch(() => {});
  }, [open, group]);

  if (!group) return null;

  const memberIds = new Set((group.members || []).map((m) => String(m._id || m)));
  const adminIds = new Set((group.admins || []).map((a) => String(a._id || a)));
  const nonMembers = allUsers.filter((u) => !memberIds.has(String(u._id)));

  async function patchGroup(payload, successMsg) {
    setSaving(true);
    try {
      const res = await fetch(`/api/groups/${group._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Group update failed');
        return;
      }
      toast.success(successMsg);
      onUpdated?.();
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/upload', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || 'Upload failed');
      return;
    }
    setAvatar(data.file.url);
    await patchGroup({ avatar: data.file.url }, 'Group avatar updated');
  }

  async function deleteGroup() {
    setSaving(true);
    try {
      const res = await fetch(`/api/groups/${group._id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not delete group');
        return;
      }
      toast.success('Group deleted');
      onOpenChange(false);
      onUpdated?.();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={isAdmin ? 'Manage Group' : 'Group Info'}
      description={`${group.members?.length || 0} members`}
      className="max-w-lg"
    >
      <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Avatar src={avatar} name={name} size="lg" />
            {isAdmin && (
              <label className="absolute -bottom-1 -right-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-accent-primary text-white">
                <Camera className="h-3 w-3" />
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
              </label>
            )}
          </div>
          <div className="flex-1 space-y-2">
            <Input
              disabled={!isAdmin}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Group Name"
            />
            <Textarea
              disabled={!isAdmin}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Group Description"
              className="min-h-[52px]"
            />
          </div>
        </div>

        {isAdmin && (
          <Button
            size="sm"
            disabled={saving}
            onClick={() => patchGroup({ name, description }, 'Group details updated')}
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save Group Info
          </Button>
        )}

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Members
          </p>
          <div className="space-y-1.5">
            {(group.members || []).map((m) => {
              const mid = String(m._id || m);
              const memberIsAdmin = adminIds.has(mid);
              const isCreator = String(group.creator) === mid;
              return (
                <div
                  key={mid}
                  className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-2 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={m.avatar} name={m.name} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{m.name}</p>
                      <p className="truncate text-[11px] text-ink-muted">@{m.username}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {memberIsAdmin && <Badge>Admin</Badge>}
                    {isAdmin && !isCreator && mid !== currentUserId && (
                      <>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Toggle Admin"
                          onClick={() => patchGroup({ toggleAdminId: mid }, 'Admin role updated')}
                        >
                          <Shield className="h-3.5 w-3.5 text-accent-secondary" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Remove Member"
                          onClick={() => patchGroup({ removeMemberId: mid }, 'Member removed')}
                        >
                          <UserMinus className="h-3.5 w-3.5 text-status-err" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {isAdmin && nonMembers.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Add Members
            </p>
            <div className="max-h-36 space-y-1.5 overflow-y-auto">
              {nonMembers.map((u) => (
                <div
                  key={u._id}
                  className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-1.5"
                >
                  <div className="flex items-center gap-2">
                    <Avatar src={u.avatar} name={u.name} size="sm" />
                    <span className="text-xs font-medium">{u.name}</span>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => patchGroup({ addMemberIds: [u._id] }, `Added ${u.name}`)}
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Add
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {isAdmin && (
          <div className="border-t border-border-subtle pt-3">
            <Button variant="destructive" size="sm" disabled={saving} onClick={deleteGroup}>
              <Trash2 className="h-3.5 w-3.5" /> Delete Group Permanently
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
