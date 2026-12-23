import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cart } from '@aimee.shop/sdk';
import { AuthenticationError, ValidationError } from '@aimee.shop/sdk/storefront';

const {
  STORE,
  MARKET,
  OTHER_MARKET,
  GUEST_CART,
  ACCOUNT_CART,
  V1,
  V2,
  CUSTOMER,
  PRODUCT,
  guestCarts,
  accountCarts,
  variantsGet,
  productsGet,
  listForVariant,
  getSession,
} = vi.hoisted(() => {
  const STORE = '11111111-1111-4111-8111-111111111111';
  const MARKET = '22222222-2222-4222-8222-222222222222';
  const OTHER_MARKET = '33333333-3333-4333-8333-333333333333';
  const GUEST_CART = '44444444-4444-4444-8444-444444444444';
  const ACCOUNT_CART = '55555555-5555-4555-8555-555555555555';
  const V1 = '66666666-6666-4666-8666-666666666666';
  const V2 = '77777777-7777-4777-8777-777777777777';
  const CUSTOMER = '88888888-8888-4888-8888-888888888888';
  const PRODUCT = '99999999-9999-4999-8999-999999999999';

  const guestCarts = {
    get: vi.fn(),
    create: vi.fn(),
    addItem: vi.fn(),
    applyDiscount: vi.fn(),
    withCustomer: vi.fn(),
  };
  const accountCarts = {
    get: vi.fn(),
    getActive: vi.fn(),
    create: vi.fn(),
    addItem: vi.fn(),
    applyDiscount: vi.fn(),
    claim: vi.fn(),
  };
  const variantsGet = vi.fn();
  const productsGet = vi.fn();
  const listForVariant = vi.fn();
  const getSession = vi.fn();
  return { STORE, MARKET, OTHER_MARKET, GUEST_CART, ACCOUNT_CART, V1, V2, CUSTOMER, PRODUCT, guestCarts, accountCarts, variantsGet, productsGet, listForVariant, getSession };
});

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock('@/lib/config', () => ({
  config: { publishableKey: 'pk_test', storeId: STORE, coreApiUrl: 'http://api.test' },
}));
vi.mock('@/lib/customer-session', () => ({
  getCustomerSessionWithToken: () => getSession(),
}));
vi.mock('@/lib/store-markets', () => ({
  getEnabledStoreMarkets: async () => [
    {
      id: MARKET,
      name: 'US',
      code: 'US',
      defaultCurrency: 'USD',
      countries: ['US'],
      isStoreDefault: true,
    },
  ],
}));
vi.mock('@/lib/sdk', () => ({
  sdk: {
    variants: { get: (id: string) => variantsGet(id) },
    products: { get: (id: string) => productsGet(id) },
    storefront: { plans: { listForVariant: (id: string) => listForVariant(id) } },
  },
}));
vi.mock('@aimee.shop/sdk/storefront', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@aimee.shop/sdk/storefront')>()),
  createStorefrontClient: () => ({ carts: guestCarts }),
}));

import { executeCartIntent } from './server';

