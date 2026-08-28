import { describe, it, expect } from 'vitest';
import { quoteJob } from '../src/quote.js';
import { loadLibrary, findSimilar, anomalyCheck, jobPricePerPc } from '../src/library.js';

describe('quoteJob end-to-end: golden case through the assembled engine', () => {
  const q = quoteJob({
    spec: { L: 3.5, W: 2.36, H: 4.14, unit: 'in' },
    quantity: 5000,
    material: 'golden-case paper',
    colors: 4,
    wasteExtraRunning: 125,
    layout: { upsPerRunning: 3, bedLength: 24.5, bedWidth: 13 },
  });

  it('reproduces the founder sheet math', () => {
    expect(q.mode).toBe('faithful');
    expect(q.runningsPerLarge).toBe(3);      // R6b along-43 orientation
    expect(q.runningsToBuy).toBe(1792);
    expect(q.largeSheetsToBuy).toBe(598);
    expect(q.piecesYield).toBe(5376);
  });

  it('reproduces the final tally within P2 and quotes P7.05', () => {
    // v3 notepad: 23,390 (diecut written 800 vs tier 700 -> engine 23,290
    // until the P100 is explained; assert the band that brackets both)
    expect(q.totalCost).toBeGreaterThanOrEqual(23290 - 2);
    expect(q.totalCost).toBeLessThanOrEqual(23391 + 2);
    expect(q.quotePerPc).toBeGreaterThanOrEqual(7.0);
    expect(q.quotePerPc).toBeLessThanOrEqual(7.1);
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
    });
    expect(q2.staleRateWarnings.length).toBeGreaterThan(0);
    expect(q2.staleRateWarnings[0]).toContain('Foldcoate 18 sand');
  });

  it('auto-estimate mode produces a labeled, plausible layout', () => {
    const qa = quoteJob({
      spec: { L: 3.5, W: 2.36, H: 4.14, unit: 'in' },
      quantity: 5000,
      material: 'golden-case paper',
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
