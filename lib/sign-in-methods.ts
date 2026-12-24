import 'server-only';

import { unstable_cache } from 'next/cache';
import type { CurrentStorefrontSettings } from '@aimee.shop/sdk';
import { sdk } from './sdk';
import { config } from './config';

export type SignInMethods =
  CurrentStorefrontSettings['customers']['shopperSignInMethods'];

export const SIGN_IN_METHODS_TAG = 'sign-in-methods';

async function loadSignInMethods(): Promise<SignInMethods> {
  const settings = await sdk.storefront.getSettings();
  return settings.customers.shopperSignInMethods;
}

// Staff change this in admin, so a minute is the longest a change waits.
const readSignInMethods =
  config.storeConfigRevalidate === 0
    ? loadSignInMethods
    : unstable_cache(loadSignInMethods, ['sign-in-methods', config.storeId ?? ''], {
        revalidate: 60,
        tags: [SIGN_IN_METHODS_TAG],
      });

/**
 * How this organization lets shoppers sign in, or null when the settings
 * cannot be read. No method is assumed.
 */
export async function getSignInMethods(): Promise<SignInMethods | null> {
  try {
    return await readSignInMethods();
  } catch (error) {
    console.error('[storefront] sign-in methods read failed', error);
    return null;
  }
}
