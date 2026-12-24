import { AimeeSDK } from '@aimee.shop/sdk';
import { config } from './config';

// Shared public catalog and CMS reads only. For shopper calls use shopperSdk().
export const sdk = new AimeeSDK({
  apiKey: config.apiKey,
  coreApiUrl: config.coreApiUrl,
  storeId: config.storeId,
  debug: config.isDev,
});
