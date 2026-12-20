import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { connectDB, isDatabaseError } from '@/lib/db';
import User from '@/models/User';
import { setAuthCookie, signAuthToken } from '@/lib/auth';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { sanitizeEmail } from '@/lib/sanitize';

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`login:${ip}`, 15, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Retry in ${limit.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await request.json();
    const email = sanitizeEmail(body.email);
    const password = String(body.password || '');

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    await connectDB();
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    user.isOnline = true;
    user.lastSeen = new Date();
    await user.save();

    const token = signAuthToken(user._id);
    const safeUser = {
      _id: String(user._id),
      name: user.name,
      username: user.username,
      email: user.email,
      avatar: user.avatar,
      bio: user.bio,
      isOnline: true,
      lastSeen: user.lastSeen,
      themePreference: user.themePreference,
    };

    const res = NextResponse.json({ ok: true, user: safeUser });
    return setAuthCookie(res, token, request);
  } catch (err) {
    console.error('[POST /api/auth/login]', err);
    if (isDatabaseError(err)) {
      return NextResponse.json(
        {
          error:
            'Database connection failed. Ensure MONGODB_URI is set and MongoDB is reachable.',
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Login failed.' }, { status: 500 });
  }
}
