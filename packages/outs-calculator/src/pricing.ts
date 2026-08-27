// Founder pricing rules as narrated in the GOLDEN CASE (Rejuv set box,
// 2026-08-27) - his current-day method, spoken end to end. Rates live in
// the caller's rate book; these functions encode the SHAPES of the rules.

/** Tiered per-1k charge, driven by ORDER QUANTITY (founder counts "the
 *  first 1k + N succeeding 1ks" off the piece count: a 5,000-pc job =
 *  first 1k + 4 additional). Used for offset running (per color) and
 *  diecutting (flat). */
export function tieredPer1k(
  quantity: number,
  firstPer1k: number,
  succeedingPer1k: number,
): number {
  if (quantity <= 0) return 0;
  const blocks = Math.ceil(quantity / 1000);
  return firstPer1k + Math.max(0, blocks - 1) * succeedingPer1k;
}

/** Offset running cost: per-color tiers x number of colors.
 *  Golden case: 400/color first 1k + 200/color per succeeding 1k,
 *  4 colors, 5,000 pcs -> 1,600 + 3,200 = 4,800. */
export function offsetRunCost(
  quantity: number,
  colors: number,
  firstPerColorPer1k = 400,
  succeedingPerColorPer1k = 200,
): number {
  return (
    tieredPer1k(quantity, firstPerColorPer1k, succeedingPerColorPer1k) * colors
  );
}

/** Plastic lamination: priced per SQUARE INCH of the running-size spread,
 *  applied to the runnings that carry product (founder used the NEEDED
 *  runnings, 1,666.66, not the wastage sheets).
 *  Golden case: 13 x 24.5 = 318.5 sq in x 0.0070 x 1,666.66 = 3,716. */
export function laminationPlasticCost(
  stripLength: number,
  stripWidth: number,
  runningsNeeded: number,
  ratePerSqIn = 0.007,
): number {
  return stripLength * stripWidth * ratePerSqIn * runningsNeeded;
}

/** Diecut: flat tiers on order quantity.
 *  Golden case: 500 first 1k + 200 x 4 = 1,300 for 5,000 pcs. */
export function diecutCost(
  quantity: number,
  firstPer1k = 500,
  succeedingPer1k = 200,
): number {
  return tieredPer1k(quantity, firstPer1k, succeedingPer1k);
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
