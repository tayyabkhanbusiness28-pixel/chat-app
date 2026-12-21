import { NextResponse, connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { cleanEnv, resolveIceServersConfig } from '@/lib/connectors/turnServers';

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { iceServers, hasTurn, source } = await resolveIceServersConfig();

  return NextResponse.json({
    ok: true,
    iceServers,
    hasTurn,
    source,
    sfu: {
      provider: cleanEnv(process.env.SFU_PROVIDER) || 'webrtc-sfu-adapter',
      configured: Boolean(cleanEnv(process.env.SFU_URL)),
    },
  });
}
