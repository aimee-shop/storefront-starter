import type { Metadata } from 'next';
import { getStorefrontTheme } from '@/lib/store-config';
import { config } from '@/lib/config';
import { isSandboxNoindex } from '@/lib/robots-policy';
import './globals.css';
import '@aimee.shop/blocks/styles.css';
import { Geist, Quicksand } from 'next/font/google';
import { cn } from '@/lib/utils';

const geist = Geist({ subsets: ['latin'], variable: '--font-sans' });
// Heading face from the brand standard; globals.css builds --font-heading on it.
// Variable font: no weight list (Turbopack rejects multi-weight queries here).
const quicksand = Quicksand({
  subsets: ['latin'],
  variable: '--font-quicksand',
});

export async function generateMetadata(): Promise<Metadata> {
  const theme = await getStorefrontTheme();
  const { storeName, tagline, logo } = theme.branding;
  const { ogImageUrl, faviconUrl } = logo;

  return {
    // Resolves relative canonical/og URLs below and on child pages. A relative
    // canonical resolves against this base, NOT the current pathname, so each
    // indexable page sets its own; this '/' is the homepage's (app/page.tsx
    // has no metadata export of its own).
    metadataBase: new URL(config.siteUrl),
    alternates: { canonical: '/' },
    // No store name or tagline: pages keep their own title, no description.
    ...(storeName && {
      title: { template: `%s | ${storeName}`, default: storeName },
    }),
    ...(tagline && { description: tagline }),
    ...(ogImageUrl && { openGraph: { images: [ogImageUrl] } }),
    // Default icon/favicon live under app/ (file conventions). Theme branding
    // may override with an absolute faviconUrl when the merchant sets one.
    ...(faviconUrl
      ? { icons: { icon: faviconUrl } }
      : {}),
    ...(isSandboxNoindex({
      NEXT_PUBLIC_NOINDEX: config.noindexFlag,
      NEXT_PUBLIC_AIMEE_ENV: config.aimeeEnv,
    })
      ? { robots: { index: false, follow: false } }
      : {}),
  };
}

/**
 * Document and theme only (fonts, theme CSS). Shopper chrome lives in
 * StorefrontShell so the block preview route renders with the theme alone.
 */
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const theme = await getStorefrontTheme();
  const useDefaultFont = !theme.fontUrl;

  return (
    <html
      lang="en"
      className={cn(
        'font-sans',
        quicksand.variable,
        useDefaultFont && geist.variable,
      )}
    >
      <head>
        {theme.cssOverrides && <style>{theme.cssOverrides}</style>}
        {theme.fontUrl && (
          <link rel="stylesheet" href={theme.fontUrl} />
        )}
      </head>
      <body className="flex min-h-screen flex-col">{children}</body>
    </html>
  );
}
