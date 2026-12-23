'use client';

import { PromoBar } from '@aimee.shop/blocks/client';
import type { Block } from '@aimee.shop/blocks';
import { useShopperCountry } from '@/lib/use-shopper-country';

export interface PromoBarMountProps {
  blocks: Block[];
  storeId?: string;
}

export default function PromoBarMount({ blocks, storeId }: PromoBarMountProps) {
  const country = useShopperCountry();
  if (country === undefined) return null;
  return <PromoBar blocks={blocks} country={country} storeId={storeId} />;
}
