// ENGINE VALIDATION — 10x10x5 pastry box, against his own workbook ladder.
//
// This is the second independent case after the Rejuv golden case, and
// the FIRST on a product class the engine was never fitted to. It is
// pinned here in full — the match AND the divergence — because
// docs/ENGINE-VALIDATION-PLAN.md treats the engine as UNVERIFIED until it
// answers to real records, and a known gap that is measured is worth more
// than one that is quietly rounded away.
//
// His workbook (Cake_Pastry_Boxes, ~2023):
//   1,000 pcs  P55     2,000 pcs  P45     5,000 pcs  P30     10,000 pcs  P28

import { describe, it, expect } from 'vitest';
import { quoteJob } from '../src/quote.js';
import { DEFAULT_RATE_BOOK } from '../src/rateBook.js';
import { anomalyCheck, sizeKey } from '../src/library.js';
import { loadLibrary } from '../src/libraryFs.js';

const price = (qty: number) => quoteJob({
  spec: { L: 10, W: 10, H: 5, unit: 'in' },
  quantity: qty, material: 'Foldcoate 18 sand',
  rates: DEFAULT_RATE_BOOK, newDie: true,
}).quotePerPc;

describe('validation: 10x10x5 pastry box vs the founder workbook', () => {
  it('reproduces his 1,000-pc price from geometry alone, within 3%', () => {
    // Was within 1% (P54.90) on the Aug basis. Two 2026-09-26 founder rules
    // moved it: lamination on runnings bought (+), and press/diecut tiers on
    // runnings NEEDED (-; his 2022 workbook charged the allowance thousand on
    // this very row, his 2026 practice does not). Net P54.65.
    const p = price(1000);
    expect(Math.abs(p - 55) / 55).toBeLessThan(0.03);
  });

  it('is still close at 2,000 pcs', () => {
    expect(Math.abs(price(2000) - 45) / 45).toBeLessThan(0.08); // +5.6%
  });

  it('DOCUMENTS the volume gap: the engine does not fall the way he falls', () => {
    // At 40.78 x 17.79 the blank yields exactly ONE out on a 43x31 parent,
    // so engine cost is ~linear in quantity and the price barely drops.
    // His real ladder halves. The missing variable is the production
    // ROUTE: he moved big runs to the 4-colour big machine on a larger
    // parent sheet, which the engine does not model yet (see the open
    // question "other parent sheets: 26x34 / 36x36 / 38x22 / 31x26").
    // When that lands, these two numbers must come DOWN, and this test
    // is what will prove it.
    expect(price(5000)).toBeGreaterThan(30 * 1.3);   // currently P43.20, +44%
    expect(price(10000)).toBeGreaterThan(28 * 1.3);  // currently P41.75, +49%
  });
});

describe('anomaly guard: exact-size comparables catch what the wide band misses', () => {
  const lib = loadLibrary();

  it('normalises sizes so an inquiry matches a historical job', () => {
    expect(sizeKey('10 x 10 x 5')).toBe('10x10x5');
    expect(sizeKey('10X10X5 inches')).toBe('10x10x5');
    expect(sizeKey('pastry')).toBeNull();
  });

  it('the loose product-family band would have waved the 5,000-pc quote through', () => {
    const wide = anomalyCheck(lib, 'cake box', 5000, price(5000));
    expect(wide.basis).toBe('keyword');
    expect(wide.verdict).toBe('in-band');            // P1-P55 catches nothing
  });

  it('the exact-size band flags it ABOVE — this is the guard that matters', () => {
    const tight = anomalyCheck(lib, 'cake box', 5000, price(5000), '10x10x5');
    expect(tight.basis).toBe('exact-size');
    expect(tight.verdict).toBe('above-band');
    expect(tight.note).toContain('10x10x5');
  });

  it('and passes the 1,000-pc quote, which is genuinely right', () => {
    const tight = anomalyCheck(lib, 'cake box', 1000, price(1000), '10x10x5');
    expect(tight.basis).toBe('exact-size');
    expect(tight.verdict).toBe('in-band');
  });
});
