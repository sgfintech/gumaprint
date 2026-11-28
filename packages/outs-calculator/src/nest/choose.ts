// Route chooser: which parent sheet, cut how, on which press.
//
// The engine used to assume one answer to all three - 43x31, cut to
// whatever bed the founder named, printed somewhere. That assumption is
// exactly what made the 10x10x5 pastry box come out +44% at 5,000 pcs:
// with one out per sheet and no alternative route, cost stays linear and
// the price cannot fall the way his real ladder falls.
//
// So: enumerate every (parent, split, press) that is physically possible,
// nest the blank into each running sheet, price the route-dependent costs,
// and rank. The tension is real and it is the whole point - smaller
// running sheets often waste less paper but cost more impressions and
// more die-cut passes.

import { nest } from './guillotine.js';
import { PARENT_SHEETS, PRESSES, bedOptions, type ParentSheet, type Press } from './sheets.js';
import { INTERLEAVE_SAVING } from '../stack.js';
import { DEFAULT_RATE_BOOK, type RateBook } from '../rateBook.js';
import { offsetRunCost, diecutCost, laminationPlasticCost } from '../pricing.js';

export interface RouteRequest {
  blankWidth: number;
  blankHeight: number;
  quantity: number;
  material: string;
  colors?: number;
  lamination?: boolean;
  wasteExtraRunning?: number;
  rates?: RateBook;
  /** Price routes the founder has not confirmed. Off by default: an
   *  unconfirmed parent sheet has an ASSUMED paper price. */
  includeCandidates?: boolean;
  /** Allow beds whose rows mesh 180deg so lock flaps interleave (R3).
   *  On by default - it is what he actually does. */
  interleave?: boolean;
  parents?: ParentSheet[];
  presses?: Press[];
}

export interface Route {
  parent: string;
  press: string;
  bed: { width: number; height: number; cols: number; rows: number; rotated: boolean; interleaved: boolean };
  bedsPerParent: number;
  upsPerRunning: number;
  upsPerParent: number;
  nestPattern: string;
  /** Blank bounding-box area landed per parent, over the parent's area.
   *  Can exceed 1 on a meshed bed - that is the point of meshing: the
   *  bounding boxes overlap, the blanks do not. */
  bboxYield: number;
  runningsToBuy: number;
  parentsToBuy: number;
  paperCost: number;
  offsetCost: number;
  diecutCost: number;
  laminationCost: number;
  routeCost: number;
  routeCostPerPc: number;
  confirmed: boolean;
  assumptions: string[];
}

export interface RouteChoice {
  best: Route | null;
  routes: Route[];
  /** What he would have to confirm for a better route to become usable. */
  unlocks: string[];
}

export function chooseRoute(req: RouteRequest): RouteChoice {
  const rates = req.rates ?? DEFAULT_RATE_BOOK;
  const colors = req.colors ?? 4;
  const parents = req.parents ?? PARENT_SHEETS;
  const presses = req.presses ?? PRESSES;

  const basePaper = rates.paperPerLarge[req.material];
  if (!basePaper) throw new Error(`unknown material in rate book: ${req.material}`);
  const base = parents.find((p) => p.confirmed) ?? parents[0];
  const baseArea = base.width * base.height;

  const routes: Route[] = [];
  const unlocks = new Set<string>();

  const saving = (req.interleave ?? true) ? INTERLEAVE_SAVING : 0;

  for (const press of presses) {
    for (const bed of bedOptions(req.blankWidth, req.blankHeight, press, { interleaveSaving: saving })) {
      for (const parent of parents) {
        // How many of THIS bed come out of the parent, guillotine-cut,
        // rotation allowed. This is the step that found his Beaumich 3.
        const pack = nest(parent.width, parent.height, bed.width, bed.height);
        if (pack.count < 1) continue;

        const assumptions: string[] = [];
        const confirmed = parent.confirmed && press.confirmed;
        if (!parent.confirmed) {
          assumptions.push(`parent ${parent.name} is not confirmed with his supplier`);
          unlocks.add(`Does the paper supplier stock ${parent.name}, and at what price per sheet?`);
        }
        if (!press.confirmed) {
          assumptions.push(`press "${press.name}" sheet size is not confirmed`);
          unlocks.add('What maximum sheet size does the 4-colour machine take?');
        }
        const parentArea = parent.width * parent.height;
        const paperRate = parent.name === base.name
          ? basePaper.value
          : Number((basePaper.value * (parentArea / baseArea)).toFixed(4));
        if (parent.name !== base.name) {
          assumptions.push(`paper priced by area from ${base.name} @ ${basePaper.value} -> ${paperRate}/sheet (ASSUMED)`);
        }
        if (press.colors < colors) {
          assumptions.push(`${colors} colours on a ${press.colors}-colour press = ${colors} passes`);
        }
        if (bed.interleaved) {
          assumptions.push(`bed assumes rows mesh 180deg (saves ${saving}" per boundary) - check the flaps interleave`);
        }

        const runningsNeeded = req.quantity / bed.upsPerBed;
        // Allowance in LARGE sheets (rate book) -> runnings via this route's packing.
        const waste = req.wasteExtraRunning ?? rates.allowanceLargeSheets.value * pack.count;
        const runningsToBuyExact = runningsNeeded + waste;
        const runningsToBuy = Math.ceil(runningsToBuyExact);
        const runningsTiered = Math.ceil(runningsNeeded); // tiers on need, not allowance (see quote.ts)
        const parentsExact = runningsToBuyExact / pack.count;
        const parentsToBuy = Math.ceil(parentsExact);

        const paperCost = parentsExact * paperRate;
        const offset = offsetRunCost(runningsTiered, colors, rates.offsetFirstPer1kPerColor.value, rates.offsetSucceedingPer1kPerColor.value);
        const die = diecutCost(runningsTiered, rates.diecutFirstPer1k.value, rates.diecutSucceedingPer1k.value, rates.diecutMinimum.value);
        const lam = (req.lamination ?? true)
          ? laminationPlasticCost(bed.height, bed.width, runningsToBuy, rates.lamPlasticPerSqIn.value)
          : 0;
        const routeCost = paperCost + offset + die + lam;

        routes.push({
          parent: parent.name,
          press: press.name,
          bed: { width: bed.width, height: bed.height, cols: bed.cols, rows: bed.rows, rotated: bed.rotated, interleaved: bed.interleaved },
          bedsPerParent: pack.count,
          upsPerRunning: bed.upsPerBed,
          upsPerParent: bed.upsPerBed * pack.count,
          nestPattern: pack.pattern,
          bboxYield: (bed.upsPerBed * pack.count * req.blankWidth * req.blankHeight) / parentArea,
          runningsToBuy,
          parentsToBuy,
          paperCost: Math.round(paperCost),
          offsetCost: offset,
          diecutCost: die,
          laminationCost: Math.round(lam),
          routeCost: Math.round(routeCost),
          routeCostPerPc: routeCost / req.quantity,
          confirmed,
          assumptions,
        });
      }
    }
  }

  routes.sort((a, b) => a.routeCost - b.routeCost);
  const usable = req.includeCandidates ? routes : routes.filter((r) => r.confirmed);
  const best = usable[0] ?? null;

  // Only surface an unlock if a candidate route actually BEATS the best
  // confirmed one - otherwise it is a question not worth his time.
  const cheapestOverall = routes[0];
  const realUnlocks = best && cheapestOverall && cheapestOverall.routeCost < best.routeCost * 0.98
    ? [...unlocks]
    : [];

  return { best, routes, unlocks: realUnlocks };
}
