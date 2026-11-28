// ADMIN RATE BOOK - the founder's weekly/monthly cost settings.
//
// "As admin of GumaPrint, I would manually set these fixed cost details,
// paper price per kind, per thickness, and other parameters. Once these
// are set, it becomes the basis for the auto quote wizard."
//
// Design rules:
//  1. The stored file is the SINGLE SOURCE OF TRUTH for every quote.
//  2. Every rate carries a REVIEW CADENCE (weekly / monthly / on-change)
//     so the console can tell the admin what is due today.
//  3. Every edit appends to an AUDIT TRAIL - old value, new value, when,
//     who, why. Prices are never silently overwritten; PP-003 (nothing
//     is ever lost) applies to the rate book too.
//  4. A rate past its review date is automatically treated as STALE, so
//     quotes warn without anyone remembering to flag it.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Rate, RateBook } from './rateBook.js';
import { DEFAULT_RATE_BOOK } from './rateBook.js';

// Shape and staleness live in rateShape.ts, which has no filesystem under
// it and so can be bundled into the Front Desk Worker. Re-exported here so
// every existing importer of rateStore keeps working unchanged.
export type { Cadence, StoredRate } from './rateShape.js';
import type { Cadence, StoredRate } from './rateShape.js';
import { ratesToBook, REVIEW_DAYS, todayISO, daysBetweenISO } from './rateShape.js';

export interface AuditEntry {
  at: string;        // ISO timestamp
  by: string;        // admin name
  key: string;       // e.g. "paper:Foldcoate 18 sand" or "gluingPerPc"
  from: number | null;
  to: number;
  reason?: string;
}

export interface RateStoreFile {
  version: 1;
  updatedAt: string;
  rates: Record<string, StoredRate>;   // flat keys, incl. "paper:<name>"
  audit: AuditEntry[];
}

export const DEFAULT_CADENCE: Record<string, Cadence> = {
  paper: 'weekly',            // supplier prices move fastest (PP-002)
  ctpPerPlate: 'monthly',
  offsetFirstPer1kPerColor: 'monthly',
  offsetSucceedingPer1kPerColor: 'monthly',
  diecutFirstPer1k: 'monthly',
  diecutSucceedingPer1k: 'monthly',
  diecutMinimum: 'monthly',
  lamMinimum: 'monthly',
  stampingMinimum: 'monthly',
  embossMinimum: 'monthly',
  allowanceLargeSheets: 'monthly',
  allowanceMaxQty: 'monthly',
  lamPlasticPerSqIn: 'monthly',
  gluingPerPc: 'monthly',
  bladeNewDie: 'monthly',
  stampingPerPc: 'monthly',
  stampingCliche: 'monthly',
  embossPerPc: 'monthly',
  embossDie: 'monthly',
  deliveryLalamove: 'monthly',
  damageRate: 'on-change',
  finishRoundTo: 'on-change',
  marginPct: 'on-change',
  quoteRoundStep: 'on-change',
};

const UNITS: Record<string, string> = {
  paper: 'per large sheet (43x31)',
  ctpPerPlate: 'per plate',
  offsetFirstPer1kPerColor: 'per color, first 1k running sheets',
  offsetSucceedingPer1kPerColor: 'per color, each succeeding 1k',
  diecutFirstPer1k: 'first 1k running sheets',
  diecutSucceedingPer1k: 'each succeeding 1k',
  diecutMinimum: 'minimum charge per job',
  lamMinimum: 'minimum lamination charge per job',
  stampingMinimum: 'minimum stamping charge per job',
  embossMinimum: 'minimum emboss charge per job',
  allowanceLargeSheets: 'spoilage allowance in LARGE sheets (qty up to allowanceMaxQty)',
  allowanceMaxQty: 'quantity up to which the standard allowance holds',
  lamPlasticPerSqIn: 'per sq inch of running bed',
  gluingPerPc: 'per finished piece',
  bladeNewDie: 'one-off per NEW cutting die',
  stampingPerPc: 'per finished piece',
  stampingCliche: 'one-off stamping die',
  embossPerPc: 'per finished piece',
  embossDie: 'one-off emboss die',
  deliveryLalamove: 'flat per job',
  damageRate: 'fraction of yield lost',
  finishRoundTo: 'round finish count to nearest',
  marginPct: 'markup on cost (0.5 = 50%)',
  quoteRoundStep: 'round quote up to nearest',
};

