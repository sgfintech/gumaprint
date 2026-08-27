import { describe, it, expect } from 'vitest';
import { bestStripPlan } from '../src/strip.js';
import {
  offsetRunCost, laminationPlasticCost, diecutCost, gluingCost, quotePrice,
} from '../src/pricing.js';

// THE GOLDEN CASE - narrated end-to-end by the founder, 2026-08-27.
// Rejuv set box: L=3.5 W=2.36 H=4.14 in, 5,000 pcs, laminated, no window.
// Running size 13 x 24.5 (3-up), 3 runnings per 43x31 (strips along 43),
// +125 running wastage, paper P18/large, CTP 225x4, offset 400/200 per
// color per 1k, plastic lamination 0.0070/sq in, diecut 500/200 per 1k,
// gluing 0.75 x 5,100 finish count, delivery P1,000 (LALAMOVE - included
// in his 26,290 total though unnamed in the narration), margin 50%,
// quote rounded to P7.90.

const QTY = 5000;
const OUTS = 3;               // per running size
const RUNNING = { L: 24.5, W: 13 };
const WASTE = 125;            // R4 allowance, running sheets

describe('golden case: Rejuv set box, his math to the peso', () => {
  const runningsNeeded = QTY / OUTS;                    // 1,666.66
  const runningsToBuy = runningsNeeded + WASTE;         // 1,791.66
  const plan = bestStripPlan({ upsPerRunning: OUTS, stripLength: RUNNING.L, stripWidth: RUNNING.W });

  it('3 runnings per 43x31 only via the along-43 orientation (R6b)', () => {
    expect(plan.runningsPerLarge).toBe(3);
  });

  const largeExact = runningsToBuy / plan.runningsPerLarge; // 597.222
  const largeSheets = Math.ceil(largeExact);                // 598

  it('597.222 -> 598 large sheets', () => {
    expect(largeExact).toBeCloseTo(597.222, 3);
    expect(largeSheets).toBe(598);
  });

  // He prices paper on the UNROUNDED large count: 597.222 x 18 = 10,750
  const paper = largeExact * 18;
  const ctp = 225 * 4;
  const offset = offsetRunCost(QTY, 4);
  const lam = laminationPlasticCost(RUNNING.L, RUNNING.W, runningsNeeded);
  const die = diecutCost(QTY);
  const glue = gluingCost(5100);
  const delivery = 1000; // the unnamed P1,000 completing his 26,290

  it('each component matches his narration', () => {
    expect(paper).toBeCloseTo(10750, 0);
    expect(ctp).toBe(900);
    expect(offset).toBe(4800);
    expect(lam).toBeCloseTo(3716, 0);
    expect(die).toBe(1300);
    expect(glue).toBe(3825);
  });

  it('total prod cost 26,290 (named items 25,290 + P1,000 delivery)', () => {
    const total = Math.round(paper) + ctp + offset + Math.round(lam) + die + glue + delivery;
    expect(total).toBeGreaterThanOrEqual(26289);
    expect(total).toBeLessThanOrEqual(26291);
  });

  it('unit cost 5.258, 50% margin, quote P7.90', () => {
    const unit = 26290 / QTY;
    expect(unit).toBeCloseTo(5.258, 3);
    expect(quotePrice(unit)).toBeCloseTo(7.9, 10);
  });
});
