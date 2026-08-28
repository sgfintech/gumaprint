// How many blanks stack in a bed - the INITIAL GANG-UP step the founder
// calls make-or-break for the quotation.
//
// Confirmed visually on the Beaumich blade file (15.5 x 27, 3-up,
// 2026-08-28): blanks alternate 180 deg - upright, FLIPPED, upright -
// so each pair's lock-flap "arrows" MESH instead of stacking. Bounding
// boxes alone say 2 fit in 27" (3 x 9.29 = 27.87 > 27); the interleave
// makes 3 fit. Getting this wrong buys 50% more paper.
//
// Calibration from his finished layouts (pitch = bedLength / ups):
// Solve n*h - (n-1)*s <= L for s, per MESHED BOUNDARY:
//   Beaumich  3 x 9.29 = 27.87 into 27.0  -> s >= 0.435 per boundary
//   Dalya     2 x 10.66 = 21.32 into 21.5 -> no interleave needed
//   Rejuv     3 x 9.29 into 24.5          -> s >= 1.69 (*)
// (*) the Rejuv blank is smaller than our Style A default estimate for
// its size - a known engine debt (defaults overstate small-box flaps).
// Until per-style refits land, INTERLEAVE_SAVING stays conservative.

export const INTERLEAVE_SAVING = 0.44; // in, per meshed boundary - Beaumich-measured (>= 0.435)

export interface StackResult {
  ups: number;
  pitch: number;        // effective inches consumed per blank
  interleaved: boolean;
}

/** Blanks stacked along a bed's length, alternating 180 deg. */
export function stackUps(
  blankHeight: number,
  bedLength: number,
  saving = INTERLEAVE_SAVING,
): StackResult {
  if (blankHeight <= 0 || bedLength <= 0) return { ups: 0, pitch: 0, interleaved: false };
  const plain = Math.floor(bedLength / blankHeight);
  // n blanks with (n-1) meshed boundaries: n*h - (n-1)*saving <= bedLength
  const meshed = Math.floor((bedLength - saving) / (blankHeight - saving) + 1e-9);
  const ups = Math.max(plain, meshed);
  return {
    ups,
    pitch: ups > 0 ? bedLength / ups : 0,
    interleaved: ups > plain,
  };
}

/** Inverse: the shortest bed that holds `ups` blanks (what the founder's
 *  initial gang-up produces - the bed is an OUTPUT, R6). */
export function bedLengthFor(
  blankHeight: number,
  ups: number,
  saving = INTERLEAVE_SAVING,
): number {
  if (ups <= 0) return 0;
  return Number((ups * blankHeight - (ups - 1) * saving).toFixed(2));
}
