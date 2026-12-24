import { NotFoundMessage } from '@/components/layout/NotFoundMessage';
import { StorefrontShell } from '@/components/layout/StorefrontShell';

/**
 * Root 404 boundary, for addresses outside the (storefront) group. The root
 * layout carries only the theme, so this wraps itself in the storefront shell
 * to keep the header and footer visible.
 */
export default function NotFound() {
  return (
    <StorefrontShell>
      <NotFoundMessage />
    </StorefrontShell>
  );
}
