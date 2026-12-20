import { NextResponse } from 'next/server';

const PROTECTED_PAGES = ['/dashboard', '/calls'];
const AUTH_PAGES = ['/login', '/register', '/forgot-password', '/reset-password'];

export function proxy(request) {
  const { pathname } = request.nextUrl;
  const hasToken = Boolean(request.cookies.get('chatwave_token')?.value);

  if (PROTECTED_PAGES.some((p) => pathname.startsWith(p)) && !hasToken) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  if (AUTH_PAGES.some((p) => pathname.startsWith(p)) && hasToken) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/calls/:path*', '/login', '/register', '/forgot-password', '/reset-password'],
};
