import Link from 'next/link';
import type { NavigationLink } from '@/lib/navigation';

interface MenuLinksProps {
  links: NavigationLink[];
  onSelect?: () => void;
}

export function MenuLinks({ links, onSelect }: MenuLinksProps) {
  return links.map(({ label, href, prefetch, opensInNewTab }, index) => (
    <Link
      key={`${index}-${href}`}
      href={href}
      prefetch={prefetch}
      target={opensInNewTab ? '_blank' : undefined}
      rel={opensInNewTab ? 'noopener noreferrer' : undefined}
      onClick={onSelect}
      className="rounded-md px-3 py-2 text-sm font-medium wrap-anywhere transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-offset-[-2px]"
    >
      {label}
      {opensInNewTab && <span className="sr-only"> (opens in a new tab)</span>}
    </Link>
  ));
}
