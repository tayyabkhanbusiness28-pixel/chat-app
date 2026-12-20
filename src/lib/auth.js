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

export function setAuthCookie(response, token) {
  response.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: TOKEN_TTL_SECONDS,
  });
  return response;
}

export function clearAuthCookie(response) {
  response.cookies.set(COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}

export async function getAuthUser(request) {
  let token = null;
  if (request?.cookies?.get) {
    token = request.cookies.get(COOKIE_NAME)?.value || null;
  } else {
    const store = await cookies();
    token = store.get(COOKIE_NAME)?.value || null;
  }

  const userId = verifyAuthToken(token);
  if (!userId) return null;

  await connectDB();
  const user = await User.findById(userId).lean();
  if (!user) return null;

  return {
    ...user,
    _id: String(user._id),
  };
}
