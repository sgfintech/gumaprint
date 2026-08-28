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

export interface AnomalyBand {
  comparables: number;
  minPricePerPc: number;
  maxPricePerPc: number;
  verdict: 'in-band' | 'below-band' | 'above-band' | 'no-data';
}

/** PP-002 anomaly guard: does an engine quote sit inside the band of
 *  historical prices for similar work? Outside the band is not "wrong" -
 *  it is "look twice before sending". */
export function anomalyCheck(
  lib: Library,
  keyword: string,
  qty: number,
  quotedPricePerPc: number,
): AnomalyBand {
  const sims = findSimilar(lib, keyword, qty, 12);
  const prices = sims.map(jobPricePerPc).filter((p): p is number => p != null);
  if (prices.length === 0) {
    return { comparables: 0, minPricePerPc: NaN, maxPricePerPc: NaN, verdict: 'no-data' };
  }
  const min = Math.min(...prices), max = Math.max(...prices);
  const verdict =
    quotedPricePerPc < min * 0.7 ? 'below-band'
    : quotedPricePerPc > max * 1.3 ? 'above-band'
    : 'in-band';
  return { comparables: prices.length, minPricePerPc: min, maxPricePerPc: max, verdict };
}
