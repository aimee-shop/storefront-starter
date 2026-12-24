import { beforeEach, describe, expect, it, vi } from 'vitest';
import { redirectOrNotFound } from './redirect-or-not-found';

const resolve = vi.hoisted(() => vi.fn());
vi.mock('./sdk', () => ({ sdk: { storefront: { redirects: { resolve } } } }));

describe('redirectOrNotFound', () => {
  beforeEach(() => {
    resolve.mockReset();
  });

  it('[STSEO-03] redirects with the saved status and keeps the query', async () => {
    resolve.mockResolvedValue({
      matched: true,
      toLocation: '/new?a=1',
      statusCode: 301,
      preserveQuery: true,
    });

    await expect(redirectOrNotFound('/old', 'utm=x')).rejects.toMatchObject({
      digest: expect.stringContaining(';/new?a=1&utm=x;308;'),
    });
  });

  it('[STSEO-03] gives the 404 page when the lookup fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    resolve.mockRejectedValue(new Error('down'));

    await expect(redirectOrNotFound('/old')).rejects.toMatchObject({
      digest: expect.stringContaining('404'),
    });
  });
});
