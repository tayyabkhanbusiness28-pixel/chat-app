import { NextResponse } from 'next/server';
import { clearAuthCookie, getAuthUser } from '@/lib/auth';
import User from '@/models/User';
import { emitSocketEvent } from '@/services/chatService';

export async function POST(request) {
  try {
    const user = await getAuthUser(request);
    if (user) {
      const now = new Date();
      await User.findByIdAndUpdate(user._id, {
        $set: { isOnline: false, lastSeen: now },
      });
      emitSocketEvent('global:presence', 'user:presence', {
        userId: user._id,
        isOnline: false,
        lastSeen: now.toISOString(),
      });
    }

    const res = NextResponse.json({ ok: true });
    return clearAuthCookie(res, request);
  } catch (err) {
    console.error('[POST /api/auth/logout]', err);
    const res = NextResponse.json({ ok: true });
    return clearAuthCookie(res, request);
  }
}
