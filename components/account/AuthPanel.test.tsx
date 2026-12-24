import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/app/(storefront)/account/actions', () => ({}));

import { AuthPanel } from './AuthPanel';

describe('AuthPanel', () => {
  it('[SHLOG-29] shows the forms of the allowed sign-in methods', () => {
    const { rerender } = render(<AuthPanel methods={['password']} />);
    expect(screen.getByRole('tab', { name: 'Create Account' })).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Email me a sign-in code' })).toBeNull();

    rerender(<AuthPanel methods={['password', 'code']} />);
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Email me a sign-in code' })).toBeTruthy();

    rerender(<AuthPanel methods={['code']} />);
    expect(screen.getByRole('button', { name: 'Send Code' })).toBeTruthy();
    expect(screen.queryByLabelText('Password')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Create Account' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Forgot password?' })).toBeNull();
  });
});
