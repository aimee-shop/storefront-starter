'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import type { PublicNavNode } from '@aimee.shop/sdk';
import { headerLinks } from '@/lib/navigation';
import { useShopperCountry } from '@/lib/use-shopper-country';
import { MenuLinks } from './MenuLinks';
import { MobileNav } from './MobileNav';
import { CartIcon } from './CartIcon';
import { RegionPicker } from './RegionPicker';
import type { StorefrontMarketOption } from '@/lib/market-types';
import type { PromoBarMountProps } from './PromoBarMount';

// Keep promo code out of the shared header chunk. The layout only supplies
// props when merged config contains published blocks.
const PromoBarMount = dynamic(() => import('./PromoBarMount'));

interface HeaderProps {
  menu?: PublicNavNode[];
  promo?: PromoBarMountProps;
  storeName?: string;
  logoUrl?: string;
  logoAlt?: string;
  markets?: StorefrontMarketOption[];
}

export function Header({
  menu = [],
  promo,
  storeName,
  logoUrl,
  logoAlt,
  markets = [],
}: HeaderProps) {
  const navLinks = headerLinks(menu, useShopperCountry());
  const isDemoLogo = logoUrl === '/brand/aimee-logo-horizontal-onlight.svg';

  return (
    <>
      {promo && <PromoBarMount {...promo} />}
      <header
        className="sticky top-0 z-50 border-b backdrop-blur"
        style={{
          backgroundColor: 'var(--color-header-bg, var(--background))',
          color: 'var(--header-foreground, var(--foreground))',
        }}
      >
        <div className="mx-auto flex min-h-16 max-w-storefront items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Mobile nav + Logo */}
          <div className="flex min-w-0 items-center gap-3">
            <MobileNav links={navLinks} storeName={storeName} markets={markets} />
            <Link href="/" className="flex min-w-0 items-center gap-2">
              {logoUrl ? (
                <Image
                  src={logoUrl}
                  alt={logoAlt || storeName || 'Home'}
                  width={isDemoLogo ? 133 : 120}
                  height={isDemoLogo ? 48 : 32}
                  className={isDemoLogo ? 'h-12 w-auto object-contain' : 'h-8 w-auto object-contain'}
                  priority
                />
              ) : (
                <span className="truncate text-lg font-semibold tracking-tight">
                  {storeName || 'Home'}
                </span>
              )}
            </Link>
          </div>

          {/* Desktop nav */}
          <nav aria-label="Main" className="hidden max-h-[35vh] min-w-0 flex-wrap items-center gap-1 overflow-y-auto lg:flex">
            <MenuLinks links={navLinks} />
          </nav>

          {/* Right: region + cart + account */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            {/* Icon-only on small screens; labeled from sm up. MobileNav also lists regions. */}
            <RegionPicker markets={markets} compact className="sm:hidden" />
            <RegionPicker markets={markets} className="hidden sm:inline-flex" />
            <Link
              href="/account"
              prefetch={false}
              className="hidden text-sm hover:underline sm:block"
            >
              Account
            </Link>
            <CartIcon />
          </div>
        </div>
      </header>
    </>
  );
}
