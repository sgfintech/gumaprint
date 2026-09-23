// Quote CLI - run a founder-grade quote from the terminal.
//
//   npm run demo                          (golden-case Rejuv example)
//   npx tsx src/cli.ts --L 3.5 --W 2.36 --H 4.14 --unit in --qty 5000 \
//       --material "golden-case paper" --ups 3 --bedL 24.5 --bedW 13
//
// Omit --ups/--bedL/--bedW for auto-estimate mode (labeled as such).

import { quoteJob, type QuoteRequest } from './quote.js';
import { anomalyCheck } from './library.js';
import { loadLibrary } from './libraryFs.js';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const req: QuoteRequest = {
  spec: {
    L: Number(arg('L') ?? 3.5),
    W: Number(arg('W') ?? 2.36),
    H: Number(arg('H') ?? 4.14),
    unit: (arg('unit') ?? 'in') as 'in' | 'cm',
  },
  quantity: Number(arg('qty') ?? 5000),
  material: arg('material') ?? 'golden-case paper',
  colors: Number(arg('colors') ?? 4),
  wasteExtraRunning: Number(arg('waste') ?? 125),
};
if (process.argv.includes('--stamping')) req.goldStamping = true;
if (process.argv.includes('--existing-die')) req.newDie = false;
if (process.argv.includes('--emboss')) req.emboss = true;
const ups = arg('ups');
if (ups) {
  req.layout = {
    upsPerRunning: Number(ups),
    bedLength: Number(arg('bedL')),
    bedWidth: Number(arg('bedW')),
  };
}

const q = quoteJob(req);
const peso = (n: number) => 'P' + n.toLocaleString('en-PH', { maximumFractionDigits: 2 });

console.log('==================================================');
console.log(' GUMAPRINT QUOTE' + (q.mode === 'auto-estimate' ? '  [AUTO-ESTIMATE LAYOUT]' : ''));
console.log('==================================================');
console.log(` Spec: L${req.spec.L} x W${req.spec.W} x H${req.spec.H} ${req.spec.unit}, qty ${req.quantity.toLocaleString()}`);
console.log(` Blank: ${q.blank.widthIn.toFixed(2)} x ${q.blank.heightIn.toFixed(2)} in`);
console.log(` Bed (running size): ${q.bed.width} x ${q.bed.length} in, ${q.upsPerRunning} outs`);
console.log(` Bed cutting: ${q.runningsPerLarge} beds per 43x31 (${q.bedPattern})`);
console.log(` Runnings: need ${q.runningsNeeded.toFixed(2)} + waste -> buy ${q.runningsToBuy} (${q.runningsPerLarge}/large)`);
console.log(` Large sheets (43x31): ${q.largeSheetsExact.toFixed(3)} -> buy ${q.largeSheetsToBuy}`);
console.log(` Yield ${q.piecesYield.toLocaleString()} pcs; finish est ${q.finishCountEstimate.toLocaleString()}`);
console.log('--------------------------------------------------');
for (const l of q.lines) console.log(` ${l.name.padEnd(20)} ${peso(l.amount).padStart(12)}   ${l.detail}`);
console.log('--------------------------------------------------');
console.log(` TOTAL PROD COST      ${peso(q.totalCost).padStart(12)}`);
console.log(` Unit cost            ${q.unitCost.toFixed(3).padStart(12)}`);
console.log(` QUOTE PER PIECE      ${peso(q.quotePerPc).padStart(12)}   (margin x1.5, rounded up)`);
if (q.staleRateWarnings.length) {
  console.log('--------------------------------------------------');
  console.log(' STALE RATES - reconfirm before committing:');
  for (const w of q.staleRateWarnings) console.log('  ! ' + w);
}
try {
  const lib = loadLibrary();
  const kw = arg('like') ?? 'box';
  // Pass the SIZE. Without it the guard falls back to the keyword band
  // - P4 to P75 for "perfume box" - which approves anything at all.
  const sizeStr = `${req.spec.L}x${req.spec.W}x${req.spec.H}`;
  const band = anomalyCheck(lib, kw, req.quantity, q.quotePerPc, sizeStr);
  if (band.verdict !== 'no-data') {
    console.log('--------------------------------------------------');
    console.log(` Anomaly guard vs ${band.comparables} similar historical jobs ("${kw}"):`);
    console.log(`   band ${peso(band.minPricePerPc)} - ${peso(band.maxPricePerPc)} per pc -> ${band.verdict.toUpperCase()}`);
  }
} catch { /* library optional */ }
console.log('==================================================');
