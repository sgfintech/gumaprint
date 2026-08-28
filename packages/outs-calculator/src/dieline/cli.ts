// npm run die -- <file.dxf|file.pdf> [--qty 5000] [--material "..."]
//
// Drop any dieline on it - a template download, a blade maker's proof, a
// PDF from a client folder - and get the measured blank, the panel
// structure, how it gangs on 43x31, and (with --qty) a full quote off the
// MEASURED die rather than a predicted blank.

import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { analyzeDxf, analyzePdf, type DielineAnalysis } from './analyze.js';
import { bedsPerLarge } from '../bedPack.js';
import { quoteJob } from '../quote.js';

const file = process.argv[2];
if (!file) { console.error('usage: npm run die -- <file.dxf|file.pdf> [--qty 5000] [--material "Foldcoate 18 sand"]'); process.exit(1); }
const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : undefined; };

let a: DielineAnalysis;
if (extname(file).toLowerCase() === '.dxf') a = analyzeDxf(readFileSync(file, 'utf8'), file);
else a = analyzePdf(readFileSync(file), file);

const pk = bedsPerLarge(a.blankIn.width, a.blankIn.height);
console.log('==================================================');
console.log(' DIELINE  ' + a.source);
console.log('==================================================');
console.log(` Blank      ${a.blankMm.width} x ${a.blankMm.height} mm   (${a.blankIn.width}" x ${a.blankIn.height}")`);
console.log(` Panels     ${a.panelWidthsMm.join(' | ')} mm across a ${a.bodyMm.height} mm body`);
console.log(` Flaps      top ${a.flapsMm.top}  bottom ${a.flapsMm.bottom}  glue ${a.flapsMm.left}  end ${a.flapsMm.right} mm`);
console.log(` Lines      ${a.counts.cut} cut, ${a.counts.crease} crease`);
if (a.labels.length) console.log(` Callouts   ${a.labels.join(', ')}`);
console.log(` GANG-UP    ${pk.count} up on a 43x31 sheet  (${pk.pattern})`);

const qty = Number(arg('qty') ?? 0);
if (qty > 0) {
  const q = quoteJob({
    // The die IS the layout: one blank per out, bed = the measured blank.
    spec: { L: 1, W: 1, H: 1, unit: 'in' },
    quantity: qty,
    material: arg('material') ?? 'Foldcoate 18 sand',
    layout: { upsPerRunning: 1, bedLength: a.blankIn.height, bedWidth: a.blankIn.width },
    newDie: false,
  });
  console.log('--------------------------------------------------');
  console.log(` Quote for ${qty.toLocaleString()} pcs off THIS die (existing blade):`);
  console.log(`   ${q.largeSheetsToBuy} large sheets, ${q.runningsPerLarge} up/sheet`);
  for (const l of q.lines) console.log(`   ${l.name.padEnd(20)} P${l.amount.toLocaleString('en-PH')}`);
  console.log(`   TOTAL P${q.totalCost.toLocaleString('en-PH')}  ->  P${q.quotePerPc.toFixed(2)} per pc`);
  if (q.staleRateWarnings.length) console.log(`   ! stale: ${q.staleRateWarnings.join('; ')}`);
}
console.log('==================================================');
