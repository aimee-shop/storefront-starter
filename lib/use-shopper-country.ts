import { useSyncExternalStore } from 'react';
import { resolveDerivedCountryCode } from '@/lib/market-context';
import { useMarketPreferenceStore } from '@/stores/market-preference-store';

// Sample the browser country after React hydration, without waiting for
// persisted market preferences. There is no country subscription to set up.
const subscribe = () => () => {};
const getServerCountry = () => undefined;

export function useShopperCountry(): string | null | undefined {
  const preferredCountry = useMarketPreferenceStore((s) => s.countryCode);
  const browserCountry = useSyncExternalStore(subscribe, resolveDerivedCountryCode, getServerCountry);
  return browserCountry === undefined ? undefined : preferredCountry ?? browserCountry;
}
