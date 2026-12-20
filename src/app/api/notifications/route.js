import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import Notification from '@/models/Notification';

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await connectDB();
  const notifications = await Notification.find({ recipient: me._id })
    .sort({ createdAt: -1 })
    .limit(30)
    .populate('sender', 'name username avatar')
    .lean();

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  return NextResponse.json({ ok: true, notifications, unreadCount });
}

export async function PATCH(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await connectDB();
  await Notification.updateMany({ recipient: me._id, isRead: false }, { $set: { isRead: true } });
  return NextResponse.json({ ok: true });
}
