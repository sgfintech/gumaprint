// The rate book's SHAPE, with no storage under it.
//
// rateStore.ts reads and writes a JSON file, so it cannot be bundled into
// the Cloudflare Worker that answers Messenger. The Worker still has to
// turn rows out of Neon's `rate_book` table into a RateBook the quote
// engine understands, and that conversion is pure arithmetic over dates.
// So it lives here, and rateStore.ts re-exports it for every existing
// caller - nothing on the Node side had to change.

import type { Rate, RateBook } from './rateBook.js';

export type Cadence = 'weekly' | 'monthly' | 'on-change';

export interface StoredRate extends Rate {
  cadence: Cadence;
  /** ISO date this rate was last confirmed by the admin. */
  confirmedAt: string;
  unit?: string;   // "per large sheet", "per pc", "per sq in", "flat"...
  note?: string;
}

export const REVIEW_DAYS: Record<Cadence, number> = {
  weekly: 7, monthly: 30, 'on-change': 3650,
};

export const todayISO = (): string => new Date().toISOString().slice(0, 10);
export const daysBetweenISO = (a: string, b: string): number =>
  Math.floor((Date.parse(b) - Date.parse(a)) / 86400000);

/** Flat stored rates -> the RateBook the engine prices with.
 *
 *  Staleness is computed HERE rather than stored, so a rate goes stale by
 *  the passage of time without anyone running a job. That is the whole
 *  point of PP-002's freshness system: the quote warns you that the paper
 *  price is 34 days old, because nothing had to remember to mark it. */
export function ratesToBook(
  rates: Record<string, StoredRate>,
  asOfDate: string = todayISO(),
): RateBook {
  const book = { paperPerLarge: {} as Record<string, Rate> } as RateBook;
  for (const [key, r] of Object.entries(rates)) {
    const overdue = r.cadence !== 'on-change'
      && daysBetweenISO(r.confirmedAt, asOfDate) > REVIEW_DAYS[r.cadence];
    const rate: Rate = { value: r.value, asOf: r.confirmedAt, stale: r.stale || overdue, source: r.source };
    if (key.startsWith('paper:')) book.paperPerLarge[key.slice(6)] = rate;
    else (book as unknown as Record<string, Rate>)[key] = rate;
  }
  return book;
}
