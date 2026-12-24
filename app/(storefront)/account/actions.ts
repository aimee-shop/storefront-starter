'use server';

import { shopperSdk } from '@/lib/shopper-sdk';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  AimeeError,
  ApiError,
  AuthenticationError,
  ValidationError,
  isAccountNotActivatedError,
  isAuthMethodDisabledError,
  isInvalidSignInCodeError,
} from '@aimee.shop/sdk';
import type { ZodError } from 'zod';
import {
  CUSTOMER_REFRESH_COOKIE,
  CUSTOMER_TOKEN_COOKIE,
  clearSessionCookies,
  setSessionCookies,
} from '@/lib/customer-auth';
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInCodeSchema,
  signInSchema,
  signUpSchema,
  type ForgotPasswordValues,
  type ResetPasswordValues,
  type SignInCodeValues,
  type SignInValues,
  type SignUpValues,
} from '@/lib/validations/auth';
import type { AuthResult } from '@/lib/auth-form';
import { safeAccountReturnPath } from '@/lib/account-return-path';
import { expireTagNow } from '@/lib/expire-tag';
import { SIGN_IN_METHODS_TAG } from '@/lib/sign-in-methods';
import { RESET_LINK_COOKIE, RESET_PASSWORD_PATH } from '@/lib/reset-link';

const GENERIC_ERROR = 'Something went wrong. Please try again.';
const TOO_MANY_ATTEMPTS = 'Too many attempts. Wait a few minutes and try again.';
const INVALID_CODE =
  'That code is wrong or has expired. Try again, or send a new code.';
const RESET_LINK_EXPIRED_PATH = `${RESET_PASSWORD_PATH}?expired=1`;

/**
 * 4xx is the account-enumeration control. 429 does not reveal whether an
 * account exists, so it surfaces like 5xx and network failures.
 */
function isEnumerationClientError(error: unknown): boolean {
  return (
    error instanceof AimeeError &&
    error.statusCode >= 400 &&
    error.statusCode < 500 &&
    error.statusCode !== 429
  );
}

/**
 * The setting changed after the page was rendered: drop the cached methods so
 * this response renders the forms that are allowed now.
 */
function methodDisabled(): AuthResult {
  expireTagNow(SIGN_IN_METHODS_TAG);
  revalidatePath('/account');
  revalidatePath('/checkout');
  return { ok: false, methodDisabled: true };
}

function zodFieldErrors(error: ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === 'string' && !(field in fieldErrors)) {
      fieldErrors[field] = issue.message;
    }
  }
  return fieldErrors;
}

export async function loginAction(
  input: SignInValues,
  nextPath?: string | null,
): Promise<AuthResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: zodFieldErrors(parsed.error) };
  }

  try {
    const { accessToken, refreshToken } = await (await shopperSdk()).storefront.auth.login(parsed.data);
    setSessionCookies(await cookies(), accessToken, refreshToken);
  } catch (error) {
    if (isAuthMethodDisabledError(error)) return methodDisabled();
    // Guest checkout, import, or an account from before shoppers had their own login.
    if (isAccountNotActivatedError(error)) {
      return {
        ok: false,
        formError: 'Set a password to sign in to this account. We will email you a link.',
        needsPassword: true,
      };
    }
    if (error instanceof AuthenticationError) {
      return { ok: false, formError: 'Invalid email or password.' };
    }
    return { ok: false, formError: GENERIC_ERROR };
  }

  return finishAuth(nextPath);
}

export async function registerAction(
  input: SignUpValues,
  nextPath?: string | null,
): Promise<AuthResult> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: zodFieldErrors(parsed.error) };
  }

  const { email, password, firstName, lastName } = parsed.data;
  try {
    const registered = await (await shopperSdk()).storefront.auth.register({
      email,
      password,
      firstName: firstName || undefined,
      lastName: lastName || undefined,
    });
    setSessionCookies(
      await cookies(),
      registered.accessToken,
      registered.refreshToken
    );
  } catch (error) {
    if (isAuthMethodDisabledError(error)) return methodDisabled();
    if (error instanceof ValidationError) {
      return {
        ok: false,
        formError:
          'Could not create your account. An account with this email may already exist, or the password does not meet requirements.',
      };
    }
    return { ok: false, formError: GENERIC_ERROR };
  }

  return finishAuth(nextPath);
}