function cart(overrides: Partial<Cart> = {}): Cart {
  return {
    id: GUEST_CART,
    tenantId: 'tenant',
    storeId: STORE,
    status: 'active',
    items: [],
    itemsCount: 0,
    discountsApplied: [],
    subtotal: '0',
    discountTotal: '0',
    taxTotal: '0',
    shippingTotal: '0',
    total: '0',
    currency: 'USD',
    marketId: MARKET,
    locale: 'en-US',
    lastActivityAt: '2026-12-01T00:00:00.000Z',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function linkRequest(target: string, cartRef: { id: string; owner: 'guest' | 'customer' } | null) {
  return {
    source: { kind: 'link' as const, target },
    cart: cartRef,
    market: { marketId: null, countryCode: 'US' },
  };
}

beforeEach(() => {
  getSession.mockResolvedValue(null);
  guestCarts.withCustomer.mockReturnValue(accountCarts);
  variantsGet.mockImplementation(async (id: string) => ({
    id,
    storeId: STORE,
    productId: PRODUCT,
    isEnabled: true,
    deletedAt: null,
  }));
  productsGet.mockImplementation(async (id: string) => ({
    id,
    storeId: STORE,
    slug: 'widget',
    isEnabled: true,
    publishedAt: '2026-01-01T00:00:00.000Z',
    geoRestricted: false,
  }));
  listForVariant.mockResolvedValue([]);
});

describe('executeCartIntent', () => {
  it('[CDL-02] refuses a malformed link on the POST without any cart call', async () => {
    const response = await executeCartIntent(linkRequest('/cart/add?items=not-a-uuid:1', null));

    expect(response).toEqual({ kind: 'invalid' });
    expect(guestCarts.get).not.toHaveBeenCalled();
    expect(guestCarts.create).not.toHaveBeenCalled();
    expect(guestCarts.addItem).not.toHaveBeenCalled();
  });

  it('[CDL-03] adds to the current guest cart instead of creating one', async () => {
    guestCarts.get.mockResolvedValue(cart({ discountCodes: ['KEEP'] }));
    guestCarts.addItem.mockResolvedValue(cart());

    const response = await executeCartIntent(
      linkRequest(`/cart/add?items=${V1}:2`, { id: GUEST_CART, owner: 'guest' })
    );

    expect(response.kind === 'ran' && response.result.status).toBe('complete');
    expect(guestCarts.create).not.toHaveBeenCalled();
    expect(guestCarts.addItem).toHaveBeenCalledWith(
      GUEST_CART,
      expect.objectContaining({ productVariantId: V1, quantity: 2 })
    );
  });

  it('[CDL-03] creates a guest cart in the resolved market when there is none', async () => {
    guestCarts.create.mockResolvedValue(cart());
    guestCarts.addItem.mockResolvedValue(cart());

    await executeCartIntent(linkRequest(`/cart/add?items=${V1}:1`, null));

    expect(guestCarts.create).toHaveBeenCalledWith(
      expect.objectContaining({ marketId: MARKET, currency: 'USD' })
    );
  });

  it('[CDL-03] moves a signed-in shopper guest cart onto the account and adds there with the bearer', async () => {
    getSession.mockResolvedValue({ customer: { id: CUSTOMER }, accessToken: 'token-1' });
    const accountCart = cart({ id: ACCOUNT_CART, customerId: CUSTOMER });
    accountCarts.claim.mockResolvedValue(accountCart);
    accountCarts.get.mockResolvedValue(accountCart);
    accountCarts.addItem.mockResolvedValue(accountCart);

    const response = await executeCartIntent(
      linkRequest(`/cart/add?items=${V1}:1`, { id: GUEST_CART, owner: 'guest' })
    );

    expect(guestCarts.withCustomer).toHaveBeenCalledWith('token-1');
    expect(accountCarts.claim).toHaveBeenCalledWith(GUEST_CART);
    expect(accountCarts.addItem).toHaveBeenCalledWith(ACCOUNT_CART, expect.anything());
    expect(guestCarts.addItem).not.toHaveBeenCalled();
    expect(response.kind === 'ran' && response.claimedCart?.id).toBe(ACCOUNT_CART);
  });

  it('[CDL-03] stops on a refused claim and never retries as a guest', async () => {
    getSession.mockResolvedValue({ customer: { id: CUSTOMER }, accessToken: 'token-1' });
    accountCarts.claim.mockRejectedValue(new AuthenticationError('expired'));

    const response = await executeCartIntent(
      linkRequest(`/cart/add?items=${V1}:1`, { id: GUEST_CART, owner: 'guest' })
    );

    expect(response).toEqual({ kind: 'claim-failed' });
    expect(guestCarts.get).not.toHaveBeenCalled();
    expect(guestCarts.create).not.toHaveBeenCalled();
    expect(guestCarts.addItem).not.toHaveBeenCalled();
  });

  it('[CDL-03] never touches an account cart from a signed-out browser', async () => {
    guestCarts.create.mockResolvedValue(cart());
    guestCarts.addItem.mockResolvedValue(cart());

    await executeCartIntent(
      linkRequest(`/cart/add?items=${V1}:1`, { id: ACCOUNT_CART, owner: 'customer' })
    );

    expect(guestCarts.get).not.toHaveBeenCalledWith(ACCOUNT_CART);
    expect(guestCarts.addItem).not.toHaveBeenCalledWith(ACCOUNT_CART, expect.anything());
  });

  it('[CDL-03] keeps a cart from another market and adds nothing', async () => {
    guestCarts.get.mockResolvedValue(cart({ marketId: OTHER_MARKET, currency: 'EUR' }));

    const response = await executeCartIntent(
      linkRequest(`/cart/add?items=${V1}:1`, { id: GUEST_CART, owner: 'guest' })
    );

    expect(response.kind === 'ran' && response.result).toMatchObject({
      status: 'blocked',
      reason: 'market-mismatch',
    });
    expect(guestCarts.create).not.toHaveBeenCalled();
    expect(guestCarts.addItem).not.toHaveBeenCalled();
  });

  it('[CDL-06] keeps confirmed lines after a rejection and does not try the promo', async () => {
    guestCarts.get.mockResolvedValue(cart());
    guestCarts.addItem.mockResolvedValue(cart());
    variantsGet.mockImplementation(async (id: string) => {
      if (id === V2) throw new ValidationError('gone');
      return { id, storeId: STORE, productId: PRODUCT, isEnabled: true, deletedAt: null };
    });

    const response = await executeCartIntent(
      linkRequest(`/cart/add?items=${V1}:1,${V2}:1&discount=SAVE20&to=checkout`, {
        id: GUEST_CART,
        owner: 'guest',
      })
    );

    expect(response.kind === 'ran' && response.result).toMatchObject({
      status: 'partial',
      destination: 'cart',
      discount: 'not-attempted',
      lines: [
        { variantId: V1, status: 'added' },
        { variantId: V2, status: 'rejected', reason: 'unavailable' },
      ],
    });
    expect(guestCarts.applyDiscount).not.toHaveBeenCalled();
  });

  it('[CDL-06] applies the promo only after every line and honours the checkout destination', async () => {
    guestCarts.get.mockResolvedValue(cart());
    guestCarts.addItem.mockResolvedValue(cart());
    guestCarts.applyDiscount.mockResolvedValue(
      cart({ discountsApplied: [{ code: 'SAVE20' } as Cart['discountsApplied'][number]] })
    );

    const response = await executeCartIntent(
      linkRequest(`/cart/add?items=${V1}:1,${V2}:3&discount=SAVE20&to=checkout`, {
        id: GUEST_CART,
        owner: 'guest',
      })
    );

    expect(guestCarts.addItem).toHaveBeenCalledTimes(2);
    expect(guestCarts.applyDiscount).toHaveBeenCalledWith(GUEST_CART, 'SAVE20');
    expect(response.kind === 'ran' && response.result).toMatchObject({
      status: 'complete',
      destination: 'checkout',
      discount: 'applied',
    });
  });

  it('[CDL-06] reports a refused promo and keeps the added lines', async () => {
    guestCarts.get.mockResolvedValue(cart());
    guestCarts.addItem.mockResolvedValue(cart());
    guestCarts.applyDiscount.mockRejectedValue(new ValidationError('expired code'));

    const response = await executeCartIntent(
      linkRequest(`/cart/add?items=${V1}:1&discount=OLD10&to=checkout`, {
        id: GUEST_CART,
        owner: 'guest',
      })
    );

    expect(response.kind === 'ran' && response.result).toMatchObject({
      status: 'partial',
      destination: 'cart',
      discount: 'rejected',
      lines: [{ variantId: V1, status: 'added' }],
    });
  });
});
