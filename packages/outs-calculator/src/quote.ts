// quoteJob(): the whole founder pipeline in one call.
//
//   spec (W/H/L, in|cm) -> Style A blank -> layout (founder-given or
//   auto-estimated) -> bed (OUTPUT of the gang-up, R6) -> runnings needed
//   + R4 waste -> large sheets (R6b both orientations) -> cost components
//   (R7 rule shapes, rates from the RateBook) -> unit cost -> x1.5,
//   rounded up (founder margin rule) -> quote, with stale-rate warnings.
//
// Faithful mode: pass `layout` exactly as the founder ganged it (ups +
// bed) - this reproduces his numbers. Auto mode: omit `layout` and the
// engine estimates via bounding-box strip packing - always labeled
// ESTIMATE until the R5 interleave patterns are fully implemented.

import { type BoxSpec, STYLE_A_DEFAULTS, type StyleAParams } from './types.js';
import { styleABlank } from './styleA.js';
import { clamshellBlank, type ClamshellParams } from './blanks/clamshell.js';
import { bestStripPlan, type StripLayout, LARGE_43x31 } from './strip.js';
import { bedsPerLarge } from './bedPack.js';
import {
  offsetRunCost, laminationPlasticCost, diecutCost, gluingCost,
  stampingCost, embossCost, estimateFinishCount, quotePrice, tieredPer1k,
} from './pricing.js';
import { DEFAULT_RATE_BOOK, type RateBook, staleRatesUsed } from './rateBook.js';
import { chooseRoute, type Route } from './nest/choose.js';

export interface QuoteRequest {
  spec: BoxSpec;
  quantity: number;
  material: string;             // rate-book key for paper
  colors?: number;              // default 4
  lamination?: 'plastic' | 'none';
  gluing?: boolean;             // default true for Style A cartons
  /** A NEW cutting die must be made for this design (default true - a
   *  fresh inquiry needs a blade). Set false for a repeat order whose
   *  die the shop already holds: e.g. the Rejuv golden case, whose die
   *  exists in the archive as "Reina Cosmetics Rejuv Diecut 01_19_23". */
  newDie?: boolean;
  goldStamping?: boolean;       // foil/gold stamping (per pc + cliche)
  emboss?: boolean;             // embossing (per pc + die)
  delivery?: boolean;           // default true (LALAMOVE)
  /** Founder-given layout (faithful mode). Omit for auto-estimate. */
  layout?: { upsPerRunning: number; bedLength: number; bedWidth: number };
  /** Let the nester consider parent sheets and presses he has not yet
   *  confirmed. Off by default. */
  includeCandidateRoutes?: boolean;
  /** Override the spoilage allowance, in RUNNING sheets. Default: the rate
   *  book's allowance in LARGE sheets x runnings per large (founder 2026-09-26:
   *  100 large up to 10,000 pcs). */
  wasteExtraRunning?: number;
  styleParams?: StyleAParams;
  /** Construction. Default 'style-a' (top tuck end, bottom locked). A
   *  clamshell is one hinged piece with no glue - its blank is a different
   *  shape and a different size, so it must never be priced as a carton
   *  (the 2026-09-26 Telegram test job was). */
  style?: 'style-a' | 'clamshell';
  clamshellParams?: ClamshellParams;
  rates?: RateBook;
}

export interface QuoteLine { name: string; detail: string; amount: number }

export interface QuoteResult {
  mode: 'faithful' | 'auto-estimate';
  blank: { widthIn: number; heightIn: number };
  bed: { length: number; width: number };
  upsPerRunning: number;
  runningsNeeded: number;
  runningsToBuy: number;        // physical (ceil), incl. R4 waste
  runningsPerLarge: number;
  bedPattern: string;           // how the beds are cut from the parent
  /** The route the nester picked, in auto mode: parent, bed and press. */
  route?: Route;
  /** What the founder would have to confirm for a cheaper route to open. */
  routeUnlocks?: string[];
  largeSheetsExact: number;     // founder prices paper on the unrounded count
  largeSheetsToBuy: number;
  piecesYield: number;
  finishCountEstimate: number;
  lines: QuoteLine[];
  totalCost: number;
  unitCost: number;
  quotePerPc: number;
  staleRateWarnings: string[];
}

