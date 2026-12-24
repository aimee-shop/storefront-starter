'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { SignInMethods } from '@/lib/sign-in-methods';
import { SignInForm } from './SignInForm';
import { SignUpForm } from './SignUpForm';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { CodeSignInForm } from './CodeSignInForm';

/**
 * Signed-out account panel. Shows the forms the organization allows: Sign In /
 * Create Account tabs with a forgot-password view for passwords, the emailed
 * code form, or both.
 */
export function AuthPanel({
  methods,
  nextPath,
}: {
  /** Null when the store settings could not be read. */
  methods: SignInMethods | null;
  nextPath?: string | null;
}) {
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [methodChanged, setMethodChanged] = useState(false);

  if (!methods) {
    return (
      <p role="alert" className="rounded-lg border p-6 text-sm sm:p-8">
        Sign-in is unavailable right now. Please try again in a few minutes.
      </p>
    );
  }

  const password = methods.includes('password');
  const code = methods.includes('code');
  const onMethodDisabled = () => {
    setShowForgotPassword(false);
    setShowCode(false);
    setMethodChanged(true);
  };
  const notice = methodChanged ? (
    <p role="alert" className="mb-4 rounded-lg border px-3 py-2 text-sm">
      This store changed how you sign in. Use the form below.
    </p>
  ) : null;

  if (!password || (code && showCode)) {
    return (
      <>
        {notice}
        <div className="rounded-lg border p-6 sm:p-8">
          <CodeSignInForm nextPath={nextPath} onMethodDisabled={onMethodDisabled} />
          {password && (
            <Button
              type="button"
              variant="link"
              className="mt-3 w-full"
              onClick={() => setShowCode(false)}
            >
              Use your password instead
            </Button>
          )}
        </div>
      </>
    );
  }

  if (showForgotPassword) {
    return (
      <div className="rounded-lg border p-6 sm:p-8">
        <h2 className="mb-6 text-lg font-semibold">Reset your password</h2>
        <ForgotPasswordForm
          onBack={() => setShowForgotPassword(false)}
          onMethodDisabled={onMethodDisabled}
        />
      </div>
    );
  }

  return (
    <>
      {notice}
      <Tabs defaultValue="sign-in">
        <TabsList className="w-full">
          <TabsTrigger value="sign-in" className="flex-1">
            Sign In
          </TabsTrigger>
          <TabsTrigger value="sign-up" className="flex-1">
            Create Account
          </TabsTrigger>
        </TabsList>
        <TabsContent value="sign-in" className="rounded-lg border p-6 sm:p-8">
          <SignInForm
            onForgotPassword={() => setShowForgotPassword(true)}
            onMethodDisabled={onMethodDisabled}
            nextPath={nextPath}
          />
          {code && (
            <Button
              type="button"
              variant="outline"
              className="mt-3 w-full"
              onClick={() => setShowCode(true)}
            >
              Email me a sign-in code
            </Button>
          )}
        </TabsContent>
        <TabsContent value="sign-up" className="rounded-lg border p-6 sm:p-8">
          <SignUpForm nextPath={nextPath} onMethodDisabled={onMethodDisabled} />
        </TabsContent>
      </Tabs>
    </>
  );
}
