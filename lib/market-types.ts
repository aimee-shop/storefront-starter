/** Shared market option shape for server loaders and client region picker. */
export interface StorefrontMarketOption {
  id: string;
  name: string;
  code: string;
  defaultCurrency: string;
  /** ISO 3166-1 alpha-2 countries the market serves. */
  countries: string[];
  /** First enabled market by store sort order: the market a cart gets with no hint. */
  isStoreDefault: boolean;
}
