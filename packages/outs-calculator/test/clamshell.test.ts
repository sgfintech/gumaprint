// The clamshell blank, against the founder's own Illustrator gang-up for
// the 2026-09-26 Telegram test job (6.3 x 6.2 x 2.5, 4000 pcs): "43x31
// large paper, 2 outs only", 2,100 large sheets bought, GLUING x 0.

import { describe, it, expect } from 'vitest';
import { clamshellBlank } from '../src/blanks/clamshell.js';
import { gangOnSheet } from '../src/gang.js';
import { quoteJob } from '../src/quote.js';
import { DEFAULT_RATE_BOOK } from '../src/rateBook.js';

const spec = { L: 6.3, W: 6.2, H: 2.5, unit: 'in' as const };

describe('clamshell blank (founder drawing, 2026-09-26)', () => {
  it('is one hinged piece: hinge edge + 4H across; H + panel + H + panel + H + lock down', () => {
    const b = clamshellBlank(spec);
    // Hinge along the long side (6.3) -> that edge runs ACROSS the blank
    // and the 6.2 runs down through lid top and base bottom.
    expect(b.totalWidth).toBeCloseTo(6.3 + 4 * 2.5, 2);             // 16.3
    expect(b.totalHeight).toBeCloseTo(3 * 2.5 + 2 * 6.2 + 0.25, 2); // 20.15
    expect(b.rows.map((r) => r.name)).toEqual(['lid front wall', 'lid top', 'hinge / back wall', 'base bottom', 'base front wall + lock']);
  });

  it('gangs 2 up on a 43x31 large sheet - his "2 outs only"', () => {
    const b = clamshellBlank(spec);
    const g = gangOnSheet(b.totalWidth, b.totalHeight, { width: 31, height: 43 }, { allowRotate: true });
    expect(g.outs).toBe(2);
  });

  it('prices as a clamshell: 1 per running, 2 runnings per large, ~2,100 large sheets, no gluing line', () => {
    const q = quoteJob({ spec, quantity: 4000, material: 'Foldcoate 18 sand', style: 'clamshell' });
    expect(q.upsPerRunning).toBe(1);
    expect(q.runningsPerLarge).toBe(2);
    // He bought 2,100 (2,000 + 100 waste); the engine's flat 125-running
    // allowance lands at 2,063. Same layout, different waste rule.
    expect(q.largeSheetsToBuy).toBeGreaterThanOrEqual(2050);
    expect(q.largeSheetsToBuy).toBeLessThanOrEqual(2100);
    expect(q.lines.find((l) => l.name === 'Gluing')).toBeUndefined();
  });

  it('a Style A quote of the same numbers is a different, smaller blank - the bug the founder caught', () => {
    const carton = quoteJob({ spec, quantity: 4000, material: 'Foldcoate 18 sand' });
    const clam = quoteJob({ spec, quantity: 4000, material: 'Foldcoate 18 sand', style: 'clamshell' });
    expect(carton.blank.widthIn * carton.blank.heightIn).toBeLessThan(clam.blank.widthIn * clam.blank.heightIn);
    expect(carton.lines.find((l) => l.name === 'Gluing')).toBeDefined();
  });
});

