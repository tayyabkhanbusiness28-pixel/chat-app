import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import Notification from '@/models/Notification';

export async function GET(request) {
  await connection();
  try {
    const user = await getAuthUser(request);
    if (!user) {
      return NextResponse.json({ authenticated: false, user: null }, { status: 401 });
    }

    const unreadNotifications = await Notification.countDocuments({
      recipient: user._id,
      isRead: false,
    });

    return NextResponse.json({
      authenticated: true,
      user,
      unreadNotifications,
    });
  } catch (err) {
    console.error('[GET /api/auth/me]', err);
    return NextResponse.json({ authenticated: false, user: null }, { status: 500 });
  }
}
