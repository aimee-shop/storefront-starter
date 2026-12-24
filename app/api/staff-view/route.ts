import { NextResponse } from 'next/server';
import { STAFF_COOKIE } from '@/lib/staff-pass';
import { staffAccess } from '@/lib/store-availability';

export async function POST(request: Request) {
  const pass = (await request.formData()).get('pass');
  if (typeof pass !== 'string' || !/^[0-9]{13}\.[a-f0-9]{64}$/.test(pass) || !(await staffAccess(pass))) {
    return new NextResponse('Staff view unavailable.', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  // request.url can contain the internal listener behind a reverse proxy.
  const response = new NextResponse(null, {
    status: 303, headers: { Location: '/', 'Cache-Control': 'no-store' },
  });
  response.cookies.set(STAFF_COOKIE, pass, {
    secure: true, sameSite: 'lax', path: '/', maxAge: 8 * 60 * 60,
  });
  return response;
}
