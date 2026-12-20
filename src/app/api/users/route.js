import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import User from '@/models/User';
import { escapeRegex, sanitizeText } from '@/lib/sanitize';

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const q = sanitizeText(searchParams.get('q') || '', 60);

  await connectDB();
  const filter = { _id: { $ne: me._id } };

  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { username: rx }, { email: rx }];
  }

  const users = await User.find(filter)
    .sort({ isOnline: -1, lastSeen: -1 })
    .limit(40)
    .select('name username email avatar bio isOnline lastSeen')
    .lean();

  return NextResponse.json({ ok: true, users });
}
