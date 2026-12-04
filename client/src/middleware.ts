import { NextResponse, type NextRequest } from 'next/server';

const PROTECTED_PREFIXES = ['/post', '/matches', '/network', '/me', '/admin', '/checkout'];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const normalizedRole = request.cookies.get('user-role')?.value?.toUpperCase();

  // 1. Protect authenticated broker & admin workspaces
  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  if (!normalizedRole && isProtected) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // 2. Redirect signed-in users away from auth pages
  const isAuthPage = pathname === '/login' || pathname === '/signup';
  if (normalizedRole && isAuthPage) {
    const target = normalizedRole === 'ADMIN' ? '/admin' : '/';
    return NextResponse.redirect(new URL(target, request.url));
  }

  // 3. Strict ADMIN guard on /admin
  if (pathname.startsWith('/admin') && normalizedRole !== 'ADMIN') {
    return NextResponse.redirect(new URL('/', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.).*)'],
};
