import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const iceServers = [
    { urls: process.env.STUN_URL || 'stun:stun.l.google.com:19302' },
    { urls: process.env.STUN_URL_FALLBACK || 'stun:stun1.l.google.com:19302' },
  ];

  if (process.env.TURN_URL) {
    const turnEntry = { urls: process.env.TURN_URL };
    if (process.env.TURN_USERNAME) turnEntry.username = process.env.TURN_USERNAME;
    if (process.env.TURN_CREDENTIAL) turnEntry.credential = process.env.TURN_CREDENTIAL;
    iceServers.push(turnEntry);
  }

  return NextResponse.json({
    ok: true,
    iceServers,
    sfu: {
      provider: process.env.SFU_PROVIDER || 'webrtc-sfu-adapter',
      configured: Boolean(process.env.SFU_URL),
    },
  });
}
