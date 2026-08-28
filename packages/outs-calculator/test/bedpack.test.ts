import { describe, it, expect } from 'vitest';
import { bedsPerLarge } from '../src/bedPack.js';

// Every measured job, replayed through the bed packer.
describe('bed packing on the 43x31 parent', () => {
  it('Beaumich 15.5x27 -> 3 beds (2 upright + 1 rotated) = his 9 boxes/large', () => {
    const p = bedsPerLarge(15.5, 27);
    expect(p.count).toBe(3);          // uniform packing would say 2
    expect(p.count * 3).toBe(9);      // x3 outs = 9 per large (575 large x 9 = 5,175 ✓)
  });
  it('Dalya 15.5x21.5 -> 4 beds', () => {
    expect(bedsPerLarge(15.5, 21.5).count).toBe(4);
  });
  it('Rejuv golden case 13x24.5 -> 3 beds (matches his 597.222 large)', () => {
    expect(bedsPerLarge(13, 24.5).count).toBe(3);
  });
  it('Gentle Skin 15.5x10.5 -> 8 beds', () => {
    expect(bedsPerLarge(15.5, 10.5).count).toBe(8);
  });
  it('Beauty Bliss 15.5x25 -> 3 beds (2 + 1 rotated in the offcut)', () => {
    expect(bedsPerLarge(15.5, 25).count).toBe(3);
  });
  it('maebelle 15.5x24 -> 3 beds', () => {
    expect(bedsPerLarge(15.5, 24).count).toBe(3);
  });
  it('small-machine 12x18 -> 5 beds (mixed), beating uniform 4', () => {
    expect(bedsPerLarge(12, 18).count).toBe(5);
  });
});
