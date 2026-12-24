import { redirectOrNotFound } from '@/lib/redirect-or-not-found';

interface UnmatchedPageProps {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Addresses no other route matches: a redirect set in admin, or the 404 page. */
export default async function UnmatchedPage({ params, searchParams }: UnmatchedPageProps) {
  const { path } = await params;
  const query = new URLSearchParams(
    Object.entries(await searchParams).flatMap(([key, value]) =>
      [value ?? ''].flat().map((item) => [key, item]),
    ),
  );
  await redirectOrNotFound(`/${path.join('/')}`, query.toString());
}
