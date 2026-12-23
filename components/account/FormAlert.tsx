'use client';

import type { ReactNode } from 'react';

/** Form-level error alert shown above auth form fields. */
export function FormAlert({
  message,
  children,
}: {
  message: string | null;
  /** Shown after the message, for example a button that resolves it. */
  children?: ReactNode;
}) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
    >
      {message}
      {children}
    </div>
  );
}
