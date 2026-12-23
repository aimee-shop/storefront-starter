import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  RESET_LINK_COOKIE,
  RESET_LINK_COOKIE_OPTIONS,
  RESET_PASSWORD_PATH,
} from '@/lib/reset-link';

/**
 * Target of the emailed password reset link. Moves the token from the address
 * into a cookie and redirects to the reset page, so the page that loads
 * scripts never has the token in its address. Opening it does not use the link.
 */
export function GET(request: NextRequest): NextResponse {
  const token = request.nextUrl.searchParams.get('token');
  const response = NextResponse.redirect(new URL(RESET_PASSWORD_PATH, request.url), {
    status: 303,
    headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
  if (token) response.cookies.set(RESET_LINK_COOKIE, token, RESET_LINK_COOKIE_OPTIONS);
  else response.cookies.delete({ name: RESET_LINK_COOKIE, path: RESET_PASSWORD_PATH });
  return response;
}
