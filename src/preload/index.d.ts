import type { RevSyncApi } from './index';

declare global {
  interface Window {
    revsync: RevSyncApi;
  }
}
