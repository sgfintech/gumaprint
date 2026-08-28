// R6 (founder-confirmed 2026-08-27): "The running size is an OUTPUT of
// the gang-up, not an input." The real pipeline:
//
//   gang-up (blanks packed on a 15.5-wide strip)
//     -> running size (strip length = whatever the layout needs)
//       -> runnings per large sheet (cut 43x31: halve 31 -> two 15.5-wide
//          strips of 43; divide 43 by the strip length)
//         -> large sheets to buy -> price per piece
//
// Observed strip lengths: 21.5 (Dalya 2-up opposed), 24 (maebelle), 25
// (Beauty Bliss 3-up), 10.5 (Gentle Skin offset 2-up). 12x18 exists as an
// exception (non-15.5 width) - kept possible via stripWidth param.

export interface StripLayout {
  upsPerRunning: number;   // blanks per running sheet (the gang-up result)
  stripLength: number;     // running size length, in - OUTPUT of layout
  stripWidth: number;      // usually 15.5 (31/2)
}

export interface LargeSheetGeometry {
  width: number;  // 31
  length: number; // 43
}

export const LARGE_43x31: LargeSheetGeometry = { width: 31, length: 43 };

export interface StripPlanResult {
  stripsPerLarge: number;      // floor(31 / stripWidth)
  runningsPerLarge: number;    // stripsPerLarge * floor(43 / stripLength)
  outsPerLarge: number;        // runningsPerLarge * upsPerRunning
  offcutLength: number;        // 43 mod stripLength (per strip) - founder
                               // disposition still unconfirmed (other jobs?
                               // same-job labels? waste?)
}

/** How one large sheet converts to running sheets under a given layout. */
export function stripPlan(
  layout: StripLayout,
  large: LargeSheetGeometry = LARGE_43x31,
): StripPlanResult {
  if (layout.stripLength <= 0 || layout.stripWidth <= 0) {
    throw new Error('strip dimensions must be > 0');
  }
  const stripsPerLarge = Math.floor(large.width / layout.stripWidth);
  const cutsPerStrip = Math.floor(large.length / layout.stripLength);
  const runningsPerLarge = stripsPerLarge * cutsPerStrip;
  return {
    stripsPerLarge,
    runningsPerLarge,
    outsPerLarge: runningsPerLarge * layout.upsPerRunning,
    offcutLength: large.length - cutsPerStrip * layout.stripLength,
  };
}

/** R6b (golden case, 2026-08-27): strips can be cut along EITHER
 *  dimension of the large sheet. The Rejuv set's 13x24.5 running fits
 *  only 2 per 43x31 when the 13 is taken from the 31 side - but 3 when
 *  taken from the 43 side (3x13=39 of 43, each strip cut to 24.5 of 31).
 *  The founder's math used 3. Try both orientations, keep the better. */
export function bestStripPlan(
  layout: StripLayout,
  large: LargeSheetGeometry = LARGE_43x31,
): StripPlanResult {
  const a = stripPlan(layout, large);
  const b = stripPlan(layout, { width: large.length, length: large.width });
  return b.runningsPerLarge > a.runningsPerLarge ? b : a;
}

/** Full chain: order qty + layout + wastage (R4) -> large sheets to buy. */
export function largeSheetsForOrder(
  quantityOrdered: number,
  layout: StripLayout,
  extraRunning: number, // R4 flat allowance
  large: LargeSheetGeometry = LARGE_43x31,
): { runningToBuy: number; largeSheets: number; plan: StripPlanResult } {
  const plan = stripPlan(layout, large);
  if (plan.runningsPerLarge <= 0) {
    throw new Error('layout does not fit the large sheet');
  }
  const runningNeeded = Math.ceil(quantityOrdered / layout.upsPerRunning);
  const runningToBuy = runningNeeded + Math.max(0, extraRunning);
  return {
    runningToBuy,
    largeSheets: Math.ceil(runningToBuy / plan.runningsPerLarge),
    plan,
  };
}
