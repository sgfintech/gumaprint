import { describe, it, expect } from 'vitest';
import { quoteJob } from '../src/quote.js';
import { DEFAULT_RATE_BOOK } from '../src/rateBook.js';
import { findSimilar, anomalyCheck, jobPricePerPc } from '../src/library.js';
import { loadLibrary } from '../src/libraryFs.js';

describe('quoteJob end-to-end: golden case through the assembled engine', () => {
  const q = quoteJob({
    spec: { L: 3.5, W: 2.36, H: 4.14, unit: 'in' },
    quantity: 5000,
    material: 'golden-case paper',
    colors: 4,
    wasteExtraRunning: 125,
    layout: { upsPerRunning: 3, bedLength: 24.5, bedWidth: 13 },
    newDie: false, // Rejuv die already existed (Reina Rejuv Diecut 01_19_23)
    // His golden narration priced gluing at 0.75 (5,100 x 0.75 = 3,825).
    // The live rate book now carries 0.50 (his 2026-08-28 test setting),
    // so this regression pins the rate the tally was actually built on.
    rates: { ...DEFAULT_RATE_BOOK, gluingPerPc: { value: 0.75, asOf: '2026-08-27', stale: false, source: 'golden case narration' } },
  });

  it('reproduces the founder sheet math', () => {
    expect(q.mode).toBe('faithful');
    expect(q.runningsPerLarge).toBe(3);      // R6b along-43 orientation
    expect(q.runningsToBuy).toBe(1792);
    expect(q.largeSheetsToBuy).toBe(598);
    expect(q.piecesYield).toBe(5376);
  });

  it('reproduces his Aug tally + lamination on the 125 waste sheets (23,670), quotes P7.15', () => {
    // Aug 2026 notepad: 23,390 with lamination on runnings NEEDED (1,666.66).
    // Founder 2026-09-26 (clamshell test, third pass): laminate every running
    // sheet BOUGHT - waste goes through the laminator. That is +125 x 13x24.5
    // x 0.007 = +280 on this job. Everything else is still to the peso.
    expect(q.totalCost).toBe(23720); // +50: diecut minimum 800 -> 850 (founder 2026-09-26)
    expect(q.finishCountEstimate).toBe(5100);
    expect(q.unitCost).toBeCloseTo(4.744, 3);
    expect(q.quotePerPc).toBeCloseTo(7.15, 10); // 4.734 x 1.5 = 7.101 -> ceil to 0.05
  });

  it('applies the diecut minimum and says so on the line', () => {
    const dieLine = q.lines.find((l) => l.name === 'Diecut')!;
    expect(dieLine.amount).toBe(850); // minimum 850 since 2026-09-26
    expect(dieLine.detail).toContain('MINIMUM');
  });

  it('carries no stale-rate warnings for golden-case rates', () => {
    expect(q.staleRateWarnings).toEqual([]);
  });

  it('flags stale rates when quoting on 2023 materials', () => {
    const q2 = quoteJob({
      spec: { L: 3.5, W: 2.36, H: 4.14, unit: 'in' },
      quantity: 5000,
      material: 'Foldcoate 18 sand',
      layout: { upsPerRunning: 3, bedLength: 24.5, bedWidth: 13 },
      newDie: false,
      rates: DEFAULT_RATE_BOOK, // hermetic: ignore whatever the admin store holds
    });
    expect(q2.staleRateWarnings.length).toBeGreaterThan(0);
    expect(q2.staleRateWarnings[0]).toContain('Foldcoate 18 sand');
  });

  it('auto-estimate mode produces a labeled, plausible layout', () => {
    const qa = quoteJob({
      spec: { L: 3.5, W: 2.36, H: 4.14, unit: 'in' },
      quantity: 5000,
      material: 'golden-case paper',
      rates: DEFAULT_RATE_BOOK,
    });
    expect(qa.mode).toBe('auto-estimate');
    expect(qa.upsPerRunning).toBeGreaterThanOrEqual(1);
    expect(qa.quotePerPc).toBeGreaterThan(0);
  });
});

describe('library: the 121-job knowledge base', () => {
  const lib = loadLibrary();

  it('loads with 100+ jobs, beds, materials', () => {
    expect(lib.jobs.length).toBeGreaterThanOrEqual(100);
    expect(lib.beds.length).toBeGreaterThanOrEqual(8);
    expect(lib.materials.length).toBeGreaterThanOrEqual(5);
  });

  it('finds the pastry 10x10x5 price curve', () => {
    const sims = findSimilar(lib, 'pastry 10x10x5', 5000, 10);
    const prices = sims
      .filter((j) => j.size_as_written === '10x10x5')
      .map(jobPricePerPc);
    expect(prices).toContain(30); // 5k tier
    expect(prices).toContain(55); // 1k tier
  });

  it('anomaly guard: P7.05 for a 5k cosmetics box sits in the historical band', () => {
    const band = anomalyCheck(lib, 'perfume box', 5000, 7.05);
    expect(band.verdict).not.toBe('no-data');
    expect(['in-band', 'below-band']).toContain(band.verdict);
  });
});
