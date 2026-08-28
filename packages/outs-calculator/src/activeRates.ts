// Bridge: the admin's stored rate book becomes every quote's basis.
// Looked up once per process; set GUMAPRINT_RATES to point elsewhere.

import { existsSync } from 'node:fs';
import { loadStore, toRateBook } from './rateStore.js';
import type { RateBook } from './rateBook.js';

let cached: RateBook | null | undefined;

export function adminRateBook(path = process.env.GUMAPRINT_RATES ?? 'data/rates.json'): RateBook | null {
  if (cached !== undefined) return cached;
  cached = existsSync(path) ? toRateBook(loadStore(path)) : null;
  return cached;
}

/** Test/CLI helper - forget the cache after the admin edits rates. */
export function refreshAdminRates(): void { cached = undefined; }
