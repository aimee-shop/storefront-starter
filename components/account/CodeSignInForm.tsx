'use client';

import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  requestSignInCodeAction,
  verifySignInCodeAction,
} from '@/app/(storefront)/account/actions';
import {
  forgotPasswordSchema,
  signInCodeSchema,
  type ForgotPasswordValues,
  type SignInCodeValues,
} from '@/lib/validations/auth';
import { applyAuthResult } from '@/lib/auth-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { FormAlert } from './FormAlert';

interface CodeSignInProps {
  onMethodDisabled: () => void;
  nextPath?: string | null;
}

/** Sign in with an emailed code: ask for the email, then for the code. */
export function CodeSignInForm({ onMethodDisabled, nextPath }: CodeSignInProps) {
  const [email, setEmail] = useState<string | null>(null);

  if (email === null) {
    return <CodeRequestForm onSent={setEmail} onMethodDisabled={onMethodDisabled} />;
  }
  return (
    <CodeEntryForm
      email={email}
      nextPath={nextPath}
      onChangeEmail={() => setEmail(null)}
      onMethodDisabled={onMethodDisabled}
    />
  );
}

function CodeRequestForm({
  onSent,
  onMethodDisabled,
}: {
  onSent: (email: string) => void;
  onMethodDisabled: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      const result = await requestSignInCodeAction(values);
      if (result.ok) return onSent(values.email);
      if (result.methodDisabled) return onMethodDisabled();
      applyAuthResult(result, form.setError, setFormError);
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <FormAlert message={formError} />
        <p className="text-sm text-muted-foreground">
          Enter your email and we&apos;ll send you a 6-digit sign-in code.
        </p>
        <Field>
          <FieldLabel htmlFor="code-email">Email</FieldLabel>
          <Input
            id="code-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={!!form.formState.errors.email}
            {...form.register('email')}
          />
          <FieldError errors={[form.formState.errors.email]} />
        </Field>
        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending ? 'Sending...' : 'Send Code'}
        </Button>
      </FieldGroup>
    </form>
  );
}

function CodeEntryForm({
  email,
  nextPath,
  onChangeEmail,
  onMethodDisabled,
}: CodeSignInProps & { email: string; onChangeEmail: () => void }) {
  const [isPending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const form = useForm<SignInCodeValues>({
    resolver: zodResolver(signInCodeSchema),
    defaultValues: { email, code: '' },
  });

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      const result = await verifySignInCodeAction(values, nextPath);
      if (result?.ok === false && result.methodDisabled) return onMethodDisabled();
      applyAuthResult(result, form.setError, setFormError);
    });
  });

  const resend = () => {
    setFormError(null);
    setResent(false);
    startTransition(async () => {
      const result = await requestSignInCodeAction({ email });
      if (result.ok) {
        form.reset({ email, code: '' });
        setResent(true);
        return;
      }
      if (result.methodDisabled) return onMethodDisabled();
      applyAuthResult(result, form.setError, setFormError);
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <FormAlert message={formError} />
        <p role="status" className="text-sm text-muted-foreground">
          {resent ? 'We sent a new code. ' : ''}
          If {email} can sign in, we sent it a 6-digit code. The code works once
          and expires after 10 minutes.
        </p>
        <Field>
          <FieldLabel htmlFor="code-digits">Sign-in code</FieldLabel>
          <Input
            id="code-digits"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            aria-invalid={!!form.formState.errors.code}
            {...form.register('code')}
          />
          <FieldError errors={[form.formState.errors.code]} />
        </Field>
        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending ? 'Please wait...' : 'Sign In'}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={isPending}
          onClick={resend}
        >
          Send a new code
        </Button>
        <Button type="button" variant="ghost" className="w-full" onClick={onChangeEmail}>
          Use a different email
        </Button>
      </FieldGroup>
    </form>
  );
}
