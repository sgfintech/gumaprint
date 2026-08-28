// Library access: the 121-job knowledge base mined from the D2C archive.
// Used for (a) instant indicative answers ("how much for a pastry box?"),
// (b) the anomaly guard - a fresh engine quote is compared to historical
// comparables, and a big deviation gets flagged before it reaches a
// client (PP-002's fat-finger protection).

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface LibraryJob {
  source: string;
  client?: string | null;
  product?: string | null;
  size_as_written?: string | null;
  material?: string | null;
  finish?: string | null;
  qty?: number | string | null;
  price?: string | null;         // quotes: "8.00 per pc"
  price_per_pc?: number | null;  // workbook blocks
  paper_price_per_large?: number | null;
  net_profit?: number | null;
  total?: string | null;
}

export interface Library {
  jobs: LibraryJob[];
  beds: string[];
  materials: { name: string; price_per_large?: number; stale?: boolean }[];
  layouts: unknown[];
  process_rates: Record<string, unknown>;
}

const HERE = dirname(fileURLToPath(import.meta.url));
const CANDIDATE_PATHS = [
  join(HERE, '../../../docs/library.json'), // device: packages/outs-calculator/src -> docs/
  join(HERE, '../../../library.json'),      // container layout
  join(HERE, '../../docs/library.json'),
  join(HERE, '../../library.json'),
];

export function loadLibrary(path?: string): Library {
  const p = path ?? CANDIDATE_PATHS.find((c) => existsSync(c));
  if (!p) throw new Error('library.json not found; pass an explicit path');
  return JSON.parse(readFileSync(p, 'utf8')) as Library;
}

const num = (v: unknown): number | null => {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const m = v.replace(/,/g, '').match(/[\d.]+/);
    return m ? Number(m[0]) : null;
  }
  return null;
};

/** Effective price per piece of a library job, whichever field holds it. */
export function jobPricePerPc(j: LibraryJob): number | null {
  if (typeof j.price_per_pc === 'number') return j.price_per_pc;
  return num(j.price);
}

/** Find historical comparables by keyword and/or quantity proximity. */
export function findSimilar(
  lib: Library,
  keyword: string,
  qty?: number,
  limit = 8,
): LibraryJob[] {
  const kw = keyword.toLowerCase();
  const scored = lib.jobs
    .filter((j) => jobPricePerPc(j) != null)
    .map((j) => {
      const hay = `${j.product ?? ''} ${j.size_as_written ?? ''} ${j.client ?? ''}`.toLowerCase();
      let score = 0;
      for (const word of kw.split(/\s+/)) if (word && hay.includes(word)) score += 2;
      if (qty != null) {
        const jq = num(j.qty);
        if (jq != null) score += 1 / (1 + Math.abs(Math.log10(Math.max(jq, 1) / Math.max(qty, 1))));
      }
      return { j, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.j);
}

/** "10 x 10 x 5" / "10x10x5" / "10X10X5 " all key the same job size, so an
 *  incoming inquiry can be matched against what he actually charged for
 *  that exact box. */
export function sizeKey(size?: string | null): string | null {
  if (!size) return null;
  const k = size.toLowerCase().replace(/[\s"]|inches?|in\b|cm\b/g, '').replace(/[×*]/g, 'x');
  return /^\d/.test(k) ? k : null;
}

export interface AnomalyBand {
  comparables: number;
  minPricePerPc: number;
  maxPricePerPc: number;
  verdict: 'in-band' | 'below-band' | 'above-band' | 'no-data';
  /** 'exact-size' = compared against the SAME box at a nearby quantity
   *  (tight, trustworthy). 'keyword' = the loose product-family band. */
  basis: 'exact-size' | 'keyword';
  note?: string;
}

/** PP-002 anomaly guard: does an engine quote sit inside the band of
 *  historical prices for similar work? Outside the band is not "wrong" -
 *  it is "look twice before sending". */
export function anomalyCheck(
  lib: Library,
  keyword: string,
  qty: number,
  quotedPricePerPc: number,
  size?: string | null,
): AnomalyBand {
  // Tightest evidence first: the SAME size he has actually priced before,
  // at the nearest quantity tiers. The keyword band alone is far too wide
  // (P1-P75 covers every box he ever made) to catch a real mispricing.
  const key = sizeKey(size);
  if (key) {
    const exact = lib.jobs
      .filter((j) => sizeKey(j.size_as_written) === key && jobPricePerPc(j) != null)
      .map((j) => ({ p: jobPricePerPc(j)!, q: typeof j.qty === 'number' ? j.qty : Number(String(j.qty ?? '').replace(/[^\d.]/g, '')) }))
      .filter((x) => Number.isFinite(x.q) && x.q > 0)
      .sort((a, b) => a.q - b.q);

    if (exact.length) {
      // A price ladder is STEEP - P55 at 1k down to P28 at 10k for the
      // same box. Lumping the tiers together makes a band so wide it
      // approves everything, so compare at the QUANTITY ASKED: exact tier
      // if he has one, otherwise interpolate between the tiers that
      // bracket it, otherwise fall back to the nearest tier.
      const hit = exact.find((x) => x.q === qty);
      let expected: number, tol: number, note: string;
      if (hit) {
        expected = hit.p; tol = 0.25;
        note = `same size (${size}) at exactly ${qty.toLocaleString()} pcs — you charged ${hit.p}`;
      } else {
        const lo = [...exact].reverse().find((x) => x.q < qty);
        const hi = exact.find((x) => x.q > qty);
        if (lo && hi) {
          const t = (Math.log(qty) - Math.log(lo.q)) / (Math.log(hi.q) - Math.log(lo.q));
          expected = lo.p + t * (hi.p - lo.p); tol = 0.30;
          note = `same size (${size}), interpolated between ${lo.q.toLocaleString()} pcs @ ${lo.p} and ${hi.q.toLocaleString()} pcs @ ${hi.p}`;
        } else {
          const near = (lo ?? hi)!;
          expected = near.p; tol = 0.40;
          note = `same size (${size}), nearest tier ${near.q.toLocaleString()} pcs @ ${near.p} (asked ${qty.toLocaleString()})`;
        }
      }
      const min = expected * (1 - tol), max = expected * (1 + tol);
      const verdict =
        quotedPricePerPc < min ? 'below-band'
        : quotedPricePerPc > max ? 'above-band'
        : 'in-band';
      return {
        comparables: exact.length, minPricePerPc: min, maxPricePerPc: max,
        verdict, basis: 'exact-size', note,
      };
    }
  }

  const sims = findSimilar(lib, keyword, qty, 12);
  const prices = sims.map(jobPricePerPc).filter((p): p is number => p != null);
  if (prices.length === 0) {
    return { comparables: 0, minPricePerPc: NaN, maxPricePerPc: NaN, verdict: 'no-data', basis: 'keyword' };
  }
  const min = Math.min(...prices), max = Math.max(...prices);
  const verdict =
    quotedPricePerPc < min * 0.7 ? 'below-band'
    : quotedPricePerPc > max * 1.3 ? 'above-band'
    : 'in-band';
  return {
    comparables: prices.length, minPricePerPc: min, maxPricePerPc: max, verdict, basis: 'keyword',
    note: 'product-family band only — wide by nature; treat as a sanity check, not a price',
  };
}
