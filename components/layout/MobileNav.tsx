'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MenuLinks } from './MenuLinks';
import type { NavigationLink } from '@/lib/navigation';
import { Menu } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Separator } from '@/components/ui/separator';
import { RegionPickerList } from './RegionPicker';
import type { StorefrontMarketOption } from '@/lib/market-types';

interface MobileNavProps {
  links: NavigationLink[];
  storeName?: string;
  markets?: StorefrontMarketOption[];
}

export function MobileNav({
  links,
  storeName,
  markets = [],
}: MobileNavProps) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-muted lg:hidden">
        <Menu className="h-5 w-5" />
        <span className="sr-only">Open menu</span>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 overflow-y-auto wrap-anywhere">
        <SheetHeader>
          <SheetTitle className={storeName ? 'text-left' : 'sr-only'}>
            {storeName || 'Menu'}
          </SheetTitle>
        </SheetHeader>
        <Separator className="my-4" />
        <nav aria-label="Main" className="flex flex-col gap-1">
          <MenuLinks links={links} onSelect={() => setOpen(false)} />
          <Separator className="my-2" />
          <Link
            href="/account"
            prefetch={false}
            onClick={() => setOpen(false)}
            className="rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            Account
          </Link>
          {markets.length >= 2 && (
            <>
              <Separator className="my-2" />
              <RegionPickerList
                markets={markets}
                onSelected={() => setOpen(false)}
              />
            </>
          )}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
