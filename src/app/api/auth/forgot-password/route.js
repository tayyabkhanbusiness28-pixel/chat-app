import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import User from '@/models/User';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { isValidEmail, sanitizeEmail } from '@/lib/sanitize';

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`forgot:${ip}`, 5, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many reset requests. Retry in ${limit.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await request.json();
    const email = sanitizeEmail(body.email);
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: 'Valid email is required.' }, { status: 400 });
    }

    await connectDB();
    const user = await User.findOne({ email });
    let devResetToken = null;

    if (user) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const hashed = crypto.createHash('sha256').update(rawToken).digest('hex');
      user.resetPasswordToken = hashed;
      user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
      await user.save();

      if (process.env.NODE_ENV !== 'production') {
        devResetToken = rawToken;
      }
    }

    return NextResponse.json({
      ok: true,
      message: 'If an account matches that email, a password reset token has been generated.',
      ...(devResetToken ? { devResetToken } : {}),
    });
  } catch (err) {
    console.error('[POST /api/auth/forgot-password]', err);
    return NextResponse.json({ error: 'Failed to process request.' }, { status: 500 });
  }
}
