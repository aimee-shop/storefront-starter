/**
 * Stripe.js mounts the 3DS challenge as an iframe on document.body, outside
 * React. If the shopper leaves the payment step while the challenge is open
 * (browser Back), the iframe stays over the next page and blocks it, and
 * Stripe.js has no API to cancel it. Track the body's frames before
 * confirmCardPayment starts and remove the ones added since. Stripe.js also
 * sets aria-hidden on the rest of the page while the challenge is open, so
 * restore that too.
 */
function bodyFrames(): Element[] {
  return Array.from(document.body.children).filter(
    (el) => el.tagName === 'IFRAME' || el.querySelector('iframe') !== null
  );
}

function hiddenElements(): Element[] {
  return Array.from(document.body.children).filter((el) =>
    el.hasAttribute('aria-hidden')
  );
}

/** Call before confirmCardPayment. Returns a function that removes the challenge frames added since and un-hides the page. */
export function watchStripeChallenge(): () => void {
  const before = new Set(bodyFrames());
  const hiddenBefore = new Set(hiddenElements());
  return () => {
    for (const el of bodyFrames()) {
      if (!before.has(el)) el.remove();
    }
    for (const el of hiddenElements()) {
      if (!hiddenBefore.has(el)) el.removeAttribute('aria-hidden');
    }
  };
}
