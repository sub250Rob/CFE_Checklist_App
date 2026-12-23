import type { SheetsClient } from './sheetsClient';
import { SheetsError } from './sheetsClient';

/** Stands where the real Google client goes in build step 8. Without a Log Sheet, nothing calls it. */
export const notConnected: SheetsClient = {
  read: () => Promise.reject(new SheetsError('sign_in')),
  append: () => Promise.reject(new SheetsError('sign_in')),
};
