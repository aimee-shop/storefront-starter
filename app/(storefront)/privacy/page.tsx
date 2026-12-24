import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CmsPage } from '@/components/cms/CmsPage';
import { CmsPageSkeleton } from '@/components/cms/CmsPageSkeleton';
import { cmsRouteMetadata } from '@/lib/cms-route-metadata';

export function generateMetadata(): Promise<Metadata> {
  return cmsRouteMetadata('page', 'privacy', '/privacy', {
    title: 'Privacy Policy',
    description: 'How we collect, use, and protect your personal information.',
  });
}

// ISR: CMS-backed content revalidates every 60s (storefront-content-architecture.md)
export const revalidate = 60;

export default function PrivacyPage() {
  return (
    <Suspense fallback={<CmsPageSkeleton />}>
      <CmsPage
        collection="page"
        slug="privacy"
        title="Privacy Policy"
      />
    </Suspense>
  );
}
