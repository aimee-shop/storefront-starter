# Cart deep links and add-to-cart CTAs

The starter supports two ways to add to a cart from outside the product page:

- Cart deep links: `/cart/add?items=<variantId>:<qty>,...&discount=<code>&to=cart|checkout`,
  built with `buildCartDeepLink` from `@aimee.shop/sdk/storefront`. UTM parameters
  are allowed and become campaign context.
- CMS CTA blocks with the `add_to_cart` action, rendered through the
  `ctaAddToCart` host slot of `@aimee.shop/blocks`.

Both run the SDK `runCartIntent` on the server. Neither is gated: every store gets
them.

## Route: `/cart/add`

- `middleware.ts` copies the raw path and query, as sent, into the
  `x-aimee-cart-intent-target` request header and sets
  `X-Robots-Tag: noindex, nofollow`. Any inbound copy of that header is dropped
  on every route. Keep this if you rewrite the middleware: the page must parse the
  link the shopper clicked, not a re-serialized query.
- `app/(storefront)/cart/add/page.tsx` parses the link and shows a confirmation.
  GET and HEAD (including prefetch, link previews and crawlers) only read: no cart
  is created or changed and no analytics event fires. The page is `noindex` with no
  canonical. Line labels are a display-only read; eligibility is checked again on
  submit.
- The Add button calls the `submitCartIntent` server action
  (`app/(storefront)/cart/add/actions.ts`). It is a same-origin POST; Next.js
  refuses server actions whose Origin does not match the host. The action parses the
  raw link again and never trusts the page's copy.
- The button is locked while the request is in flight and the client never retries
  on its own. If the response is lost, the store refreshes the known cart and sends
  the shopper to `/cart` to review it.
- Destination: `to=checkout` goes to `/checkout` only when every line and the
  discount succeeded. Any partial result lands on `/cart` with a notice naming each
  skipped line and a refused discount. When nothing was added, the confirmation
  stays on screen with the reasons and the button is usable again.

## Which cart is used

`lib/cart-intent/server.ts` picks the cart before calling the runner:

- Guest: the browser's guest cart, or a new one in the shopper's market.
- Signed in with a guest cart in the browser: the guest cart is claimed onto the
  account first, so its lines and codes are kept, then the intent runs on the
  account cart with the customer token. A refused claim stops the intent; it is
  never retried as a guest.
- Signed out with an account cart in the browser: that cart is not touched; the
  intent runs as a guest.
- Market: the region picker market, else the market serving the shopper's country
  (picker, then geo cookie), else the store default market. The link never carries a
  market or currency. A cart in another market is kept unchanged and the shopper is
  asked to change region.

Account-owned carts are read and changed through server actions
(`app/(storefront)/cart/customer-cart-actions.ts`), because the customer token is an
httpOnly cookie. Guest carts use the browser publishable key.

## Host slot: `ctaAddToCart`

`components/blocks/BlockPage.tsx` passes `CtaAddToCartButton` as `ctaAddToCart` to
`BlockRenderer`. The blocks library hands the slot to nested containers, columns and
sections, so a cart CTA works at any depth. Without the slot, a cart CTA renders
nothing. The button is a native `<button>` (keyboard and screen reader friendly),
announces its result in a polite live region, and links to the product when a
subscription plan is required.

The admin block preview (`/aimee/block-preview/v1`) renders only `custom:` block
types and passes no slot, so previews never write to a cart. The starter has no
draft-mode content route.

## Analytics hook: `onCartAdd`

`lib/cart-analytics.ts` emits one `CartAddEvent` per confirmed intent:

```ts
import { onCartAdd } from '@/lib/cart-analytics';

const unsubscribe = onCartAdd((event) => {
  // event.source: 'link' | 'cta'
  // event.lines: only the lines this intent added, with the added quantity
  // event.campaign: UTM context, present only with analytics consent
});
```

- No event when nothing was added, or when the outcome is unknown before any add.
- Campaign context is kept (session storage, tied to the cart) and reported only when
  the `aimee_consent_categories` cookie grants `analytics`. `readCartCampaign(cartId)`
  returns it for later cart and checkout events and stops returning it once consent
  is withdrawn.
- The starter ships no analytics vendor; register your listener once on the client.