describe('calibration: his final costing for the same job (2026-09-26, third pass, ₱25/pc)', () => {
  // Founder's block: paper 2,100 x 20 = 42,000; CTP 350 x 4; running 1,600 +
  // 3 x 1,000; blade 3,500; diecut 500 + 3 x 150; lamination 22.5x18 running
  // x 0.007/sq in x 4,200 runnings = 11,886; Lalamove 500; gluing 0.
  // Cost 64,836 -> ₱25/pc (x1.54).
  const r = (value: number) => ({ value, asOf: '2026-09-26', stale: false, source: 'founder Telegram test' });
  const rates = {
    ...DEFAULT_RATE_BOOK,
    paperPerLarge: { ...DEFAULT_RATE_BOOK.paperPerLarge, 'Foldcoate 18 sand': r(20) },
    ctpPerPlate: r(350), bladeNewDie: r(3500), diecutSucceedingPer1k: r(150), deliveryLalamove: r(500),
    offsetSucceedingPer1kPerColor: r(250), // his ₱1,000 per 1k for 4 colours
    lamPlasticPerSqIn: r(0.007),
  };
  // Faithful layout: his running sheet for this job is 22.5 x 18, one blank
  // per running, two runnings per 43x31. (Auto mode still uses the blank's
  // bounding box as the bed - the running-sheet margin rule is open, Q7.)
  const q = quoteJob({
    spec, quantity: 4000, material: 'Foldcoate 18 sand', style: 'clamshell', newDie: true, delivery: true,
    rates, layout: { upsPerRunning: 1, bedLength: 22.5, bedWidth: 18 }, // allowance from the rate book: 100 large x 2 = 200 runnings
  });

  it('laminates every running sheet bought on the running-sheet area: 405 sq in x 0.007 x 4,200 = 11,886', () => {
    const lam = q.lines.find((l) => l.name === 'Plastic lamination')!;
    // 405 x 0.007 = 2.835/running; he rounded to 2.83 (11,886), engine 11,907.
    expect(Math.abs(lam.amount - 11886)).toBeLessThan(25);
    expect(lam.detail).toContain('4200 runnings');
  });

  it('reproduces his paper, plates, blade and delivery to the peso', () => {
    const by = Object.fromEntries(q.lines.map((l) => [l.name, l.amount]));
    expect(by['Paper']).toBe(42000);
    expect(by['CTP']).toBe(1400);
    expect(by['Blade (new die)']).toBe(3500);
    expect(by['Delivery (LALAMOVE)']).toBe(500);
    expect(by['Gluing']).toBeUndefined();
  });

  it('reproduces his 64,836 total within 0.1% (tiers on runnings needed, Q6 settled by test #1)', () => {
    // 1st 1k + 3 succeeding on 4,000 needed; the 200 allowance runnings are
    // laminated but not tiered. Remaining 21 pesos = his 2.83 vs 2.835.
    expect(Math.abs(q.totalCost - 64836)).toBeLessThan(65);
    expect(q.quotePerPc).toBeGreaterThanOrEqual(24);
    expect(q.quotePerPc).toBeLessThanOrEqual(25);
  });

  it('test #1 - 1,000 pcs: 600 large, 1,200 runnings, 1st 1k only, ₱35 (founder block 2026-09-26)', () => {
    // Founder: paper 600 x 20 = 12,000; CTP 1,400; running 1,600 (no
    // succeeding); blade 3,500; diecut 850 (minimum); lamination 1,200 x
    // 2.83 = 3,396; Lalamove 500. Gross 23,246 -> ₱35.
    const q1 = quoteJob({
      spec, quantity: 1000, material: 'Foldcoate 18 sand', style: 'clamshell', newDie: true, delivery: true,
      rates, layout: { upsPerRunning: 1, bedLength: 22.5, bedWidth: 18 }, // allowance from the rate book: 100 large x 2 = 200 runnings
    });
    const by = Object.fromEntries(q1.lines.map((l) => [l.name, l.amount]));
    expect(q1.largeSheetsToBuy).toBe(600);       // 500 + 100 allowance (Q10 rule)
    expect(q1.runningsToBuy).toBe(1200);
    expect(by['Paper']).toBe(12000);
    expect(by['Offset running']).toBe(1600);            // 1st 1k only - allowance untiered
    expect(Math.abs(by['Plastic lamination'] - 3396)).toBeLessThan(10);
    // "Diecut has min if below 1000 pcs, the min payment is 850" - tier 500 -> 850.
    expect(by['Diecut']).toBe(850);
    expect(Math.abs(q1.totalCost - 23246)).toBeLessThan(10);   // his Gross, to the peso (2.83 vs 2.835)
  });

  it('warns when the quantity is past the allowance rule (founder: it increases above 10,000 pcs)', () => {
    const big = quoteJob({ spec, quantity: 20000, material: 'Foldcoate 18 sand', style: 'clamshell', rates, layout: { upsPerRunning: 1, bedLength: 22.5, bedWidth: 18 } });
    expect(big.staleRateWarnings.join(' ')).toMatch(/allowance above 10000/);
    const small = quoteJob({ spec, quantity: 4000, material: 'Foldcoate 18 sand', style: 'clamshell', rates, layout: { upsPerRunning: 1, bedLength: 22.5, bedWidth: 18 } });
    expect(small.staleRateWarnings.join(' ')).not.toMatch(/allowance/);
  });
});