const DAYS = REVIEW_DAYS;

const today = todayISO;
const daysBetween = daysBetweenISO;

/** Seed a store file from the code defaults (first run). */
export function seedStore(book: RateBook = DEFAULT_RATE_BOOK): RateStoreFile {
  const rates: Record<string, StoredRate> = {};
  for (const [name, rate] of Object.entries(book.paperPerLarge)) {
    rates[`paper:${name}`] = {
      ...rate, cadence: 'weekly', confirmedAt: normalizeDate(rate.asOf),
      unit: UNITS.paper,
    };
  }
  for (const [key, value] of Object.entries(book)) {
    if (key === 'paperPerLarge') continue;
    const rate = value as Rate;
    rates[key] = {
      ...rate,
      cadence: DEFAULT_CADENCE[key] ?? 'monthly',
      confirmedAt: normalizeDate(rate.asOf),
      unit: UNITS[key],
    };
  }
  return { version: 1, updatedAt: new Date().toISOString(), rates, audit: [] };
}

/** "~2023" and other loose stamps become a concrete (old) date. */
function normalizeDate(asOf: string): string {
  const m = asOf.match(/\d{4}-\d{2}-\d{2}/);
  if (m) return m[0];
  const y = asOf.match(/(20\d{2})/);
  return y ? `${y[1]}-01-01` : '2000-01-01';
}

export function loadStore(path: string): RateStoreFile {
  if (!existsSync(path)) return seedStore();
  return JSON.parse(readFileSync(path, 'utf8')) as RateStoreFile;
}

export function saveStore(path: string, store: RateStoreFile): void {
  mkdirSync(dirname(path), { recursive: true });
  store.updatedAt = new Date().toISOString();
  writeFileSync(path, JSON.stringify(store, null, 2));
}

export interface DueItem { key: string; cadence: Cadence; ageDays: number; dueInDays: number; value: number }

/** What the admin must reconfirm today (and what is coming up). */
export function reviewDue(store: RateStoreFile, asOfDate = today()): DueItem[] {
  return Object.entries(store.rates)
    .map(([key, r]) => {
      const ageDays = daysBetween(r.confirmedAt, asOfDate);
      return { key, cadence: r.cadence, ageDays, dueInDays: DAYS[r.cadence] - ageDays, value: r.value };
    })
    .filter((d) => d.cadence !== 'on-change')
    .sort((a, b) => a.dueInDays - b.dueInDays);
}

/** Admin sets a rate. Records the audit entry and re-confirms the date. */
export function setRate(
  store: RateStoreFile,
  key: string,
  value: number,
  by: string,
  reason?: string,
  cadence?: Cadence,
): RateStoreFile {
  const prev = store.rates[key];
  store.audit.push({
    at: new Date().toISOString(), by, key,
    from: prev ? prev.value : null, to: value, reason,
  });
  store.rates[key] = {
    value,
    asOf: today(),
    stale: false,
    source: `admin:${by}${reason ? ` (${reason})` : ''}`,
    cadence: cadence ?? prev?.cadence ?? (key.startsWith('paper:') ? 'weekly' : 'monthly'),
    confirmedAt: today(),
    unit: prev?.unit ?? (key.startsWith('paper:') ? UNITS.paper : UNITS[key]),
    note: prev?.note,
  };
  return store;
}

/** Add or replace a paper stock (kind + thickness = the key the admin types). */
export function setPaper(
  store: RateStoreFile, name: string, pricePerLarge: number, by: string, reason?: string,
): RateStoreFile {
  return setRate(store, `paper:${name}`, pricePerLarge, by, reason, 'weekly');
}

export function removeRate(store: RateStoreFile, key: string, by: string): RateStoreFile {
  const prev = store.rates[key];
  if (prev) {
    store.audit.push({ at: new Date().toISOString(), by, key, from: prev.value, to: NaN, reason: 'removed' });
    delete store.rates[key];
  }
  return store;
}

/** Build the engine's RateBook from the admin store. Anything past its
 *  review cadence comes back STALE, so quotes warn automatically. */
export function toRateBook(store: RateStoreFile, asOfDate = today()): RateBook {
  return ratesToBook(store.rates, asOfDate);
}
