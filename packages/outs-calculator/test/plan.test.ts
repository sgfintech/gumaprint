import { describe, it, expect } from 'vitest';
import { planSheets } from '../src/plan.js';

// Rule R4 replayed against the founder's own workbook rows: the sheet
// counts he ACTUALLY typed must fall out of qty + outs + extraRunning.

describe('R4 sheet planning vs Ysquivel workbook', () => {
  it('block 1: 2000 pcs, outs 4, +100 running -> 600 running / 300 paper', () => {
    const p = planSheets({ quantityOrdered: 2000, outsPerRunning: 4, extraRunning: 100, cutsPerPaper: 2 });
    expect(p.runningNeeded).toBe(500);
    expect(p.runningToBuy).toBe(600);   // his E4
    expect(p.paperSheets).toBe(300);    // his C4
    expect(p.piecesYield).toBe(2400);   // his D4
  });
  it('block 2: 5000 pcs, outs 4, +50 running -> 1300 running / 650 paper', () => {
    const p = planSheets({ quantityOrdered: 5000, outsPerRunning: 4, extraRunning: 50, cutsPerPaper: 2 });
    expect(p.runningToBuy).toBe(1300);  // his E10
    expect(p.paperSheets).toBe(650);    // his C10
  });
});

describe('R4 vs All Computations 31x23 perfume workbook', () => {
  it('block 1: 1000 pcs, outs 6, +33 running -> 200 running / 100 paper', () => {
    const p = planSheets({ quantityOrdered: 1000, outsPerRunning: 6, extraRunning: 33, cutsPerPaper: 2 });
    expect(p.runningToBuy).toBe(200);   // his E4
    expect(p.paperSheets).toBe(100);    // his C4
  });
  it('block 3: 2000 pcs, outs 6, +66 running -> 400 running / 200 paper', () => {
    const p = planSheets({ quantityOrdered: 2000, outsPerRunning: 6, extraRunning: 66, cutsPerPaper: 2 });
    expect(p.runningToBuy).toBe(400);   // his E15
    expect(p.paperSheets).toBe(200);    // his C15
  });
});
