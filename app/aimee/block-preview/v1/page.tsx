import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BlockPreview } from '@/components/blocks/BlockPreview';
import { config } from '@/lib/config';

// Rendered per request: middleware attaches a nonce'd CSP to this route.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Block preview',
  robots: { index: false, follow: false },
};

/**
 * Admin custom block preview (CBLK-17). Off (404) when the Aimee API URL maps
 * to no admin origins (CBLK-16). Renders under the root layout only: theme, no
 * header, footer or app scripts.
 */
export default function BlockPreviewPage() {
  const adminOrigins = config.blockPreviewAdminOrigins;
  if (adminOrigins.length === 0) notFound();
  return <BlockPreview adminOrigins={adminOrigins} />;
}
