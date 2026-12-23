import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { GET } from './route';

const open = (query: string) =>
  GET(new NextRequest(`https://shop.example.com/account/reset-password/start${query}`));

describe('reset link start route', () => {
  it('[SHLOG-09] moves the token into a cookie and redirects without it', async () => {
    const response = open('?token=tok-1');

    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe(
      'https://shop.example.com/account/reset-password'
    );
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(await response.text()).toBe('');

    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('aimee_reset_link=tok-1;');
    expect(cookie).toContain('Path=/account/reset-password;');
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=lax/i);
  });

  it('drops an earlier token when the link has none', () => {
    const cookie = open('').headers.get('set-cookie') ?? '';
    expect(cookie).toContain('aimee_reset_link=;');
    expect(cookie).toContain('Path=/account/reset-password');
  });
});
