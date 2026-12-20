import { cookies } from 'next/headers';
import { connectDB } from './db.js';
import User from '../models/User.js';
import {
  COOKIE_NAME,
  TOKEN_TTL_SECONDS,
  parseCookieHeader,
  signAuthToken,
  verifyAuthToken,
} from './jwt.js';

export { COOKIE_NAME, parseCookieHeader, signAuthToken, verifyAuthToken };

function isHttpsRequest(request) {
  if (!request) return process.env.NODE_ENV === 'production';
  const proto = request.headers?.get?.('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim() === 'https';
  return request.nextUrl?.protocol === 'https:';
}

export function setAuthCookie(response, token, request = null) {
  response.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(request),
    path: '/',
    maxAge: TOKEN_TTL_SECONDS,
  });
  return response;
}

export function clearAuthCookie(response, request = null) {
  response.cookies.set(COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(request),
    path: '/',
    maxAge: 0,
  });
  return response;
}

export async function getAuthUser(request) {
  let token = null;

  if (request?.cookies?.get) {
    token = request.cookies.get(COOKIE_NAME)?.value || null;
  }

  if (!token && request?.headers?.get) {
    const cookieHeader = request.headers.get('cookie') || '';
    if (cookieHeader) {
      token = parseCookieHeader(cookieHeader)[COOKIE_NAME] || null;
    }
    if (!token) {
      const authHeader = request.headers.get('authorization') || '';
      if (authHeader.startsWith('Bearer ')) {
        token = authHeader.slice(7).trim() || null;
      }
    }
  }

  if (!token) {
    try {
      const store = await cookies();
      token = store.get(COOKIE_NAME)?.value || null;
    } catch {
      token = null;
    }
  }

  const userId = verifyAuthToken(token);
  if (!userId) return null;

  await connectDB();
  const user = await User.findById(userId).lean();
  if (!user) return null;

  let role = user.role || 'user';
  if (role !== 'admin') {
    const adminCount = await User.countDocuments({ role: 'admin' });
    if (adminCount === 0) {
      const firstUser = await User.findOne({}).sort({ createdAt: 1 }).select('_id').lean();
      if (firstUser && String(firstUser._id) === String(user._id)) {
        await User.findByIdAndUpdate(user._id, { $set: { role: 'admin' } });
        role = 'admin';
      }
    }
  }

  return {
    ...user,
    role,
    _id: String(user._id),
  };
}
