import { describe, it, expect } from 'vitest';
import { evaluateScenario } from '../src/costModel.js';

// CORPUS TESTS #4/#5 - the founder's own workbooks, replayed cell by cell.
// Ground truth = the spreadsheet formulas themselves (read with formulas
// visible, 2026-08-27). If these tests pass, the code IS his Excel.

describe('corpus #4: Ysquivel Perfume Box 30x18 - block 1 (2000 pcs @ P12)', () => {
  // A4=2000, A5=12 | C4=300 sheets @ C5=8.10 | E4=C4*2=600 running
  // D4 = E4*4 -> outs multiplier 4 | components per his columns
  const r = evaluateScenario({
    quantity: 2000,
    pricePerPc: 12,
    paperSheets: 300,
    paperPricePerSheet: 8.1,
    cutsPerPaper: 2,
    outsPerRunning: 4,
    components: [
      { name: 'CTP', qty: 280, unitCost: 4 },
      { name: '1 1K', qty: 400, unitCost: 4 },
      { name: 'PER/1K', qty: 800, unitCost: 1 },
      { name: 'BLADE1', qty: 2500, unitCost: 1 },
      { name: 'DIECUT1', qty: 300, unitCost: 4 },
      { name: 'DIECUT2', qty: 150, unitCost: 2 },
      { name: 'LALAMOVE', qty: 1000, unitCost: 1 },
      { name: 'PLASTIC', qty: 600, unitCost: 1.77 }, // qty = running sheets
    ],
  });

  it('matches his running-sheet and yield math', () => {
    expect(r.runningSheets).toBe(600);
    expect(r.piecesYield).toBe(2400); // his D4 = E4*4
    expect(r.yieldCoversOrder).toBe(true); // 2400 >= 2000 (waste headroom)
  });
  it('matches his TOTAL (S row): 12,012', () => {
    expect(r.totalCost).toBeCloseTo(12012, 2);
  });
  it('matches his NET: 24,000 - 12,012 = 11,988', () => {
    expect(r.gross).toBe(24000);
    expect(r.net).toBeCloseTo(11988, 2);
  });
});

describe('corpus #5: All Computations - PERFUME BOX 31x23 block 1 (1000 pcs @ P13)', () => {
  // A4=1000, A5=13 | C4=100 @ 9.65 | E=C*2=200 | D4=E4*6 -> outs 6
  // NOTE: his sheet has a gluing column (R) but TOTAL sums only C..Q -
  // gluing (1200 pcs-equiv x 0.40 = 480) is EXCLUDED from his TOTAL.
  // Reproduced faithfully here; flagged to the founder as bug-or-intent.
  const r = evaluateScenario({
    quantity: 1000,
    pricePerPc: 13,
    paperSheets: 100,
    paperPricePerSheet: 9.65,
    cutsPerPaper: 2,
    outsPerRunning: 6,
    components: [
      { name: 'CTP', qty: 280, unitCost: 4 },
      { name: '1 1K', qty: 400, unitCost: 4 },
      { name: 'PER/1K', qty: 800, unitCost: 1 },
      { name: 'BLADE1', qty: 1800, unitCost: 1 },
      { name: 'DIECUT1', qty: 300, unitCost: 1 },
      { name: 'DIECUT2', qty: 150, unitCost: 1 },
      { name: 'LALAMOVE', qty: 1000, unitCost: 1 },
      { name: 'UV', qty: 200, unitCost: 0.89 }, // qty = running sheets
      // gluing intentionally omitted - outside his TOTAL sum range
    ],
  });

  it('matches his yield: 200 running x 6 outs = 1200', () => {
    expect(r.piecesYield).toBe(1200);
  });
  it('matches his TOTAL: 7,913', () => {
    expect(r.totalCost).toBeCloseTo(7913, 2);
  });
  it('matches his NET: 13,000 - 7,913 = 5,087', () => {
    expect(r.net).toBeCloseTo(5087, 2);
  });
});
