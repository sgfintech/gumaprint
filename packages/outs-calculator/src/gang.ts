import type { GangResult, Sheet } from './types.js';

/** Grid gang of a rectangular footprint on a sheet, both orientations.
 *  v0.1: bounding-box packing with a uniform margin. The Kensotakara die
 *  interleaves two blanks head-to-toe so tightly their bounding boxes
 *  touch (21.33 in used of 21.5) — bounding boxes reproduce outs=2 there,
 *  but a future corpus job may require true flap-interleave modeling;
 *  when one does, it gets its own rule with a test, not a guess. */
export function gangOnSheet(
  footprintW: number,
  footprintH: number,
  sheet: Sheet,
  opts: { margin?: number; allowRotate?: boolean } = {},
): GangResult {
  // Default edge margin = 0.08 in: the TIGHTEST margin measured on the
  // Kensotakara die (top tip 0.107, bottom 0.08 from the sheet edge; side
  // margins were looser, 0.19-0.75). At 0.1 the die's own 2-up would not
  // fit - the founder runs tighter than a cautious default. CONFIRM.
  const margin = opts.margin ?? 0.08;
  const allowRotate = opts.allowRotate ?? true;
  const availW = sheet.width - 2 * margin;
  const availH = sheet.height - 2 * margin;

  const fit = (w: number, h: number) => ({
    across: Math.max(0, Math.floor(availW / w)),
    down: Math.max(0, Math.floor(availH / h)),
  });

  const upright = fit(footprintW, footprintH);
  const uprightOuts = upright.across * upright.down;

  let best: GangResult = {
    outs: uprightOuts, across: upright.across, down: upright.down,
    rotated: false, sheet,
  };

  if (allowRotate) {
    const rot = fit(footprintH, footprintW);
    const rotOuts = rot.across * rot.down;
    if (rotOuts > best.outs) {
      best = { outs: rotOuts, across: rot.across, down: rot.down, rotated: true, sheet };
    }
  }
  return best;
}

/** The founder's running sizes derived from the supplier's 43x31 large
 *  sheet. Quarter sheet confirmed in use by the Kensotakara die
 *  (15.5 x 21.5). Halves included as candidates pending founder input. */
export const SHEET_43x31: Sheet = { width: 31, height: 43, name: '43x31 large sheet' };
export const QUARTER_43x31: Sheet = { width: 15.5, height: 21.5, name: 'quarter of 43x31' };
export const HALF_43x31_LONG: Sheet = { width: 15.5, height: 43, name: 'half of 43x31 (long)' };
export const HALF_43x31_WIDE: Sheet = { width: 31, height: 21.5, name: 'half of 43x31 (wide)' };

/** Outs per LARGE sheet when ganging on a cut-down running size. */
export function outsPerLargeSheet(outsPerRun: number, runsPerLarge: number): number {
  return outsPerRun * runsPerLarge;
}
