import { connectDB } from '../db.js';
import TurnConfig from '../../models/TurnConfig.js';

export function cleanEnv(val) {
  return typeof val === 'string' ? val.trim().replace(/^["']|["']$/g, '') : '';
}

function normalizeMeteredDomain(raw) {
  const cleaned = cleanEnv(raw).replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (!cleaned) return '';
  return cleaned.includes('.') ? cleaned : `${cleaned}.metered.live`;
}

export async function fetchDynamicTurnFromProvider({
  meteredDomain,
  meteredApiKey,
  cloudflareTokenId,
  cloudflareApiToken,
  twilioSid,
  twilioAuthToken,
}) {
  const domain = normalizeMeteredDomain(meteredDomain);
  const mKey = cleanEnv(meteredApiKey);
  if (domain && mKey) {
    try {
      const res = await fetch(
        `https://${domain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(mKey)}`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list) && list.length > 0) return list;
      }
    } catch {
      // Try next configured provider
    }
  }

  const cfId = cleanEnv(cloudflareTokenId);
  const cfToken = cleanEnv(cloudflareApiToken);
  if (cfId && cfToken) {
    try {
      const res = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${cfId}/credentials/generate-ice-servers`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ttl: 3600 }),
          signal: AbortSignal.timeout(3500),
        }
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
          return data.iceServers;
        }
      }
    } catch {
      // Try next configured provider
    }
  }

  const tSid = cleanEnv(twilioSid);
  const tAuth = cleanEnv(twilioAuthToken);
  if (tSid && tAuth) {
    try {
      const authHeader = Buffer.from(`${tSid}:${tAuth}`).toString('base64');
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${tSid}/Tokens.json`, {
        method: 'POST',
        headers: { Authorization: `Basic ${authHeader}` },
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.ice_servers) && data.ice_servers.length > 0) {
          return data.ice_servers;
        }
      }
    } catch {
      // Ignore transient Twilio NTS errors
    }
  }

  return [];
}

function appendStaticTurn(iceServers, turnUrlRaw, turnUsername, turnCredential) {
  const cleanedUrl = cleanEnv(turnUrlRaw);
  if (!cleanedUrl) return false;
  const urls = cleanedUrl
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (urls.length === 0) return false;

  const entry = { urls: urls.length === 1 ? urls[0] : urls };
  const user = cleanEnv(turnUsername);
  const cred = cleanEnv(turnCredential);
  if (user) entry.username = user;
  if (cred) entry.credential = cred;
  iceServers.push(entry);
  return true;
}

/**
 * Resolve STUN/TURN ICE servers from Vercel environment variables first,
 * falling back to admin-configured MongoDB TurnConfig when env vars are unset.
 */
export async function resolveIceServersConfig() {
  const stunUrls = [
    cleanEnv(process.env.STUN_URL) || 'stun:stun.l.google.com:19302',
    cleanEnv(process.env.STUN_URL_FALLBACK) || 'stun:stun1.l.google.com:19302',
    'stun:stun2.l.google.com:19302',
    'stun:stun.cloudflare.com:3478',
    'stun:global.stun.twilio.com:3478',
  ];

  const iceServers = Array.from(new Set(stunUrls)).map((urls) => ({ urls }));
  let hasTurn = false;
  let source = 'none';

  // 1. Static Env TURN_URL
  if (
    appendStaticTurn(
      iceServers,
      process.env.TURN_URL,
      process.env.TURN_USERNAME,
      process.env.TURN_CREDENTIAL
    )
  ) {
    hasTurn = true;
    source = 'env';
  }

  // 2. Dynamic Env TURN providers
  const envDynamic = await fetchDynamicTurnFromProvider({
    meteredDomain: process.env.METERED_DOMAIN || process.env.METERED_APP_NAME,
    meteredApiKey: process.env.METERED_API_KEY,
    cloudflareTokenId: process.env.CLOUDFLARE_TURN_TOKEN_ID,
    cloudflareApiToken: process.env.CLOUDFLARE_TURN_API_TOKEN,
    twilioSid: process.env.TWILIO_ACCOUNT_SID,
    twilioAuthToken: process.env.TWILIO_AUTH_TOKEN,
  });

  if (envDynamic.length > 0) {
    for (const entry of envDynamic) {
      iceServers.push(entry);
      const u = Array.isArray(entry.urls) ? entry.urls.join(',') : String(entry.urls || '');
      if (/^turns?:/i.test(u)) hasTurn = true;
    }
    if (hasTurn) source = 'env';
  }

  // 3. MongoDB TurnConfig fallback (configurable in-app without Vercel redeploy)
  if (!hasTurn) {
    try {
      await connectDB();
      const dbCfg = await TurnConfig.findOne({ key: 'global' }).lean();
      if (dbCfg) {
        if (appendStaticTurn(iceServers, dbCfg.turnUrl, dbCfg.turnUsername, dbCfg.turnCredential)) {
          hasTurn = true;
          source = 'database';
        }
        const dbDynamic = await fetchDynamicTurnFromProvider(dbCfg);
        if (dbDynamic.length > 0) {
          for (const entry of dbDynamic) {
            iceServers.push(entry);
            const u = Array.isArray(entry.urls) ? entry.urls.join(',') : String(entry.urls || '');
            if (/^turns?:/i.test(u)) hasTurn = true;
          }
          if (hasTurn) source = 'database';
        }
      }
    } catch {
      // Ignore DB lookup fallback errors
    }
  }

  return { iceServers, hasTurn, source };
}