export async function requestSignInCodeAction(
  input: ForgotPasswordValues
): Promise<AuthResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: zodFieldErrors(parsed.error) };
  }

  // The platform answers the same whether or not the account exists.
  try {
    await (await shopperSdk()).storefront.auth.requestSignInCode(parsed.data);
  } catch (error) {
    if (isAuthMethodDisabledError(error)) return methodDisabled();
    if (error instanceof AimeeError && error.statusCode === 429) {
      return { ok: false, formError: TOO_MANY_ATTEMPTS };
    }
    return { ok: false, formError: GENERIC_ERROR };
  }

  return { ok: true };
}

export async function verifySignInCodeAction(
  input: SignInCodeValues,
  nextPath?: string | null,
): Promise<AuthResult> {
  const parsed = signInCodeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: zodFieldErrors(parsed.error) };
  }

  try {
    const { accessToken, refreshToken } = await (await shopperSdk()).storefront.auth.verifySignInCode(parsed.data);
    setSessionCookies(await cookies(), accessToken, refreshToken);
  } catch (error) {
    if (isAuthMethodDisabledError(error)) return methodDisabled();
    if (isInvalidSignInCodeError(error)) {
      return { ok: false, formError: INVALID_CODE };
    }
    if (error instanceof AimeeError && error.statusCode === 429) {
      return { ok: false, formError: TOO_MANY_ATTEMPTS };
    }
    return { ok: false, formError: GENERIC_ERROR };
  }

  return finishAuth(nextPath);
}

function finishAuth(nextPath?: string | null): AuthResult {
  revalidatePath('/account');
  revalidatePath('/checkout');
  const next = safeAccountReturnPath(nextPath);
  if (next) {
    revalidatePath(next);
    redirect(next);
  }
  return { ok: true };
}

export async function logoutAction(): Promise<void> {
  const store = await cookies();
  const accessToken = store.get(CUSTOMER_TOKEN_COOKIE)?.value;
  const refreshToken = store.get(CUSTOMER_REFRESH_COOKIE)?.value;

  if (accessToken) {
    try {
      // With the refresh token only this session is revoked, not every device.
      await (await shopperSdk()).storefront
        .withCustomer(accessToken)
        .auth.logout(refreshToken ? { refreshToken } : {});
    } catch (error) {
      // Best-effort server-side revocation; local sign-out proceeds regardless.
      // An already-invalid session is expected; anything else is worth a log line.
      if (!(error instanceof AuthenticationError)) {
        console.error('Customer logout revocation failed', error);
      }
    }
  }

  clearSessionCookies(store);
  revalidatePath('/account');
  revalidatePath('/checkout');
}

export async function forgotPasswordAction(
  input: ForgotPasswordValues
): Promise<AuthResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: zodFieldErrors(parsed.error) };
  }

  try {
    await (await shopperSdk()).storefront.auth.forgotPassword(parsed.data.email);
  } catch (error) {
    if (isAuthMethodDisabledError(error)) return methodDisabled();
    // 4xx stays indistinguishable from success so the response does not
    // reveal whether an account exists. Outages return a generic error.
    if (!isEnumerationClientError(error)) {
      return { ok: false, formError: GENERIC_ERROR };
    }
  }

  return { ok: true };
}

/**
 * Sets a new password with the reset link token from the cookie the start
 * route set. A link that no longer works drops the cookie, so the page offers
 * a new link. After a weak password the link still works.
 */
export async function resetPasswordAction(
  input: ResetPasswordValues
): Promise<AuthResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: zodFieldErrors(parsed.error) };
  }

  const store = await cookies();
  const token = store.get(RESET_LINK_COOKIE)?.value;
  if (!token) return redirect(RESET_LINK_EXPIRED_PATH);

  try {
    await (await shopperSdk()).storefront.auth.resetPassword({ token, newPassword: parsed.data.newPassword });
  } catch (error) {
    if (isAuthMethodDisabledError(error)) return methodDisabled();
    if (error instanceof ApiError && error.statusCode === 410) {
      store.delete({ name: RESET_LINK_COOKIE, path: RESET_PASSWORD_PATH });
      return redirect(RESET_LINK_EXPIRED_PATH);
    }
    if (error instanceof ValidationError) {
      return {
        ok: false,
        fieldErrors: {
          newPassword: 'That password does not meet the requirements. Choose a different one.',
        },
      };
    }
    return { ok: false, formError: GENERIC_ERROR };
  }

  store.delete({ name: RESET_LINK_COOKIE, path: RESET_PASSWORD_PATH });
  // The reset ended every session of this shopper, this browser's included.
  clearSessionCookies(store);
  redirect('/account?reset=1');
}
