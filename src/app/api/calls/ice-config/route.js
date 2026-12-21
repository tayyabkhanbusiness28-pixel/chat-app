import { NextResponse, connection } from 'next/server';
import { getAuthUser } from '@/lib/auth';

function cleanEnv(val) {
  return typeof val === 'string' ? val.trim().replace(/^["']|["']$/g, '') : '';
}

async function fetchDynamicTurnServers() {
  const meteredDomain = cleanEnv(process.env.METERED_DOMAIN);
  const meteredApiKey = cleanEnv(process.env.METERED_API_KEY);
  if (meteredDomain && meteredApiKey) {
    try {
      const res = await fetch(
        `https://${meteredDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredApiKey)}`,
        { signal: AbortSignal.timeout(3000) }
      );
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list) && list.length > 0) return list;
      }
    } catch {
      // Fallback to static env vars
    }
  }

  const cfKeyId = cleanEnv(process.env.CLOUDFLARE_TURN_TOKEN_ID);
  const cfApiToken = cleanEnv(process.env.CLOUDFLARE_TURN_API_TOKEN);
  if (cfKeyId && cfApiToken) {
    try {
      const res = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${cfKeyId}/credentials/generate-ice-servers`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfApiToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ttl: 3600 }),
          signal: AbortSignal.timeout(3000),
        }
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
          return data.iceServers;
        }
      }
    } catch {
      // Fallback to static env vars
    }
  }

  return [];
}

export async function GET(request) {
  await connection();
  const me = await getAuthUser(request);
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const stunUrls = [
    cleanEnv(process.env.STUN_URL) || 'stun:stun.l.google.com:19302',
    cleanEnv(process.env.STUN_URL_FALLBACK) || 'stun:stun1.l.google.com:19302',
    'stun:stun2.l.google.com:19302',
    'stun:stun.cloudflare.com:3478',
  ];

  const iceServers = Array.from(new Set(stunUrls)).map((urls) => ({ urls }));
  let hasTurn = false;

  const turnUrlRaw = cleanEnv(process.env.TURN_URL);
  if (turnUrlRaw) {
    const urls = turnUrlRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      const turnEntry = { urls: urls.length === 1 ? urls[0] : urls };
      const turnUser = cleanEnv(process.env.TURN_USERNAME);
      const turnCred = cleanEnv(process.env.TURN_CREDENTIAL);
      if (turnUser) turnEntry.username = turnUser;
      if (turnCred) turnEntry.credential = turnCred;
      iceServers.push(turnEntry);
      hasTurn = true;
    }
  }

  const dynamicTurn = await fetchDynamicTurnServers();
  if (dynamicTurn.length > 0) {
    for (const entry of dynamicTurn) {
      iceServers.push(entry);
      const u = Array.isArray(entry.urls) ? entry.urls.join(',') : String(entry.urls || '');
      if (/^turns?:/i.test(u)) hasTurn = true;
    }
  }

  return NextResponse.json({
    ok: true,
    iceServers,
    hasTurn,
    sfu: {
      provider: cleanEnv(process.env.SFU_PROVIDER) || 'webrtc-sfu-adapter',
      configured: Boolean(cleanEnv(process.env.SFU_URL)),
    },
  });
}
