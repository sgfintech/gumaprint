// The nesting engine, pinned against layouts the founder actually cut.
//
// The claim being tested is strong: given nothing but a blank size, the
// engine should arrive at the bed HE chose, because his bed was the
// economical one. Where it does not, that is a finding, not a rounding.

import { describe, it, expect } from 'vitest';
import { nest, usable } from '../src/nest/guillotine.js';
import { bedOptions, PARENT_SHEETS, PRESSES, fitsPress } from '../src/nest/sheets.js';
import { chooseRoute } from '../src/nest/choose.js';
import { DEFAULT_RATE_BOOK } from '../src/rateBook.js';
import { INTERLEAVE_SAVING } from '../src/stack.js';

describe('guillotine nesting: exact, and edge-to-edge cuttable', () => {
  it('finds his Beaumich 3 beds per 43x31 - the case a uniform packer gets wrong', () => {
    const r = nest(43, 31, 15.5, 27);
    expect(r.count).toBe(3);                       // a uniform grid says 2
    expect(r.pattern).toContain('cut down at 15.50');
  });

  it('rediscovers R1: his 15.5x21.5 bed is exactly a quarter of 43x31', () => {
    const r = nest(43, 31, 15.5, 21.5);
    expect(r.count).toBe(4);
    expect(r.utilisation).toBeCloseTo(1, 6);       // 100% - no offcut at all
  });

  it('nests the BECF tuck-top blank 9 up', () => {
    expect(nest(43, 31, 12.3031, 10.0787).count).toBe(9);
  });

  it('a blank longer than the sheet in both directions does not fit', () => {
    expect(nest(43, 31, 44, 32).count).toBe(0);
  });

  it('gripper and trim come off the usable area before nesting', () => {
    const u = usable(43, 31, { gripper: 0.5, trim: 0.25 });
    expect(u.width).toBeCloseTo(42.5, 6);
    expect(u.height).toBeCloseTo(30, 6);
  });
});

describe('beds are OUTPUTS of the gang-up (R6), not inputs', () => {
  const press = PRESSES.find((p) => p.name === 'small 19x28')!;

  it('generates the Beaumich bed from the blank alone, meshed', () => {
    const beds = bedOptions(15.5, 9.29, press, { interleaveSaving: INTERLEAVE_SAVING });
    const his = beds.find((b) => b.cols === 1 && b.rows === 3 && b.interleaved && !b.rotated);
    expect(his).toBeDefined();
    expect(his!.height).toBeCloseTo(26.99, 2);     // his 27" bed, from spec
    expect(his!.width).toBeCloseTo(15.5, 6);
  });

  it('never meshes a rotated bed - flaps only interleave along the blank height', () => {
    const beds = bedOptions(15.5, 9.29, press, { interleaveSaving: INTERLEAVE_SAVING });
    expect(beds.some((b) => b.rotated && b.interleaved)).toBe(false);
  });

  it('rejects beds the press cannot grip', () => {
    expect(fitsPress(40.78, 17.79, press)).toBe(false);   // the pastry blank
    expect(fitsPress(15.5, 27, press)).toBe(true);
  });
});

describe('route chooser: parent x bed x press, ranked by money', () => {
  const conf = { material: 'Foldcoate 18 sand', rates: DEFAULT_RATE_BOOK, quantity: 5000 };

  it('picks his Beaumich layout as the cheapest confirmed route, unprompted', () => {
    const r = chooseRoute({ ...conf, blankWidth: 15.5, blankHeight: 9.29 });
    expect(r.best).not.toBeNull();
    const b = r.best!;
    expect(b.parent).toBe('43x31');
    expect(b.bed.width).toBeCloseTo(15.5, 6);
    expect(b.bed.height).toBeCloseTo(26.99, 2);
    expect(b.upsPerRunning).toBe(3);
    expect(b.bedsPerParent).toBe(3);
    expect(b.upsPerParent).toBe(9);
  });

  it('only prices routes he has confirmed, unless asked otherwise', () => {
    const safe = chooseRoute({ ...conf, blankWidth: 12.5, blankHeight: 9.29 });
    expect(safe.routes.length).toBeGreaterThan(0);
    expect(safe.best!.confirmed).toBe(true);
    const all = chooseRoute({ ...conf, blankWidth: 12.5, blankHeight: 9.29, includeCandidates: true });
    expect(all.routes.length).toBeGreaterThan(safe.routes.filter((x) => x.confirmed).length);
  });

  it('every unconfirmed route says exactly what is being assumed', () => {
    const all = chooseRoute({ ...conf, blankWidth: 12.5, blankHeight: 9.29, includeCandidates: true });
    for (const r of all.routes.filter((x) => !x.confirmed)) {
      expect(r.assumptions.length).toBeGreaterThan(0);
    }
  });

  it('THE PASTRY BOX: no confirmed route exists at all, and that is the finding', () => {
    // 40.78 x 17.79 cannot be gripped by a 19x28 press, and 43x31 is the
    // only parent he has confirmed. So the 5,000-pc job he really ran
    // must have used a press and a sheet the engine has never been told
    // about - which is precisely why its price would not fall.
    const r = chooseRoute({ ...conf, blankWidth: 40.78, blankHeight: 17.79 });
    expect(r.best).toBeNull();
    const all = chooseRoute({ ...conf, blankWidth: 40.78, blankHeight: 17.79, includeCandidates: true });
    expect(all.routes.length).toBeGreaterThan(0);
    expect(all.routes[0].confirmed).toBe(false);
  });

  it('asks for a confirmation only when it would actually save money', () => {
    const all = chooseRoute({ ...conf, blankWidth: 12.5, blankHeight: 9.29, includeCandidates: true });
    if (all.unlocks.length) {
      expect(all.routes[0].routeCost).toBeLessThan(all.routes.find((r) => r.confirmed)!.routeCost);
    }
  });
});
