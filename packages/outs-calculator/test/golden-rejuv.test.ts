import { describe, it, expect } from 'vitest';
import { bestStripPlan } from '../src/strip.js';
import {
  offsetRunCost, laminationPlasticCost, diecutCost, gluingCost,
  estimateFinishCount, quotePrice,
} from '../src/pricing.js';

// THE GOLDEN CASE - Rejuv set box. Three passes, each founder-reviewed:
// v1 narration -> v2 corrections -> v3 FINAL NOTEPAD TALLY (2026-08-27):
//   Paper 10,750 / CTP 900 / running 2,400 / Plastic lam 3,715 /
//   Diecut 800 / Glueing 3,825 / Lalamove 1,000  = 23,390.
// Settled: offset tier counts RUNNING SHEETS (2,400 = (400+200)x4);
// LALAMOVE P1,000 delivery CONFIRMED as a line item; lamination basis =
// runnings NEEDED (1,666.66 -> 3,715; his v2 message mentioned the
// processed count, the final tally uses needed - tally wins).
// RESOLVED 2026-08-28: (a) diecut 800 = MINIMUM CHARGE (tier 500+200=700
// is below the floor, so 800 bills); (b) finish count rounds to the
// nearest 100 (5,376 less ~5% = 5,107 -> 5,100). Engine now reproduces
// his 23,390 tally EXACTLY.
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
  const lam = laminationPlasticCost(RUNNING.L, RUNNING.W, runningsNeeded);
  const die = diecutCost(runningsPhysical, 500, 200, 800); // 700 tier -> P800 MINIMUM (the Aug 2026 rule; 850 since 2026-09-26)
  const finish = estimateFinishCount(runningsPhysical, OUTS); // 5,107 -> 5,100
  const glue = gluingCost(5100);                         // his best estimate
  const delivery = 1000;                                 // LALAMOVE, confirmed

  it('notepad components: offset 2,400 / lamination 3,715 / diecut 800', () => {
    expect(offset).toBe(2400);   // (400 + 200) x 4 colors
    expect(lam).toBeCloseTo(3715.8, 0);
    expect(diecutCost(runningsPhysical, 500, 200, 800)).toBe(800); // tier 700 -> minimum 800 applied (Aug rule)
  });

  it('finish count: 5,376 yield less ~5% damages, rounded to 5,100', () => {
    expect(runningsPhysical * OUTS).toBe(5376);
    expect(finish).toBe(5100);         // nearest-100 rule
    expect(glue).toBe(3825);
  });

  it('FINAL tally 23,390 -> unit 4.678 -> quote P7.05 at 50% margin', () => {
    const total =
      Math.round(paper) + ctp + offset + Math.round(lam) + die + glue + delivery;
    // his tally 23,390 (lamination written as 3,715, truncated from 3,715.8)
    expect(Math.abs(total - 23390)).toBeLessThanOrEqual(1);
    const unit = total / QTY;
    expect(unit).toBeCloseTo(4.678, 2);
    expect(quotePrice(unit)).toBeCloseTo(7.05, 10);
  });

  it('documents the drift of the three passes (P7.90 -> 7.10 -> 7.05)', () => {
    // v1 narration 26,290 (piece-qty tiers, no explicit delivery label),
    // v2 corrections 23,570, v3 final notepad 23,390. Kept as regression
    // markers: the manual method wobbled P2,900 on ONE job in ONE day -
    // which is the argument for the engine.
    expect(quotePrice(26290 / QTY)).toBeCloseTo(7.9, 10);
    expect(quotePrice(23570 / QTY)).toBeCloseTo(7.1, 10);
  });
});
