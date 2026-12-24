// A host-only cookie. The browser SDK sends the same credential as server
// shopper calls, including when checkout is on a different API origin.
export const STAFF_COOKIE = '__Host-aimee-staff';
export const STAFF_HEADER = 'X-Aimee-Staff-Pass';

export function staffHeaders(cookies: string | null): Record<string, string> {
  const prefix = STAFF_COOKIE + '=';
  const value = cookies?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(prefix))?.slice(prefix.length);
  return value ? { [STAFF_HEADER]: value } : {};
}
