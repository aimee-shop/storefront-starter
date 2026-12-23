import type { PublicNavNode, PublicNavTarget } from '@aimee.shop/sdk';

export interface NavigationLink {
  label: string;
  href: string;
  prefetch?: boolean;
  opensInNewTab?: boolean;
}

const defaults: NavigationLink[] = [
  { label: 'Shop', href: '/products' },
  { label: 'Blog', href: '/blog', prefetch: false },
  { label: 'About', href: '/about', prefetch: false },
];

function destination(target: PublicNavTarget): string | undefined {
  const { slug, path, url, anchor } = target;
  switch (target.type) {
    case 'product':
    case 'category':
      if (!slug || slug === '.' || slug === '..') return;
      return target.type === 'product'
        ? `/products/${encodeURIComponent(slug)}`
        : `/products?category=${encodeURIComponent(slug)}`;
    case 'content_entry':
    case 'internal_path':
      // Use only resolved site paths. Never guess a collection from an entry ID.
      if (path?.startsWith('/') && !path.startsWith('//') && !/[\\\s]/.test(path)) return path;
      return;
    case 'anchor':
      if (anchor) return anchor.startsWith('#') ? anchor : `#${anchor}`;
      return;
    case 'external_url':
      if (url && /^https?:\/\//i.test(url) && URL.canParse(url)) return url;
  }
}

/** Use the same editorial order and country rules for both navigation surfaces. */
export function headerLinks(items: PublicNavNode[], country?: string | null): NavigationLink[] {
  if (!items.length) return defaults;
  const links: NavigationLink[] = [];
  function visit(node: PublicNavNode) {
    if (node.countries.length && (!country || !node.countries.includes(country))) return;
    const href = destination(node.target);
    if (href && node.label.trim()) {
      links.push({
        label: node.label,
        href,
        opensInNewTab: node.opensInNewTab,
        prefetch: href === '/products' ? undefined : false,
      });
    }
    node.children.forEach(visit);
  }
  items.forEach(visit);
  return links;
}
