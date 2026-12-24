// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AuthenticationError,
  createStoreAvailabilityProbe,
  StoreUnavailableError,
  TenantSuspendedError,
  UnboundStoreKeyError,
} from '@aimee.shop/sdk/storefront';

const probeStore = vi.fn<() => Promise<void>>();

vi.mock('@aimee.shop/sdk/storefront', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@aimee.shop/sdk/storefront')>()),
  createStoreAvailabilityProbe: vi.fn(() => probeStore),
}));

async function load() {
  vi.resetModules();
  return import('./store-availability');
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_AIMEE_PUBLISHABLE_KEY', 'pk_test');
  vi.stubEnv('NEXT_PUBLIC_CORE_API_URL', 'https://api.example.test');
  probeStore.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('storeAvailability', () => {
  it('[STAV-54] shares one lazy SDK probe and caches success for 30 seconds from completion', async () => {
    const { recentStoreAvailability, checkStoreAvailabilityNow } = await load();
    expect(createStoreAvailabilityProbe).not.toHaveBeenCalled();
    vi.useFakeTimers({ toFake: ['Date'] });
    const pending = Promise.withResolvers<void>();
    probeStore.mockReturnValueOnce(pending.promise);
    const recent = recentStoreAvailability();
    const forced = checkStoreAvailabilityNow();
    expect(probeStore).toHaveBeenCalledTimes(1);
    expect(createStoreAvailabilityProbe).toHaveBeenCalledWith({
      publishableKey: 'pk_test',
      baseUrl: 'https://api.example.test',
      timeout: 2000,
      storeId: process.env.NEXT_PUBLIC_STORE_ID,
    });

    vi.setSystemTime(Date.now() + 1000);
    pending.resolve();
    expect(await Promise.all([recent, forced])).toEqual([null, null]);
    vi.setSystemTime(Date.now() + 29_999);
    expect(await recentStoreAvailability()).toBeNull();
    expect(probeStore).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 1);
    expect(await recentStoreAvailability()).toBeNull();
    expect(probeStore).toHaveBeenCalledTimes(2);
    expect(createStoreAvailabilityProbe).toHaveBeenCalledTimes(1);
  });

  it('[STAV-55] reports a missing key without starting a probe', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubEnv('NEXT_PUBLIC_AIMEE_PUBLISHABLE_KEY', '');
    const { checkStoreAvailabilityNow } = await load();
    expect(await checkStoreAvailabilityNow()).toEqual({ kind: 'misconfigured' });
    expect(createStoreAvailabilityProbe).not.toHaveBeenCalled();
  });

  it.each([
    [new UnboundStoreKeyError('unbound'), { kind: 'misconfigured' }],
    [new AuthenticationError('rejected'), { kind: 'misconfigured' }],
    [new StoreUnavailableError('closed', 'STORE_NOT_ACTIVE'), { kind: 'inactive' }],
    [
      new StoreUnavailableError('  Back at 5  ', 'STORE_MAINTENANCE'),
      { kind: 'maintenance', message: 'Back at 5' },
    ],
    [
      new TenantSuspendedError('suspended', 'TENANT_SUSPENDED'),
      { kind: 'suspended', code: 'TENANT_SUSPENDED' },
    ],
    [
      new TenantSuspendedError('inactive', 'TENANT_NOT_ACTIVE'),
      { kind: 'suspended', code: 'TENANT_NOT_ACTIVE' },
    ],
  ])('[STAV-55] honors %s without another attempt', async (error, expected) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    probeStore.mockRejectedValueOnce(error);
    const { checkStoreAvailabilityNow, recentStoreAvailability } = await load();
    expect(await checkStoreAvailabilityNow()).toEqual(expected);
    expect(await recentStoreAvailability()).toEqual(expected);
    expect(probeStore).toHaveBeenCalledTimes(1);
  });

  it('[STAV-51] stays open when a check gets no answer, and asks again on the next page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { checkStoreAvailabilityNow, recentStoreAvailability } = await load();
    probeStore.mockRejectedValueOnce(new Error('Store availability probe timed out'));
    expect(await checkStoreAvailabilityNow()).toBeNull();
    expect(await recentStoreAvailability()).toBeNull();
    expect(probeStore).toHaveBeenCalledTimes(2);
  });

  it('[STAV-51] keeps a store in maintenance closed when a later check gets no answer, until one says it is open', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ['Date'] });
    const { recentStoreAvailability } = await load();
    const maintenance = { kind: 'maintenance', message: 'Back at 5' };
    probeStore.mockRejectedValueOnce(new StoreUnavailableError('Back at 5', 'STORE_MAINTENANCE'));
    expect(await recentStoreAvailability()).toEqual(maintenance);
    vi.setSystemTime(Date.now() + 30_000);
    probeStore.mockRejectedValueOnce(new Error('socket hang up'));
    expect(await recentStoreAvailability()).toEqual(maintenance);
    expect(await recentStoreAvailability()).toBeNull();
    expect(probeStore).toHaveBeenCalledTimes(3);
  });

  it('[STAV-57] waits for the next answer on expiry in both directions', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { recentStoreAvailability } = await load();
    expect(await recentStoreAvailability()).toBeNull();
    vi.setSystemTime(Date.now() + 30_000);
    probeStore.mockRejectedValueOnce(new StoreUnavailableError('', 'STORE_MAINTENANCE'));
    expect(await recentStoreAvailability()).toEqual({ kind: 'maintenance', message: null });
    vi.setSystemTime(Date.now() + 30_000);
    expect(await recentStoreAvailability()).toBeNull();
  });

  it('[STAV-59] sets the staff cookie only after verification and redirects without the pass', async () => {
    const { POST } = await import('../app/api/staff-view/route');
    const pass = '1900000000000.' + 'a'.repeat(64);
    const request = () => new Request('https://shop.example/api/staff-view', {
      method: 'POST', body: new URLSearchParams({ pass }),
    });
    probeStore.mockRejectedValueOnce(new StoreUnavailableError('Closed', 'STORE_MAINTENANCE'));
    const denied = await POST(request());
    expect(denied.status).toBe(403);
    expect(denied.headers.has('set-cookie')).toBe(false);
    const accepted = await POST(request());
    expect(accepted.status).toBe(303);
    expect(accepted.headers.get('location')).toBe('/');
    expect(accepted.headers.get('cache-control')).toBe('no-store');
    expect(accepted.cookies.get('__Host-aimee-staff')).toMatchObject({
      value: pass, path: '/', secure: true, sameSite: 'lax', maxAge: 28800,
    });
  });

  it('[STAV-59] checks staff separately without opening the shared gate', async () => {
    const { availabilityResponse } = await load();
    const request = new NextRequest('https://shop.example/checkout');
    request.cookies.set('__Host-aimee-staff', 'candidate');
    const closed = new StoreUnavailableError('Closed', 'STORE_MAINTENANCE');
    probeStore.mockRejectedValueOnce(closed).mockRejectedValueOnce(closed);
    expect((await availabilityResponse(request))?.status).toBe(503);
    expect(await availabilityResponse(request)).toBeNull();
    request.cookies.delete('__Host-aimee-staff');
    expect((await availabilityResponse(request))?.status).toBe(503);
    expect(probeStore).toHaveBeenCalledTimes(3);
  });
});
