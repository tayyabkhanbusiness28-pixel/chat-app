import { NextResponse } from 'next/server';

const PROTECTED_PAGES = ['/dashboard', '/calls'];

export function proxy(request) {
  const { pathname } = request.nextUrl;
  const hasToken = Boolean(request.cookies.get('chatwave_token')?.value);

  if (PROTECTED_PAGES.some((p) => pathname.startsWith(p)) && !hasToken) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/calls/:path*'],
};
