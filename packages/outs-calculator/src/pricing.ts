// Founder pricing rules as narrated in the GOLDEN CASE (Rejuv set box,
// 2026-08-27) - his current-day method, spoken end to end. Rates live in
// the caller's rate book; these functions encode the SHAPES of the rules.

/** Tiered per-1k charge, driven by RUNNING SHEETS (founder correction,
 *  2026-08-27: "It's 1k premium plus another 1k for the remainder 792
 *  running sheets" - the press and diecutter see sheets, not pieces).
 *  Used for offset running (per color) and diecutting (flat). */
export function tieredPer1k(
  runningSheets: number,
  firstPer1k: number,
  succeedingPer1k: number,
): number {
  if (runningSheets <= 0) return 0;
  const blocks = Math.ceil(runningSheets / 1000);
  return firstPer1k + Math.max(0, blocks - 1) * succeedingPer1k;
}

/** Offset running cost: per-color tiers x number of colors, on RUNNING
 *  SHEETS. Golden case corrected: 1,792 runnings = first 1k + 1 more ->
 *  (400 + 200) x 4 colors = 2,400. */
export function offsetRunCost(
  runningSheets: number,
  colors: number,
  firstPerColorPer1k = 400,
  succeedingPerColorPer1k = 200,
): number {
  return (
    tieredPer1k(runningSheets, firstPerColorPer1k, succeedingPerColorPer1k) *
    colors
  );
}

/** Plastic lamination: per SQUARE INCH of the running-size spread,
 *  applied to ALL runnings physically processed (founder correction:
 *  waste sheets get laminated too - "1,792 more or less, actual count
 *  depends on the quality of the process; less waste, higher output").
 *  Rejuv: 13 x 24.5 = 318.5 sq in x 0.0070 x 1,792 = 3,995. */
// Basis re-confirmed by the founder on the clamshell test (2026-09-26, his
// third pass): area = the RUNNING SHEET (22.5 x 18 = 405 sq in for that job,
// not the blank's bounding box), rate 0.007/sq in, count = every FULL running
// sheet bought (4,000 needed + 200 allowance = 4,200 -> 11,886). Terminology,
// his: "waste" is the trim offcut of the 43x31 after the paper cutter - it
// never goes through lamination, press or die, and its cost is already in the
// paper line. The 100-200 extra runnings are the ALLOWANCE, and those are full
// sheets that go through every process.
export function laminationPlasticCost(
  stripLength: number,
  stripWidth: number,
  runningsProcessed: number,
  ratePerSqIn = 0.007,
): number {
  return stripLength * stripWidth * ratePerSqIn * runningsProcessed;
}

/** Diecut: flat tiers on RUNNING SHEETS, subject to a MINIMUM CHARGE
 *  (founder, 2026-08-27: "if the total cost is 700 php... the minimum
 *  charge is applied, which is 800"). This resolves the P100 gap that
 *  stood between the engine and his notepad tally: 1,792 runnings ->
 *  tier 500 + 200 = 700 -> below the floor -> billed 800. */
export const DIECUT_MINIMUM = 850; // founder 2026-09-26 (was 800 on 2026-08-27)

export function diecutCost(
  runningSheets: number,
  firstPer1k = 500,
  succeedingPer1k = 200,
  minimumCharge = DIECUT_MINIMUM,
): number {
  if (runningSheets <= 0) return 0;
  return Math.max(tieredPer1k(runningSheets, firstPer1k, succeedingPer1k), minimumCharge);
}

/** Finish count: yield less damages, ROUNDED TO THE NEAREST 100
 *  (founder, 2026-08-28: "always round up/down to nearest 100").
 *  Golden case: 1,792 runnings x 3 outs = 5,376 yield, less ~5%
 *  damages = 5,107 -> rounds to his 5,100. Delivery counts are always
 *  spoken in hundreds, so the estimate should be too. */
export function estimateFinishCount(
  runningsProcessed: number,
  outsPerRunning: number,
  damageRate = 0.05,
  roundTo = 100,
): number {
  const raw = runningsProcessed * outsPerRunning * (1 - damageRate);
  if (roundTo <= 0) return Math.round(raw);
  return Math.round(raw / roundTo) * roundTo;
}

/** Gold/foil stamping: per FINISHED piece, plus a one-off CLICHE (the
 *  stamping die). From the Beau Mich workbook block (2023): stamping
 *  0.40/pc on 5,175 pcs = 2,070, cliche 500 flat. */
export function stampingCost(
  finishCount: number,
  ratePerPc = 0.4,
): number {
  return finishCount * ratePerPc;
}

/** Embossing: per FINISHED piece plus a one-off emboss die (workbook
 *  shows the die at 450). */
export function embossCost(
  finishCount: number,
  ratePerPc = 0.4,
): number {
  return finishCount * ratePerPc;
}

/** Gluing: per FINISHED piece (finish count = order + overrun actually
 *  produced; golden case glued 5,100 at 0.75 = 3,825). */
export function gluingCost(finishCount: number, ratePerPc = 0.75): number {
  return finishCount * ratePerPc;
}

/** Margin: cost x (1 + margin), rounded UP to the nearest step.
 *  Golden case: 5.258 x 1.5 = 7.887 -> quoted 7.90 (step 0.05). */
export function quotePrice(
  unitCost: number,
  marginPct = 0.5,
  roundStep = 0.05,
): number {
  const raw = unitCost * (1 + marginPct);
  return Math.ceil(raw / roundStep - 1e-9) * roundStep;
}
