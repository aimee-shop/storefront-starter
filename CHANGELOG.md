# Changelog

## Unreleased

- Account and checkout sign-in show the forms the organization allows: password, emailed code, or both (`components/account/AuthPanel.tsx`). Staff change the setting in admin with no storefront deploy. Needs `@aimee.shop/sdk` 0.79.0.

## 0.3.1

- Checkout: a cart with no shipping asks for email, country and postal code instead of a full billing address (`components/checkout/DigitalBillingForm.tsx`). A state or province field appears only when the postal code fits more than one. The card form does not ask for the postal code again. Needs a Core API and `@aimee.shop/sdk` that accept a billing address without name, street and city.
- Order pages leave out the address lines an order does not have.
- Next.js 16.5.3.

## 0.3.0

- Maintenance mode: while it is on in admin, every page returns 503 with the published maintenance page, or the store's message when there is none. The check runs before cached pages are served and is repeated every 30 seconds. Staff open the site from admin with an eight-hour pass (`app/api/staff-view/route.ts`, `lib/store-availability.ts`, `pages/maintenance-view.tsx`).
- Search: products, categories, blog posts and CMS pages marked "Hide from search engines" send a noindex tag, and the sitemap leaves them out. The sitemap is built by `buildSitemap` from `@aimee.shop/sdk/storefront`; a CMS page route is listed only when its entry is published.
- Search: a CMS entry's canonical URL set in admin is used on its page.
- Redirects set in admin apply to addresses with no page. A saved 301 is sent as 308 and a saved 302 as 307.
- `/llms.txt` serves the published file unchanged; the Theme Presets section is gone.
- The not-found page inside the storefront shows one header and footer instead of two.

## 0.2.1

- Server requests for a shopper (cart, checkout, account, reviews) go through `lib/shopper-sdk.ts`. It uses `AIMEE_API_KEY` and passes the visitor's IP address, so rate limits count each shopper and not the whole site. Needs `@aimee.shop/sdk` 0.76.0. The address is known on Vercel only; behind Cloudflare or on another host the per-address limit does not apply.
- Checkout: the checkout session token is kept in localStorage (`lib/checkout-token-store.ts`), so checkout keeps working when it is open in two tabs. It is cleared when the order completes and on sign-out.

## 0.2.0

- Checkout: when `session.requiresShipping` is false (every cart line is digital) the shopper enters contact details and a billing address, then pays. The shipping step, the rates call and the shipping rows in the cart and order summaries are left out. Needs a Core API that returns `requiresShipping` on the checkout session.
- Checkout: the prepare-payment and complete server actions read the checkout session with the shopper's own token before they use the secret key.
- JSON-LD is written with `<` escaped.
- Account: passwords are reset from the link in the email.
- Custom blocks: register storefront components for `custom:` types in `components/blocks/custom-blocks.ts`; `StorefrontBlockRenderer` renders through that map.
- Admin block preview: read-only route `/aimee/block-preview/v1` renders a registered custom block with the store theme and sample content sent by admin, through `BlockPreviewFrame` from `@aimee.shop/blocks`. `GET /aimee/block-preview/v1/status` tells admin which admin origins and `custom:` types this storefront supports. Allowed admin origins come from `NEXT_PUBLIC_CORE_API_URL`.
- Routes moved into the `app/(storefront)` group; header, footer and app scripts live in `components/layout/StorefrontShell.tsx`, and the root layout carries only the document and theme. Merge upstream with rename detection.
- next.config.ts: ship `images.remotePatterns` for the Aimee asset CDN (assets.aimee.shop) so platform media renders with zero config. Other image origins go in `NEXT_PUBLIC_IMAGE_ORIGINS`.
- Checkout: country is a native select and US/CA state is a select; the shipping payload sends ISO-2 `country`/`state` plus `countryName`/`stateName` (lib/address-codes.ts).
- Blocks: product ids for product_card / product_grid are collected with `collectBlockProductIds` from `@aimee.shop/blocks`, so products nested in columns/container blocks resolve.
- Removed the dead `StorefrontMarketOption` re-export from lib/store-markets.ts.
