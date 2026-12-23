/**
 * Request header carrying the raw `/cart/add` path and query from middleware to
 * the confirmation page. The SDK codec parses only the raw request target, not
 * a reserialized searchParams object. Middleware strips any inbound copy.
 */
export const CART_INTENT_TARGET_HEADER = 'x-aimee-cart-intent-target';
