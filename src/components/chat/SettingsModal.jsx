'use client';

import { useEffect, useState } from 'react';
import { Camera, CheckCircle2, Loader2, Moon, Radio, Sun, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useCall } from '@/components/calls/CallProvider';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';

export default function SettingsModal({ open, onOpenChange }) {
  const { user, setUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { refreshIceConfig } = useCall();

  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  // TURN Relay State (Vercel cross-network audio/video calling)
  const [showTurnPanel, setShowTurnPanel] = useState(false);
  const [turnMeta, setTurnMeta] = useState({ hasTurn: false, source: 'none', canEdit: false });
  const [provider, setProvider] = useState('metered');
  const [meteredDomain, setMeteredDomain] = useState('');
  const [meteredApiKey, setMeteredApiKey] = useState('');
  const [turnUrl, setTurnUrl] = useState('');
  const [turnUsername, setTurnUsername] = useState('');
  const [turnCredential, setTurnCredential] = useState('');
  const [cloudflareTokenId, setCloudflareTokenId] = useState('');
  const [cloudflareApiToken, setCloudflareApiToken] = useState('');
  const [twilioSid, setTwilioSid] = useState('');
  const [twilioAuthToken, setTwilioAuthToken] = useState('');
  const [savingTurn, setSavingTurn] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetch('/api/calls/turn-config', { cache: 'no-store', credentials: 'same-origin' })
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) {
          setTurnMeta({ hasTurn: d.hasTurn, source: d.source, canEdit: d.canEdit });
          if (d.config) {
            setProvider(d.config.provider || 'metered');
            setMeteredDomain(d.config.meteredDomain || '');
            setTurnUrl(d.config.turnUrl || '');
            setTurnUsername(d.config.turnUsername || '');
            setCloudflareTokenId(d.config.cloudflareTokenId || '');
            setTwilioSid(d.config.twilioSid || '');
          }
        }
      })
      .catch(() => {});
  }, [open]);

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

  async function handleSaveTurn() {
    setSavingTurn(true);
    try {
      const res = await fetch('/api/calls/turn-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          provider,
          meteredDomain,
          meteredApiKey,
          turnUrl,
          turnUsername,
          turnCredential,
          cloudflareTokenId,
          cloudflareApiToken,
          twilioSid,
          twilioAuthToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not verify TURN config');
        return;
      }
      setTurnMeta((m) => ({ ...m, hasTurn: data.hasTurn, source: data.source }));
      await refreshIceConfig?.();
      toast.success('TURN relay verified & activated for all live calls!');
    } catch {
      toast.error('Network error while saving TURN relay');
    } finally {
      setSavingTurn(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Profile & Settings"
      description="Manage your ChatWave identity, avatar, appearance, and call relay."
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
          <Button type="button" variant="outline" size="sm" onClick={toggleTheme}>
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            Switch to {theme === 'dark' ? 'Light' : 'Dark'}
          </Button>
        </div>

        {/* WebRTC Call Relay (TURN) Section */}
        <div className="rounded-xl border border-border-subtle bg-surface-2/70 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-accent-primary" />
              <div>
                <p className="text-xs font-semibold">Call Relay (TURN) Status</p>
                <p className="text-[11px] text-ink-muted">
                  Required on Vercel when calling across different Wi-Fi / 4G networks
                </p>
              </div>
            </div>
            <Badge variant={turnMeta.hasTurn ? 'ok' : 'warn'} className="gap-1 shrink-0">
              {turnMeta.hasTurn ? (
                <>
                  <CheckCircle2 className="h-3 w-3" /> Active ({turnMeta.source})
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3 w-3" /> Not Set
                </>
              )}
            </Badge>
          </div>

          {turnMeta.canEdit && (
            <button
              type="button"
              onClick={() => setShowTurnPanel((v) => !v)}
              className="text-[11px] font-semibold text-accent-primary hover:underline cursor-pointer"
            >
              {showTurnPanel ? 'Hide TURN Relay Settings' : 'Configure Free TURN Relay (No Redeploy Needed)'}
            </button>
          )}

          {showTurnPanel && turnMeta.canEdit && (
            <div className="space-y-2.5 border-t border-border-subtle pt-2.5">
              <div className="grid grid-cols-4 gap-1 rounded-lg border border-border-subtle bg-surface-1 p-1">
                {['metered', 'cloudflare', 'twilio', 'custom'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setProvider(p)}
                    className={`rounded-md py-1 text-[11px] font-medium capitalize cursor-pointer ${
                      provider === p ? 'bg-accent-primary text-white' : 'text-ink-muted hover:text-ink-primary'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              {provider === 'metered' && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    value={meteredDomain}
                    onChange={(e) => setMeteredDomain(e.target.value)}
                    placeholder="myapp.metered.live"
                  />
                  <Input
                    type="password"
                    value={meteredApiKey}
                    onChange={(e) => setMeteredApiKey(e.target.value)}
                    placeholder="Metered API Key"
                  />
                </div>
              )}

              {provider === 'cloudflare' && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    value={cloudflareTokenId}
                    onChange={(e) => setCloudflareTokenId(e.target.value)}
                    placeholder="Cloudflare TURN Token ID"
                  />
                  <Input
                    type="password"
                    value={cloudflareApiToken}
                    onChange={(e) => setCloudflareApiToken(e.target.value)}
                    placeholder="Cloudflare API Token"
                  />
                </div>
              )}

              {provider === 'twilio' && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    value={twilioSid}
                    onChange={(e) => setTwilioSid(e.target.value)}
                    placeholder="Twilio Account SID"
                  />
                  <Input
                    type="password"
                    value={twilioAuthToken}
                    onChange={(e) => setTwilioAuthToken(e.target.value)}
                    placeholder="Twilio Auth Token"
                  />
                </div>
              )}

              {provider === 'custom' && (
                <div className="space-y-2">
                  <Input
                    value={turnUrl}
                    onChange={(e) => setTurnUrl(e.target.value)}
                    placeholder="turn:relay.example.com:3478,turns:relay.example.com:443"
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      value={turnUsername}
                      onChange={(e) => setTurnUsername(e.target.value)}
                      placeholder="TURN Username"
                    />
                    <Input
                      type="password"
                      value={turnCredential}
                      onChange={(e) => setTurnCredential(e.target.value)}
                      placeholder="TURN Credential / Password"
                    />
                  </div>
                </div>
              )}

              <Button
                type="button"
                size="sm"
                onClick={handleSaveTurn}
                disabled={savingTurn}
              >
                {savingTurn && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Verify &amp; Save TURN Relay
              </Button>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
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
