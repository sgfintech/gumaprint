// The clamshell blank - built from the founder's own Illustrator gang-up
// (2026-09-26, the Telegram test job: 6.3 x 6.2 x 2.5, "43x31 large paper,
// 2 outs only"). First construction in this package that did not come
// from a die file: it came from him drawing it for a real inquiry, which
// is exactly the path the gang-up plan (docs/GANGUP-ENGINE-PLAN) said
// construction knowledge would arrive by.
//
// What the drawing shows, top to bottom, one blank:
//
//        [c]  lid FRONT wall (H)   [c]
//        [s]  LID top  (W x L)     [s]        s = side wall, H wide
//        [c]  HINGE = back wall (H)[c]        c = corner flap, H x H
//   [f]  [s]  BASE bottom (W x L)  [s]  [f]   f = outer lock flap, H wide, L long
//        [ ]  base FRONT wall (H + lock tab)
//
// One piece. Hinge on the long side (his words), front locked. No glue.
// Width  = W + 2H (side walls) + 2H (outer lock flaps on the base)
// Height = H (lid front) + L + H (hinge) + L + H (base front) + lock tab
//
// 6.3 x 6.2 x 2.5 -> 16.2 x 20.1 in. On 43x31 that is 2 up either way
// (43/20.1 = 2, 31/16.2 = 1) - his "2 outs only". The measured proportions
// in his drawing (panel 150 px : wall 58 px : panel 146 px) agree with
// L : H : W to within a pixel, so the wall depth is H, not a fitted number.

import { type BoxSpec, toInches } from '../types.js';

export interface ClamshellParams {
  /** Depth of the front lock tab past the base front wall. Not measured
   *  yet - his drawing's base front reads a touch taller than the lid
   *  front (62 px vs 56 px at ~24 px/in). Founder to confirm. */
  lockTabDepth: number;
  /** Which finished dimension the hinge runs along. Founder: long side. */
  hingeAlong: 'L' | 'W';
}

export const CLAMSHELL_DEFAULTS: ClamshellParams = {
  lockTabDepth: 0.25,
  hingeAlong: 'L',
};

export interface ClamshellBlank {
  style: 'clamshell';
  /** Panel across the hinge (hinge runs along this edge). */
  hingeEdge: number;
  /** The other panel dimension. */
  depthEdge: number;
  wall: number;               // = H
  lockTabDepth: number;
  /** Row heights top to bottom, for the renderer and the fold model. */
  rows: { name: string; height: number }[];
  /** Column widths left to right at the widest row (the base row). */
  cols: { name: string; width: number }[];
  totalWidth: number;
  totalHeight: number;
}

export function clamshellBlank(spec: BoxSpec, params: ClamshellParams = CLAMSHELL_DEFAULTS): ClamshellBlank {
  const L = toInches(spec.L, spec.unit);
  const W = toInches(spec.W, spec.unit);
  const H = toInches(spec.H, spec.unit);
  // The hinge runs along the long side: that edge lies ACROSS the blank
  // (it is the shared crease between lid top and base bottom), and the
  // other dimension runs down the blank through both panels.
  const hingeEdge = params.hingeAlong === 'L' ? Math.max(L, W) : Math.min(L, W);
  const depthEdge = params.hingeAlong === 'L' ? Math.min(L, W) : Math.max(L, W);

  const rows = [
    { name: 'lid front wall', height: H },
    { name: 'lid top', height: depthEdge },
    { name: 'hinge / back wall', height: H },
    { name: 'base bottom', height: depthEdge },
    { name: 'base front wall + lock', height: H + params.lockTabDepth },
  ];
  const cols = [
    { name: 'outer lock flap', width: H },
    { name: 'side wall', width: H },
    { name: 'panel', width: hingeEdge },
    { name: 'side wall', width: H },
    { name: 'outer lock flap', width: H },
  ];
  return {
    style: 'clamshell',
    hingeEdge, depthEdge, wall: H, lockTabDepth: params.lockTabDepth,
    rows, cols,
    totalWidth: cols.reduce((a, c) => a + c.width, 0),
    totalHeight: rows.reduce((a, r) => a + r.height, 0),
  };
}
