import { describe, it, expect } from 'vitest';
import { bestStripPlan } from '../src/strip.js';
import {
  offsetRunCost, laminationPlasticCost, diecutCost, gluingCost,
  estimateFinishCount, quotePrice,
} from '../src/pricing.js';

// THE GOLDEN CASE - Rejuv set box, narrated end-to-end by the founder
// (2026-08-27) and then CORRECTED by him in review:
//   - offset & diecut tiers count RUNNING SHEETS (1,792 = 1k + remainder),
//     not piece quantity;
//   - lamination applies to ALL processed runnings (1,792), waste included;
//   - finish count = 1,792 x 3 = 5,376 less damages -> ~5,100.
// Spec: L=3.5 W=2.36 H=4.14 in, 5,000 pcs, laminated, no window.
// Running 13x24.5 (3-up), 3 runnings per 43x31 (strips along the 43 side),
// +125 running wastage, paper P18/large, CTP 225x4, delivery P1,000
// (LALAMOVE - present in his 26,290 narration total though unnamed).

const QTY = 5000;
const OUTS = 3;
const RUNNING = { L: 24.5, W: 13 };
const WASTE = 125;

describe('golden case (corrected): Rejuv set box', () => {
  const runningsNeeded = QTY / OUTS;                 // 1,666.66
  const runningsToBuy = runningsNeeded + WASTE;      // 1,791.66
  const runningsPhysical = Math.ceil(runningsToBuy); // 1,792
  const plan = bestStripPlan({ upsPerRunning: OUTS, stripLength: RUNNING.L, stripWidth: RUNNING.W });

  it('3 runnings per 43x31 only via the along-43 orientation (R6b)', () => {
    expect(plan.runningsPerLarge).toBe(3);
  });

  const largeExact = runningsToBuy / plan.runningsPerLarge; // 597.222
  it('597.222 -> 598 large sheets; paper on the unrounded count', () => {
    expect(largeExact).toBeCloseTo(597.222, 3);
    expect(Math.ceil(largeExact)).toBe(598);
    expect(largeExact * 18).toBeCloseTo(10750, 0);
  });

  const paper = largeExact * 18;
  const ctp = 225 * 4;
  const offset = offsetRunCost(runningsPhysical, 4);     // sheets-driven
  const lam = laminationPlasticCost(RUNNING.L, RUNNING.W, runningsPhysical);
  const die = diecutCost(runningsPhysical);              // sheets-driven
  const finish = estimateFinishCount(runningsPhysical, OUTS); // ~5,107
  const glue = gluingCost(5100);                         // his best estimate
  const delivery = 1000;

  it('corrected components: offset 2,400 / lamination ~3,995 / diecut 700', () => {
    expect(offset).toBe(2400);   // (400 + 200) x 4 colors
    expect(lam).toBeCloseTo(3995.26, 1);
    expect(die).toBe(700);       // 500 + 200
  });

  it('finish count: 5,376 yield less ~5% damages ~ 5,100', () => {
    expect(runningsPhysical * OUTS).toBe(5376);
    expect(finish).toBeGreaterThanOrEqual(5090);
    expect(finish).toBeLessThanOrEqual(5120);
    expect(glue).toBe(3825);
  });

  it('corrected total 23,570 -> unit 4.714 -> quote P7.10 at 50% margin', () => {
    const total =
      Math.round(paper) + ctp + offset + Math.round(lam) + die + glue + delivery;
    expect(total).toBe(23570);
    const unit = total / QTY;
    expect(unit).toBeCloseTo(4.714, 3);
    expect(quotePrice(unit)).toBeCloseTo(7.1, 10);
  });

  it('documents the delta vs the as-narrated v1 math (26,290 / P7.90)', () => {
    // v1 counted offset/diecut tiers by piece qty and lamination on needed
    // runnings only -> P0.80/pc higher quote. Kept as a regression marker:
    // if this ever "fixes itself", the rules drifted.
    const v1Total = 26290;
    const delta = quotePrice(v1Total / QTY) - 7.1;
    expect(delta).toBeCloseTo(0.8, 10);
  });
});
