import { describe, it, expect } from 'vitest';
import { stackUps, bedLengthFor } from '../src/stack.js';

describe('blank stacking with 180-degree interleave', () => {
  it('Beaumich: 3 blanks of 9.29 fit the 27" bed only when meshed', () => {
    expect(Math.floor(27 / 9.29)).toBe(2);              // bounding boxes: 2
    const s = stackUps(9.29, 27);
    expect(s.ups).toBe(3);                              // meshed: 3 ✓ his layout
    expect(s.interleaved).toBe(true);
    expect(s.pitch).toBeCloseTo(9.0, 2);
  });
  it('Dalya: 2-up needs no interleave', () => {
    const s = stackUps(10.66, 21.5);
    expect(s.ups).toBe(2);
    expect(s.interleaved).toBe(false);
  });
  it('bedLengthFor is the inverse: 3 x 9.29 meshed -> ~27" bed (his exact bed)', () => {
    expect(bedLengthFor(9.29, 3)).toBeCloseTo(26.99, 2);
    expect(stackUps(9.29, bedLengthFor(9.29, 3)).ups).toBe(3);
  });
});
