import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import User from '@/models/User';
import { isValidObjectId } from '@/lib/utils';

export async function PATCH(request) {
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (me.role !== 'admin') {
    return NextResponse.json({ error: 'Admin privileges required.' }, { status: 403 });
  }

  const body = await request.json();
  const targetUserId = String(body.userId || '');
  const nextRole = body.role === 'admin' ? 'admin' : 'user';

  if (!isValidObjectId(targetUserId)) {
    return NextResponse.json({ error: 'Valid userId required.' }, { status: 400 });
  }
  if (targetUserId === me._id && nextRole !== 'admin') {
    return NextResponse.json({ error: 'You cannot demote yourself.' }, { status: 400 });
  }

  await connectDB();
  const updated = await User.findByIdAndUpdate(
    targetUserId,
    { $set: { role: nextRole } },
    { new: true }
  )
    .select('name username email role isOnline lastSeen')
    .lean();

  if (!updated) return NextResponse.json({ error: 'User not found.' }, { status: 404 });
  return NextResponse.json({ ok: true, user: updated });
}
