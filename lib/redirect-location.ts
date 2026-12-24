/**
 * Location header value for a redirect target. Non-ASCII and spaces get
 * encoded, escapes already in the stored target stay as they are. `query`
 * (without "?") is appended to any query the target carries.
 */
export function redirectLocation(toLocation: string, query: string): string {
  const location = encodeURI(toLocation).replace(/%25([0-9A-Fa-f]{2})/g, '%$1');
  if (!query) return location;
  return `${location}${location.includes('?') ? '&' : '?'}${query}`;
}
