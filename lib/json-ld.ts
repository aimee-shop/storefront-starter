/**
 * JSON for a `<script type="application/ld+json">` body. "<" is escaped so no
 * value can close the script element.
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}
