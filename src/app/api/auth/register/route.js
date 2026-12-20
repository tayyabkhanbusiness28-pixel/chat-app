import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { connectDB, describeDatabaseError, isDatabaseError } from '@/lib/db';
import User from '@/models/User';
import Notification from '@/models/Notification';
import { setAuthCookie, signAuthToken } from '@/lib/auth';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { isValidEmail, sanitizeEmail, sanitizeText } from '@/lib/sanitize';

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`register:${ip}`, 10, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many requests. Retry in ${limit.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await request.json();
    const name = sanitizeText(body.name, 80);
    const email = sanitizeEmail(body.email);
    const rawUsername = sanitizeText(body.username || email.split('@')[0], 32)
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '');
    const password = String(body.password || '');

    if (name.length < 2) {
      return NextResponse.json({ error: 'Name must be at least 2 characters.' }, { status: 400 });
    }
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: 'Please provide a valid email address.' }, { status: 400 });
    }
    if (rawUsername.length < 3) {
      return NextResponse.json(
        { error: 'Username must be at least 3 alphanumeric characters.' },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters.' },
        { status: 400 }
      );
    }

    await connectDB();

    const existing = await User.findOne({
      $or: [{ email }, { username: rawUsername }],
    }).lean();

    if (existing) {
      return NextResponse.json(
        { error: 'An account with that email or username already exists.' },
        { status: 409 }
      );
    }

    const userCount = await User.countDocuments({});
    const adminEmails = String(process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const assignedRole =
      userCount === 0 || adminEmails.includes(email) ? 'admin' : 'user';

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      email,
      username: rawUsername,
      password: passwordHash,
      role: assignedRole,
      isOnline: true,
      lastSeen: new Date(),
    });

    try {
      await Notification.create({
        recipient: user._id,
        type: 'system',
        title: 'Welcome to ChatWave',
        body: 'Your account is secured with HTTP-only JWT authentication.',
      });
    } catch (notifErr) {
      console.warn('[POST /api/auth/register] Welcome notification skipped:', notifErr?.message);
    }

    const token = signAuthToken(user._id);
    const safeUser = {
      _id: String(user._id),
      name: user.name,
      username: user.username,
      email: user.email,
      avatar: user.avatar,
      bio: user.bio,
      role: user.role,
      isOnline: user.isOnline,
      lastSeen: user.lastSeen,
      themePreference: user.themePreference,
    };

    const res = NextResponse.json({ ok: true, user: safeUser }, { status: 201 });
    return setAuthCookie(res, token, request);
  } catch (err) {
    console.error('[POST /api/auth/register]', err);

    if (err?.code === 11000) {
      return NextResponse.json(
        { error: 'An account with that email or username already exists.' },
        { status: 409 }
      );
    }
    if (err?.name === 'ValidationError') {
      const firstMsg = Object.values(err.errors || {})[0]?.message || 'Invalid registration details.';
      return NextResponse.json({ error: firstMsg }, { status: 400 });
    }
    if (isDatabaseError(err)) {
      return NextResponse.json(
        { error: describeDatabaseError(err) },
        { status: 503 }
      );
    }

    return NextResponse.json({ error: 'Registration failed.' }, { status: 500 });
  }
}
