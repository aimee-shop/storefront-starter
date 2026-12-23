/**
 * The token of an emailed password reset link, held in a cookie between the
 * start route and the reset form. The token is never in the address of a page
 * that loads scripts, in page data or in a log.
 *
 * Edge-safe: middleware.ts imports the start path.
 */
export const RESET_PASSWORD_PATH = '/account/reset-password';
/** The path core-api puts in the emailed link. */
export const RESET_LINK_START_PATH = `${RESET_PASSWORD_PATH}/start`;
export const RESET_LINK_COOKIE = 'aimee_reset_link';

export const RESET_LINK_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV !== 'development',
  // Not strict: the shopper arrives from their mail site, and a strict cookie
  // is not sent on the redirect that follows.
  sameSite: 'lax' as const,
  path: RESET_PASSWORD_PATH,
  // Opening the link again sets it again while the link is valid.
  maxAge: 15 * 60,
};
