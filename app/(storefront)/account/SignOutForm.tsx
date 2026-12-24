'use client';

import { Button } from '@/components/ui/button';
import { checkoutTokenStore } from '@/lib/checkout-token-store';
import { logoutAction } from './actions';

export function SignOutForm() {
  return (
    <form
      action={logoutAction}
      // The browser's checkout tokens must not outlive the customer session.
      onSubmit={() => checkoutTokenStore.clear()}
      className="mt-6"
    >
      <Button type="submit" variant="outline" className="w-full">
        Sign Out
      </Button>
    </form>
  );
}
