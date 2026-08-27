// Sheet planning: from order quantity to sheets bought.
// Founder rule R4 (stated 2026-08-27): wastage allowance is a FLAT count
// of extra running sheets - "always 100-200 running pcs extra" - covering
// every process: offset printing, lamination (plastic or UV), diecut
// (incl. stamping/emboss), and gluing. Flat-not-percentage matches offset
// makeready reality (setup eats sheets regardless of run length).
//
// His own workbooks show the allowance varying by job: Ysquivel 2000-pc
// job = 100 extra running (600 bought vs 500 needed); its 5000-pc block =
// 50 extra; the 31x23 perfume blocks = 33-66 extra. So `extraRunning` is
// a per-job input with a founder-default band, not a constant. Open
// question logged in the spec: does the count scale with the NUMBER of
// processes on the job?

export interface SheetPlanInput {
  quantityOrdered: number;
  outsPerRunning: number;   // from the gang-up
  extraRunning: number;     // R4 wastage allowance, founder default 100-200
  cutsPerPaper: number;     // running sheets per large sheet (2 = halves, 4 = quarters)
}

export interface SheetPlan {
  runningNeeded: number;    // ceil(qty / outs) - zero-waste minimum
  runningToBuy: number;     // + extraRunning
  paperSheets: number;      // large sheets (43x31 etc.) = ceil(runningToBuy / cutsPerPaper)
  piecesYield: number;      // runningToBuy * outs
  surplusPieces: number;    // yield - ordered (over-run headroom)
}

export const WASTE_DEFAULT_MIN = 100; // founder band, running sheets
export const WASTE_DEFAULT_MAX = 200;

export function planSheets(i: SheetPlanInput): SheetPlan {
  if (i.outsPerRunning <= 0) throw new Error('outsPerRunning must be > 0');
  if (i.cutsPerPaper <= 0) throw new Error('cutsPerPaper must be > 0');
  const runningNeeded = Math.ceil(i.quantityOrdered / i.outsPerRunning);
  const runningToBuy = runningNeeded + Math.max(0, i.extraRunning);
  const paperSheets = Math.ceil(runningToBuy / i.cutsPerPaper);
  const piecesYield = runningToBuy * i.outsPerRunning;
  return {
    runningNeeded,
    runningToBuy,
    paperSheets,
    piecesYield,
    surplusPieces: piecesYield - i.quantityOrdered,
  };
}
