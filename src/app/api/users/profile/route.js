import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import User from '@/models/User';
import { sanitizeText, sanitizeUrl } from '@/lib/sanitize';
import { emitSocketEvent } from '@/services/chatService';

export async function PATCH(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json();
    const updates = {};

    if (typeof body.name === 'string') {
      const name = sanitizeText(body.name, 80);
      if (name.length < 2) {
        return NextResponse.json({ error: 'Name must be at least 2 characters.' }, { status: 400 });
      }
      updates.name = name;
    }

    if (typeof body.username === 'string') {
      const username = sanitizeText(body.username, 32)
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '');
      if (username.length < 3) {
        return NextResponse.json({ error: 'Username must be at least 3 chars.' }, { status: 400 });
      }
      updates.username = username;
    }

    if (typeof body.bio === 'string') {
      updates.bio = sanitizeText(body.bio, 200);
    }

    if (typeof body.avatar === 'string') {
      updates.avatar = sanitizeUrl(body.avatar);
    }

    if (['system', 'dark', 'light'].includes(body.themePreference)) {
      updates.themePreference = body.themePreference;
    }

    await connectDB();

    if (updates.username && updates.username !== me.username) {
      const taken = await User.findOne({ username: updates.username, _id: { $ne: me._id } }).lean();
      if (taken) {
        return NextResponse.json({ error: 'Username is already taken.' }, { status: 409 });
      }
    }

    const updated = await User.findByIdAndUpdate(me._id, { $set: updates }, { new: true }).lean();
    emitSocketEvent('global:presence', 'user:updated', {
      userId: String(updated._id),
      name: updated.name,
      username: updated.username,
      avatar: updated.avatar,
      bio: updated.bio,
    });

    return NextResponse.json({ ok: true, user: { ...updated, _id: String(updated._id) } });
  } catch (err) {
    console.error('[PATCH /api/users/profile]', err);
    return NextResponse.json({ error: 'Failed to update profile.' }, { status: 500 });
  }
}
