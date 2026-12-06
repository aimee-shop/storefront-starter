// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { watchStripeChallenge } from '@/lib/stripe-challenge';

describe('watchStripeChallenge', () => {
  it('removes the challenge frame and un-hides only what was hidden for it', () => {
    document.body.innerHTML = '<div aria-hidden="true" id="old"></div><main></main>';
    const drop = watchStripeChallenge();
    document.querySelector('main')?.setAttribute('aria-hidden', 'true');
    document.body.appendChild(document.createElement('iframe'));

    drop();

    expect(document.querySelector('iframe')).toBeNull();
    expect(document.querySelector('main')?.hasAttribute('aria-hidden')).toBe(false);
    expect(document.getElementById('old')?.getAttribute('aria-hidden')).toBe('true');
  });
});