/** Peso convention on a quote line: compute in centavos, then DROP them
 *  (founder's notepad wrote lamination 3,715.83 as 3,715). Rounding to
 *  2dp first keeps float noise from eating a peso (paper computes to
 *  10,749.99996 but is truly 10,750). */
const pesoLine = (amount: number): number => Math.floor(Number(amount.toFixed(2)));

export function quoteJob(req: QuoteRequest): QuoteResult {
  // Rates are INJECTED, never read from disk here. The admin rate book
  // (data/rates.json or Neon) is still what the console and the CLI
  // quote with - they load it and pass it in. Keeping the disk out of
  // this function is what lets the same code price a job inside a
  // Cloudflare Worker, and it stops a gitignored local file from
  // quietly changing what the tests prove.
  const rates = req.rates ?? DEFAULT_RATE_BOOK;
  const colors = req.colors ?? 4;
  const blank = req.style === 'clamshell'
    ? clamshellBlank(req.spec, req.clamshellParams)
    : styleABlank(req.spec, req.styleParams ?? STYLE_A_DEFAULTS);
  // A clamshell has no glue flap; the founder's own costing for one shows
  // GLUING x 0. Only an explicit request turns it on.
  const gluing = req.gluing ?? req.style !== 'clamshell';

  // ---- layout & bed (R6: bed is an output) ----
  let mode: QuoteResult['mode'];
  let ups: number, bedL: number, bedW: number;
  let chosenRoute: Route | undefined;
  let routeUnlocks: string[] = [];
  if (req.layout) {
    mode = 'faithful';
    ({ upsPerRunning: ups, bedLength: bedL, bedWidth: bedW } = req.layout);
  } else {
    // AUTO: hand the blank to the nester, which enumerates every
    // (parent sheet x bed x press) that is physically possible, nests
    // guillotine-cuttably with rotation and 180deg meshing, and ranks by
    // money. The bed that comes back is an OUTPUT (R6).
    mode = 'auto-estimate';
    const choice = chooseRoute({
      blankWidth: blank.totalWidth,
      blankHeight: blank.totalHeight,
      quantity: req.quantity,
      material: req.material,
      colors,
      lamination: (req.lamination ?? 'plastic') === 'plastic',
      wasteExtraRunning: req.wasteExtraRunning,
      rates,
      includeCandidates: req.includeCandidateRoutes,
    });
    chosenRoute = choice.best ?? undefined;
    routeUnlocks = choice.unlocks;
    if (chosenRoute) {
      ups = chosenRoute.upsPerRunning;
      bedW = chosenRoute.bed.width;
      bedL = chosenRoute.bed.height;
    } else {
      // Nothing he has confirmed can run this blank. Fall back to the old
      // bounding-box strip so a number still comes out, and let the
      // caller see there was no real route.
      const stripW = Math.max(LARGE_43x31.width / 2, Math.ceil(blank.totalWidth * 10) / 10);
      const perRow = Math.max(1, Math.floor(stripW / blank.totalWidth));
      let best = { ups: perRow, bedL: Math.ceil(blank.totalHeight * 10) / 10, score: -1 };
      for (let rows = 1; rows <= 4; rows++) {
        const cand = {
          upsPerRunning: perRow * rows,
          stripLength: Math.ceil(blank.totalHeight * rows * 10) / 10,
          stripWidth: stripW,
        } satisfies StripLayout;
        const plan = bestStripPlan(cand);
        if (plan.outsPerLarge > best.score) best = { ups: cand.upsPerRunning, bedL: cand.stripLength, score: plan.outsPerLarge };
      }
      ups = best.ups; bedL = best.bedL; bedW = stripW;
    }
  }

  // R5/R6: beds per large sheet via GUILLOTINE packing WITH ROTATION -
  // the founder's "2 symmetrical + 1 opposite". A uniform packer
  // understates the count (Beaumich: 3 beds, not 2) and would inflate
  // paper cost by 50%.
  const packing = bedsPerLarge(bedW, bedL);
  const plan = bestStripPlan({ upsPerRunning: ups, stripLength: bedL, stripWidth: bedW });
  const runningsPerLarge = chosenRoute
    ? chosenRoute.bedsPerParent
    : Math.max(packing.count, plan.runningsPerLarge);
  if (runningsPerLarge <= 0) throw new Error('layout does not fit the large sheet');

  // ---- sheets (R4 + founder's unrounded-paper habit) ----
  // Allowance is stated in LARGE sheets (100 up to 10,000 pcs) and becomes
  // runnings through the layout: 2 per large -> 200 runnings, 1 -> 100.
  const allowanceWarnings: string[] = [];
  if (req.quantity > rates.allowanceMaxQty.value && req.wasteExtraRunning == null) {
    allowanceWarnings.push(`allowance above ${rates.allowanceMaxQty.value} pcs is not on file - using ${rates.allowanceLargeSheets.value} large sheets; founder said it increases`);
  }
  const waste = req.wasteExtraRunning ?? rates.allowanceLargeSheets.value * runningsPerLarge;
  const runningsNeeded = req.quantity / ups;
  const runningsToBuyExact = runningsNeeded + waste;
  const runningsToBuy = Math.ceil(runningsToBuyExact);
  // Press and diecut TIERS count the runnings the job needs, not the
  // allowance bought on top. Founder, two jobs on 2026-09-26: 1,000-pc
  // clamshell (1,200 runnings bought) = 1st 1k only; 4,000-pc (4,200 bought)
  // = 1st 1k + 3 succeeding. His 2022 workbook sometimes charged the
  // allowance thousand; his 2026 practice does not.
  const runningsTiered = Math.ceil(runningsNeeded);
  const largeSheetsExact = runningsToBuyExact / runningsPerLarge;
  const largeSheetsToBuy = Math.ceil(largeSheetsExact);

  // ---- cost lines (R7 shapes) ----
  const paperRate = rates.paperPerLarge[req.material];
  if (!paperRate) throw new Error(`unknown material in rate book: ${req.material}`);
  const lines: QuoteLine[] = [];
  const paper = largeSheetsExact * paperRate.value;
  lines.push({ name: 'Paper', detail: `${largeSheetsExact.toFixed(3)} large x ${paperRate.value} (${req.material})`, amount: pesoLine(paper) });
  lines.push({ name: 'CTP', detail: `${rates.ctpPerPlate.value} x ${colors} plates`, amount: rates.ctpPerPlate.value * colors });
  const offset = offsetRunCost(runningsTiered, colors, rates.offsetFirstPer1kPerColor.value, rates.offsetSucceedingPer1kPerColor.value);
  lines.push({ name: 'Offset running', detail: `${runningsTiered} runnings needed (${runningsToBuy} bought), ${colors} colors, tiers ${rates.offsetFirstPer1kPerColor.value}/${rates.offsetSucceedingPer1kPerColor.value}`, amount: offset });
  if ((req.lamination ?? 'plastic') === 'plastic') {
    // Founder 2026-09-26: laminate every FULL running sheet bought - the
    // needed count plus the 100-200 allowance runnings - on the running-sheet
    // area at the per-sq-in rate. (Trim offcuts of the parent are not running
    // sheets and are never laminated.) His Aug notepad (Rejuv) counted needed
    // runnings only; the difference is the allowance, ~1% of that job.
    const lam = laminationPlasticCost(bedL, bedW, runningsToBuy, rates.lamPlasticPerSqIn.value);
    // Founder 2026-09-26: every finishing process has a minimum charge (850).
    const lamMin = rates.lamMinimum?.value ?? 0;
    const lamLine = pesoLine(lam);
    lines.push({
      name: 'Plastic lamination',
      detail: `${bedW}x${bedL} running x ${rates.lamPlasticPerSqIn.value}/sq in x ${runningsToBuy} runnings` + (lamLine < lamMin ? ` = ${lamLine} -> MINIMUM ${lamMin} applied` : ''),
      amount: Math.max(lamLine, lamMin),
    });
  }
  const dieTier = tieredPer1k(runningsTiered, rates.diecutFirstPer1k.value, rates.diecutSucceedingPer1k.value);
  const die = diecutCost(runningsTiered, rates.diecutFirstPer1k.value, rates.diecutSucceedingPer1k.value, rates.diecutMinimum.value);
  const dieDetail = die > dieTier
    ? `${runningsTiered} runnings needed, tiers ${rates.diecutFirstPer1k.value}/${rates.diecutSucceedingPer1k.value} = ${dieTier} -> MINIMUM ${rates.diecutMinimum.value} applied`
    : `${runningsTiered} runnings needed, tiers ${rates.diecutFirstPer1k.value}/${rates.diecutSucceedingPer1k.value}`;
  lines.push({ name: 'Diecut', detail: dieDetail, amount: die });
  if (req.newDie ?? true) {
    lines.push({ name: 'Blade (new die)', detail: `one-off cutting die for the ${bedW}x${bedL} layout`, amount: rates.bladeNewDie.value });
  }
  const finish = estimateFinishCount(runningsToBuy, ups, rates.damageRate.value, rates.finishRoundTo.value);
  if (gluing) {
    const glue = gluingCost(finish, rates.gluingPerPc.value);
    lines.push({ name: 'Gluing', detail: `${finish} finish count x ${rates.gluingPerPc.value}`, amount: pesoLine(glue) });
  }
  if (req.goldStamping) {
    const st = pesoLine(stampingCost(finish, rates.stampingPerPc.value));
    const stMin = rates.stampingMinimum?.value ?? 0;
    lines.push({ name: 'Gold stamping', detail: `${finish} pcs x ${rates.stampingPerPc.value}` + (st < stMin ? ` = ${st} -> MINIMUM ${stMin} applied` : ''), amount: Math.max(st, stMin) });
    lines.push({ name: 'Stamping cliche', detail: 'one-off die (band 900-1200 by stamping area)', amount: rates.stampingCliche.value });
  }
  if (req.emboss) {
    const em = pesoLine(embossCost(finish, rates.embossPerPc.value));
    const emMin = rates.embossMinimum?.value ?? 0;
    lines.push({ name: 'Emboss', detail: `${finish} pcs x ${rates.embossPerPc.value}` + (em < emMin ? ` = ${em} -> MINIMUM ${emMin} applied` : ''), amount: Math.max(em, emMin) });
    lines.push({ name: 'Emboss die', detail: 'one-off die', amount: rates.embossDie.value });
  }
  if (req.delivery ?? true) {
    lines.push({ name: 'Delivery (LALAMOVE)', detail: 'flat', amount: rates.deliveryLalamove.value });
  }

  const totalCost = lines.reduce((a, l) => a + l.amount, 0);
  const unitCost = totalCost / req.quantity;
  const quote = quotePrice(unitCost, rates.marginPct.value, rates.quoteRoundStep.value);

  return {
    mode,
    blank: { widthIn: blank.totalWidth, heightIn: blank.totalHeight },
    bed: { length: bedL, width: bedW },
    upsPerRunning: ups,
    runningsNeeded,
    runningsToBuy,
    runningsPerLarge,
    bedPattern: chosenRoute?.nestPattern ?? packing.pattern,
    route: chosenRoute,
    routeUnlocks: routeUnlocks.length ? routeUnlocks : undefined,
    largeSheetsExact,
    largeSheetsToBuy,
    piecesYield: runningsToBuy * ups,
    finishCountEstimate: finish,
    lines,
    totalCost,
    unitCost,
    quotePerPc: quote,
    staleRateWarnings: staleRatesUsed(rates, req.material, {
      lamination: (req.lamination ?? 'plastic') === 'plastic',
      gluing,
      stamping: !!req.goldStamping,
      emboss: !!req.emboss,
      delivery: req.delivery ?? true,
    }).concat(allowanceWarnings),
  };
}

export { tieredPer1k };
