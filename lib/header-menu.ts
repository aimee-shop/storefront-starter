import 'server-only';

import { NotFoundError } from '@aimee.shop/sdk';
import { unstable_cache } from 'next/cache';
import { config } from './config';
import { sdk } from './sdk';

async function loadHeaderMenu() {
  try {
    const menu = await sdk.cms.public.getNavigationByPlacement('header');
    return menu.items;
  } catch (error) {
    // Absence is normal on a new store. Don't persist an outage as an empty menu.
    if (error instanceof NotFoundError) return [];
    throw error;
  }
}

const readHeaderMenu = config.storeConfigRevalidate === 0
  ? loadHeaderMenu
  : unstable_cache(loadHeaderMenu, [
      'header-menu', config.coreApiUrl ?? '', config.storeId ?? '',
    ], { revalidate: config.storeConfigRevalidate, tags: ['cms', 'store-config'] });

export async function getHeaderMenu() {
  if (!config.storeId) return [];
  return readHeaderMenu().catch(() => []);
}
