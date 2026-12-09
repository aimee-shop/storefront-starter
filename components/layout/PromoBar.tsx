import Link from 'next/link';
import { unstable_cache } from 'next/cache';
import { resolveSlot } from '@/lib/resolve-slot';

type PromoBarFields = {
  message: string;
  linkLabel?: string;
  linkHref?: string;
};

/** CMS-controlled href: only relative paths and https URLs. */
function isSafeHref(href: string): boolean {
  return href.startsWith('/') || href.startsWith('https://');
}

function parsePromoFields(
  raw: Record<string, unknown> | undefined,
): PromoBarFields | null {
  const message =
    typeof raw?.message === 'string' ? raw.message.trim() : '';
  if (!message) return null;

  const linkLabel =
    typeof raw?.linkLabel === 'string' ? raw.linkLabel.trim() : '';
  const linkHref =
    typeof raw?.linkHref === 'string' ? raw.linkHref.trim() : '';

  const safePair =
    linkLabel && linkHref && isSafeHref(linkHref)
      ? { linkLabel, linkHref }
      : {};

  return {
    message,
    ...safePair,
  };
}

/**
 * Load promo-bar fields; null when there is nothing to show. Cached on tag
 * `cms` so a missing entry does not hit the Core API on every layout render.
 */
async function loadPromoFields(): Promise<PromoBarFields | null> {
  const resolved = await resolveSlot('promo-bar');
  return resolved ? parsePromoFields(resolved.payload.entry.fields) : null;
}

const getPromoFields = unstable_cache(loadPromoFields, ['promo-bar', 'default'], {
  revalidate: false,
  tags: ['cms'],
});

/**
 * Slim promo strip above the header. Reads CMS collection `promo-bar`
 * entry `default` (fields: message, linkLabel?, linkHref?). A missing or
 * unpublished entry, or an empty message, renders nothing.
 */
export async function PromoBar() {
  const fields = await getPromoFields();
  if (!fields) return null;

  const { message, linkLabel, linkHref } = fields;
  const showLink = Boolean(linkLabel && linkHref);

  return (
    <div
      role="region"
      aria-label="Promotion"
      className="bg-[var(--color-dark)] text-center text-sm text-white"
    >
      <div className="mx-auto max-w-7xl px-4 py-2 sm:px-6 lg:px-8">
        <p>
          {message}
          {showLink && linkLabel && linkHref ? (
            <>
              {' '}
              <Link
                href={linkHref}
                className="font-medium underline underline-offset-2 hover:text-gray-200"
              >
                {linkLabel}
              </Link>
            </>
          ) : null}
        </p>
      </div>
    </div>
  );
}
