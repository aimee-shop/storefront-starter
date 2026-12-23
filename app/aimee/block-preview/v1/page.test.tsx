import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('block preview route', () => {
  it('[CBLK-16] returns 404 when the Aimee API URL maps to no admin origin', async () => {
    vi.stubEnv('NEXT_PUBLIC_CORE_API_URL', 'https://api.example.com');
    const { default: BlockPreviewPage } = await import('./page');
    expect(() => BlockPreviewPage()).toThrow('NEXT_NOT_FOUND');
  });

  it('[CBLK-14] status route serves the v1 document for the dev API admin origins', async () => {
    vi.stubEnv('NEXT_PUBLIC_CORE_API_URL', 'https://api-dev.aimee.shop');
    const { GET } = await import('./status/route');
    const response = GET();
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      protocol: 'aimee-block-preview',
      version: 1,
      adminOrigins: ['https://admin-dev.aimee.shop', 'http://localhost:3005'],
      types: [],
    });
  });
});
