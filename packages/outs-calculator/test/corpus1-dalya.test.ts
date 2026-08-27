import { describe, it, expect } from 'vitest';
import { styleABlank } from '../src/styleA.js';
import { gangOnSheet, QUARTER_43x31, outsPerLargeSheet } from '../src/gang.js';

// CORPUS TEST #1 - Dalya Skin premium rejuvenating set box
// ("pakul diecut final.pdf"; identity corrected 2026-08-27 - the die's
// rendered artwork is Dalya Skin, not Kensotakara; geometry unchanged).
// Ground truth measured from the founder's production die file on
// 2026-08-27 (docs/OUTS-CALCULATOR-SPEC.md, rules R1-R3). The die page is
// 15.5x21.5 in (quarter of the 43x31 supplier sheet) and carries TWO
// blanks, head-to-toe. Client spec (recovered from geometry, pending
// founder confirmation): L=10cm, W=7.5cm, H=12.5cm.

const MEASURED = {
  panelWidths: [2.948, 3.945, 2.958, 3.931] as const,
  bodyHeight: 4.931,
  glueFlap: 0.78,
  tuckDepth: 0.71,
  dustFlapDepth: 1.79,
  bottomFlapDeepL: 2.07,
  bottomFlapDeepW: 1.97,
  blankTotalWidth: 14.567,  // 0.746 -> 15.313 on the die
  blankTotalHeight: 10.66,  // tuck tip 0.107 -> bottom flap tip ~10.77
  outsPerQuarterSheet: 2,
};

const SPEC = { L: 10, W: 7.5, H: 12.5, unit: 'cm' as const };
const TOL = 0.02; // in — decode/rounding tolerance; tighten as rules firm up

describe('corpus #1: Dalya Skin blank from client spec', () => {
  const blank = styleABlank(SPEC);

  it('reproduces all four body panel widths', () => {
    blank.panelWidths.forEach((w, i) => {
      expect(Math.abs(w - MEASURED.panelWidths[i]), `panel ${i + 1}`).toBeLessThan(TOL);
    });
  });

  it('reproduces body height (H + allowance)', () => {
    expect(Math.abs(blank.bodyHeight - MEASURED.bodyHeight)).toBeLessThan(TOL);
  });

  it('reproduces the blank bounding box', () => {
    expect(Math.abs(blank.totalWidth - MEASURED.blankTotalWidth)).toBeLessThan(0.05);
    expect(Math.abs(blank.totalHeight - MEASURED.blankTotalHeight)).toBeLessThan(0.05);
  });

  it('lid depth equals W (measured rule)', () => {
    expect(Math.abs(blank.lidDepth - 2.953)).toBeLessThan(TOL);
  });
});

describe('corpus #1: gang on the quarter sheet', () => {
  const blank = styleABlank(SPEC);

  it('achieves the founder\'s 2-up on 15.5x21.5', () => {
    const g = gangOnSheet(blank.totalWidth, blank.totalHeight, QUARTER_43x31);
    expect(g.outs).toBe(MEASURED.outsPerQuarterSheet);
  });

  it('implies 8 boxes per 43x31 large sheet', () => {
    const g = gangOnSheet(blank.totalWidth, blank.totalHeight, QUARTER_43x31);
    expect(outsPerLargeSheet(g.outs, 4)).toBe(8);
  });
});
