import { describe, it, expect } from 'vitest';
import { stripPlan, largeSheetsForOrder } from '../src/strip.js';

// R6 replayed against the founder's measured dies.

describe('R6 strip model vs measured dies', () => {
  it('Dalya: 2-up opposed on 15.5x21.5 -> 4 runnings, 8 boxes per 43x31', () => {
    const p = stripPlan({ upsPerRunning: 2, stripLength: 21.5, stripWidth: 15.5 });
    expect(p.stripsPerLarge).toBe(2);
    expect(p.runningsPerLarge).toBe(4);
    expect(p.outsPerLarge).toBe(8);
    expect(p.offcutLength).toBe(0);
  });

  it('Beauty Bliss: 3-up translation on 15.5x25 -> 2 runnings + 18in offcut', () => {
    const p = stripPlan({ upsPerRunning: 3, stripLength: 25, stripWidth: 15.5 });
    expect(p.runningsPerLarge).toBe(2);
    expect(p.outsPerLarge).toBe(6);
    expect(p.offcutLength).toBe(18);
  });

  it('Gentle Skin: 2-up offset on 15.5x10.5 -> 8 runnings, 16 per large', () => {
    const p = stripPlan({ upsPerRunning: 2, stripLength: 10.5, stripWidth: 15.5 });
    expect(p.runningsPerLarge).toBe(8); // 2 strips x floor(43/10.5)=4
    expect(p.outsPerLarge).toBe(16);
    expect(p.offcutLength).toBeCloseTo(1, 5);
  });

  it('maebelle: 2-up on 15.5x24 -> 2 runnings + 19in offcut', () => {
    const p = stripPlan({ upsPerRunning: 2, stripLength: 24, stripWidth: 15.5 });
    expect(p.runningsPerLarge).toBe(2);
    expect(p.offcutLength).toBe(19);
  });
});

describe('R6 full chain: qty -> large sheets', () => {
  it('Ysquivel-style job through the strip model', () => {
    // 2000 pcs, 4-up per running, +100 waste (R4), quarter-length strips
    const r = largeSheetsForOrder(2000, { upsPerRunning: 4, stripLength: 21.5, stripWidth: 15.5 }, 100);
    expect(r.runningToBuy).toBe(600);
    // 4 runnings per large -> 150 large sheets (his workbook bought 300
    // at cutsPerPaper=2 because that job's running was a HALF sheet -
    // documents that strip length per job changes the paper count).
    expect(r.largeSheets).toBe(150);
  });
});
