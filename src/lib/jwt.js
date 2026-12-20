import jwt from 'jsonwebtoken';

export const COOKIE_NAME = 'chatwave_token';
export const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

function getJwtSecret() {
  const raw = process.env.JWT_SECRET;
  const cleaned = typeof raw === 'string' ? raw.trim().replace(/^["']|["']$/g, '') : '';
  return cleaned || 'chatwave-dev-fallback-secret-change-in-prod';
}

export function signAuthToken(userId) {
  return jwt.sign({ sub: String(userId) }, getJwtSecret(), {
    expiresIn: TOKEN_TTL_SECONDS,
  });
}

export function verifyAuthToken(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    return decoded?.sub ? String(decoded.sub) : null;
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader = '') {
  const out = {};
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}
