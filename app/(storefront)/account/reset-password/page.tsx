import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ForgotPasswordForm } from '@/components/account/ForgotPasswordForm';
import { FormAlert } from '@/components/account/FormAlert';
import { ResetPasswordForm } from '@/components/account/ResetPasswordForm';
import { RESET_LINK_COOKIE } from '@/lib/reset-link';
import { getSignInMethods } from '@/lib/sign-in-methods';

export const metadata: Metadata = {
  title: 'Reset Password',
  description: 'Choose a new password for your account.',
};

export const dynamic = 'force-dynamic';

/**
 * With a reset link token in the cookie the page asks for a new password.
 * Without one (no link opened, or the link no longer works) it asks for the
 * email to send a new link to. The token stays on the server.
 */
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string }>;
}) {
  const [{ expired }, store, methods] = await Promise.all([
    searchParams,
    cookies(),
    getSignInMethods(),
  ]);
  // Passwords are off for this organization: there is nothing to reset.
  if (methods && !methods.includes('password')) redirect('/account');
  const hasLink = Boolean(store.get(RESET_LINK_COOKIE)?.value);

  return (
    <div className="py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-md px-4 sm:px-6 lg:px-8">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold tracking-tight">Reset Password</h1>
          {hasLink && (
            <p className="mt-2 text-muted-foreground">Choose a new password.</p>
          )}
        </div>
        <div className="space-y-6 rounded-lg border p-6 sm:p-8">
          {hasLink ? (
            <ResetPasswordForm />
          ) : (
            <>
              {expired === '1' && (
                <FormAlert message="This link has expired or was already used. Enter your email to get a new one." />
              )}
              <ForgotPasswordForm />
            </>
          )}
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          <Link href="/account" className="underline-offset-4 hover:underline">
            Back to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
