// The dieline reader, pinned against a real third-party die file.
//
// This is the answer to "I lost tons of files, layouts, actual gangups":
// every die that survives anywhere as a DXF or a vector PDF can be
// measured back into a blank the gang-up engine can lay out. Measured
// beats predicted - and the last test here shows exactly what predicting
// costs.

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeDxf, analyzePdf } from '../src/dieline/analyze.js';
import { bedsPerLarge } from '../src/bedPack.js';
import { styleABlank } from '../src/styleA.js';
import { STYLE_A_DEFAULTS } from '../src/types.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const fx = (n: string) => join(HERE, 'fixtures', n);
const DXF = fx('becf1110d.dxf');
const PDF = fx('becf11104.pdf');
const haveDxf = existsSync(DXF), havePdf = existsSync(PDF);

describe.skipIf(!haveDxf)('DXF dieline: BECF-1110d, tuck top auto bottom, 100x50x150 mm', () => {
  const a = analyzeDxf(readFileSync(DXF, 'utf8'), 'becf1110d.dxf');

  it('measures the blank to the tenth of a millimetre', () => {
    expect(a.blankMm).toEqual({ width: 312.5, height: 256 });
    expect(a.blankIn.width).toBeCloseTo(12.3031, 3);
    expect(a.blankIn.height).toBeCloseTo(10.0787, 3);
  });

  it('recovers the panel structure - L, W, L across the body', () => {
    expect(a.panelWidthsMm).toEqual([100, 50, 100]);   // a=100, b=50, a=100
    expect(a.bodyMm.height).toBe(150);                 // c=150
    expect(a.flapsMm.left).toBe(13);                   // glue flap
    expect(a.flapsMm.right).toBe(49.5);                // 4th panel = b, less clearance
  });

  it('reads the template\'s own dimension callouts back out', () => {
    expect(a.labels).toEqual(['100.00mm', '50.00mm', '150.00mm']);
  });

  it('separates cut from crease by layer and by trade colour', () => {
    expect(a.counts.crease).toBeGreaterThan(10);
    expect(a.counts.cut).toBeGreaterThan(a.counts.crease);
  });
});

describe.skipIf(!havePdf)('PDF dieline: the same carton family, read from vectors alone', () => {
  const a = analyzePdf(readFileSync(PDF), 'becf11104.pdf');

  it('measures the blank from a PDF with no CAD layers at all', () => {
    expect(a.blankMm.width).toBeCloseTo(312.5, 1);
    expect(a.blankMm.height).toBeCloseTo(250, 1);      // 6mm shorter: no hang slot
  });

  it('agrees with the DXF on every structural fact', () => {
    expect(a.panelWidthsMm.map(Math.round)).toEqual([100, 50, 100]);
    expect(a.bodyMm.height).toBeCloseTo(150, 1);
    expect(a.flapsMm.left).toBeCloseTo(13, 1);
    expect(a.flapsMm.right).toBeCloseTo(49.5, 1);
    expect(a.flapsMm.bottom).toBeCloseTo(36, 1);
  });
});

describe.skipIf(!haveDxf)('measured beats predicted, and here is the price of predicting', () => {
  const a = analyzeDxf(readFileSync(DXF, 'utf8'));
  const measured = bedsPerLarge(a.blankIn.width, a.blankIn.height);
  const guess = styleABlank({ L: 100 / 25.4, W: 50 / 25.4, H: 150 / 25.4, unit: 'in' }, STYLE_A_DEFAULTS);
  const guessed = bedsPerLarge(guess.totalWidth, guess.totalHeight);

  it('the real die gangs 9 up on 43x31', () => {
    expect(measured.count).toBe(9);
  });

  it('our Style A generator over-predicts the blank', () => {
    // The defaults were measured off his small Rejuv perfume die, so the
    // flap allowances do not scale to a 150 mm-tall carton.
    expect(guess.totalWidth).toBeGreaterThan(a.blankIn.width);
    expect(guess.totalHeight).toBeGreaterThan(a.blankIn.height);
    expect((guess.totalHeight - a.blankIn.height) / a.blankIn.height).toBeGreaterThan(0.05);
  });

  it('and that over-prediction costs a whole out — 8 up instead of 9', () => {
    expect(guessed.count).toBe(8);
    // one lost out on nine is 12.5% more paper on every job of this shape
    expect((measured.count - guessed.count) / measured.count).toBeCloseTo(1 / 9, 3);
  });
});
