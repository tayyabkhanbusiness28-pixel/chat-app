'use client';

import { useState } from 'react';
import { Camera, Loader2, Moon, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';

export default function SettingsModal({ open, onOpenChange }) {
  const { user, setUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleAvatarUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/upload', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Avatar upload failed');
        return;
      }
      setAvatar(data.file.url);
      toast.success(`Avatar uploaded (${data.file.provider})`);
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/users/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, username, bio, avatar, themePreference: theme }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not save profile');
        return;
      }
      setUser(data.user);
      toast.success('Profile updated');
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Profile & Settings"
      description="Manage your ChatWave identity, avatar, and appearance."
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar src={avatar} name={name || user?.name} size="xl" />
            <label className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-border-subtle bg-accent-primary text-white shadow">
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarUpload}
              />
            </label>
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold">{user?.email}</p>
            <p className="text-xs text-ink-muted">Click camera icon to upload profile picture</p>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-ink-muted">Display Name</label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-ink-muted">Username</label>
          <Input required value={username} onChange={(e) => setUsername(e.target.value)} />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-ink-muted">Bio / Status</label>
          <Textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={200}
            className="min-h-[60px]"
          />
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-2 px-3 py-2.5">
          <div>
            <p className="text-xs font-semibold">Theme Appearance</p>
            <p className="text-[11px] text-ink-muted">Current: {theme === 'dark' ? 'Dark' : 'Light'}</p>
          </div>
          <Button variant="outline" size="sm" onClick={toggleTheme}>
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            Switch to {theme === 'dark' ? 'Light' : 'Dark'}
          </Button>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || uploading}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Changes
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
