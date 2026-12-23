import Link from 'next/link';
import { getStorefrontTheme } from '@/lib/store-config';
import { resolveSlot } from '@/lib/resolve-slot';
import { CmsBlocks } from '@/components/cms/CmsBlocks';
import type { Block } from '@aimee.shop/blocks';
import { toBlocks } from '@/lib/to-blocks';

export async function HeroBanner() {
  const resolved = await resolveSlot('homepage-hero');
  let cmsBlocks: Block[] | null = null;
  if (resolved?.source === 'cms' && resolved.payload.kind === 'entry') {
    cmsBlocks = toBlocks(resolved.payload.entry.blocks);
  }

  if (cmsBlocks?.length) {
    return (
      <section>
        <CmsBlocks blocks={cmsBlocks} />
      </section>
    );
  }

  const { branding } = await getStorefrontTheme();
  return (
    <section className="bg-[var(--color-dark)] text-white">
      <div className="mx-auto max-w-storefront px-4 py-24 text-center wrap-anywhere sm:px-6 sm:py-32 lg:px-8 lg:py-40">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
          {branding.storeName || 'Shop'}
        </h1>
        {branding.tagline && (
          <p className="mx-auto mt-6 max-w-2xl text-lg text-gray-300 sm:text-xl">
            {branding.tagline}
          </p>
        )}
        <div className="mt-8">
          <Link
            href="/products"
            className="inline-flex h-11 items-center justify-center rounded-lg bg-white px-8 text-sm font-medium text-[var(--color-dark)] transition-colors hover:bg-gray-100"
          >
            Shop Now
          </Link>
        </div>
      </div>
    </section>
  );
}
