// Box Library commands (Node only - this file touches the disk).
//
//   npm run library:import-blocks -- docs/corpus/workbook-blocks-2026-09-25.json
//   npm run library:import-quotes -- docs/library.json
//   npm run library:add -- --product "cake box" --size "10x10x5" --qty 1000 --price 55 --source "quote:Client.pdf" --material "FC20"
//   npm run library:find -- "cake box" 10x10x5 1000
//   npm run library:index
//
// The library lives in docs/box-library/box-library.json; INDEX.md beside it
// is regenerated on every write so the human view never drifts from the data.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  emptyLibrary, addEntry, makeEntry, renderIndex, findComparables, parseSize, classifyFamily,
  type BoxLibrary, type BoxEntry,
} from './boxLibrary.js';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '../../..');
const LIB = resolve(ROOT, 'docs/box-library/box-library.json');
const INDEX = resolve(ROOT, 'docs/box-library/INDEX.md');

function load(): BoxLibrary {
  if (!existsSync(LIB)) return emptyLibrary();
  return JSON.parse(readFileSync(LIB, 'utf8')) as BoxLibrary;
}
function save(lib: BoxLibrary): void {
  lib.generated = new Date().toISOString();
  mkdirSync(dirname(LIB), { recursive: true });
  writeFileSync(LIB, JSON.stringify(lib, null, 1) + '\n');
  writeFileSync(INDEX, renderIndex(lib) + '\n');
}
const flag = (args: string[], name: string): string | undefined => {
  const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined;
};

/** A parsed workbook block (docs/corpus/workbook-blocks-*.json) -> entry. */
function fromBlock(b: Record<string, any>, ref: string): Omit<BoxEntry, 'id' | 'addedAt'> | null {
  if (!b.quantity || !b.price_per_pc) return null;
  const title = String(b.title ?? '');
  const sizeTxt = String(b.size ?? '');
  // A "size" like "26 X 34" in a block title is the PARENT sheet, not the box.
  const parentM = sizeTxt.match(/^(?:.*?\b)?(\d{2}(?:\.\d+)?)\s*[xX]\s*(\d{2}(?:\.\d+)?)\s*$/) && !/x.*x/i.test(sizeTxt) ? sizeTxt.match(/(\d{2}(?:\.\d+)?)\s*[xX]\s*(\d{2}(?:\.\d+)?)/) : null;
  const parent = parentM ? `${parentM[1]}x${parentM[2]}` : null;
  const size = parent ? null : parseSize(sizeTxt);
  const product = [title, size ? sizeTxt : ''].filter(Boolean).join(' ').trim() || String(b.sheet);
  const rates = (b.rates ?? {}) as Record<string, { unit?: number; qty?: number }>;
  const finishes: string[] = [];
  if (rates['STAMPING']?.unit) finishes.push('gold stamping');
  if (rates['EMBOSS']?.unit) finishes.push('emboss');
  if (rates['3D LAM']?.unit) finishes.push('3D lamination');
  if (rates['LAMINATION']?.unit) finishes.push('plastic lamination');
  const glued = rates['GLUING']?.unit ? 'glued' : 'unglued';
  return makeEntry({
    product: product.replace(/#REF!/g, '').trim(),
    size: size ? sizeTxt : null,
    qty: Number(b.quantity), pricePerPc: Number(b.price_per_pc),
    total: Number(b.gross ?? b.quantity * b.price_per_pc),
    finishes: [...finishes, glued],
    date: '2022-23',
    source: { kind: 'workbook', ref },
    status: 'historical',
    evidence: {
      parentSheet: parent ?? (b.cuts_per_paper === 1 ? '43x31 (full, or stock bought at running size)' : '43x31'),
      paperPricePerSheet: b.paper_price ?? null,
      cutsPerParent: b.cuts_per_paper ?? null,
      runnings: b.runnings ?? null,
      outs: b.outs ?? null,
      wasteRunnings: b.waste_runnings ?? null,
      totalCost: b.total_cost ?? null,
      net: b.net ?? null,
      markup: b.markup_x ?? null,
      notes: `sheet ${b.sheet} row ${b.row}; CTP ${rates['CTP']?.qty ?? '?'} 1st1k ${rates['1ST 1K']?.qty ?? '?'} succ ${rates['SUCC']?.qty ?? '?'} blade ${rates['BLADE']?.qty ?? '?'} lam/running ${rates['LAMINATION']?.unit ?? '?'} gluing ${rates['GLUING']?.unit ?? 0}`,
    },
    addedBy: 'import-blocks',
  });
}

/** A v1 library.json quotation row -> entry (workbook rows there are the
 *  flat originals of the blocks above; skipped in favour of the richer import). */
function fromQuote(j: Record<string, any>): Omit<BoxEntry, 'id' | 'addedAt'> | null {
  if (!String(j.source ?? '').startsWith('quote:')) return null;
  const qty = Number(String(j.qty ?? '').replace(/[^\d.]/g, ''));
  const price = Number(String(j.price ?? '').replace(/[^\d.]/g, ''));
  if (!qty || !price) return null;
  const fin = String(j.finish ?? '').toLowerCase();
  const finishes: string[] = [];
  if (/gloss/.test(fin)) finishes.push('gloss lamination');
  if (/matte/.test(fin)) finishes.push('matte lamination');
  if (/spot uv/.test(fin)) finishes.push('spot UV');
  if (/gold|foil|stamp/.test(fin)) finishes.push('gold stamping');
  if (/emboss/.test(fin)) finishes.push('emboss');
  return makeEntry({
    product: String(j.product ?? ''), size: j.size_as_written ?? null, qty, pricePerPc: price,
    total: Number(String(j.total ?? '').replace(/[^\d.]/g, '')) || null,
    material: j.material ?? null, finishes, client: j.client ?? null, date: 'quotation (undated in archive)',
    source: { kind: 'quotation', ref: String(j.source) }, status: 'quoted', addedBy: 'import-quotes',
  });
}

const [cmd, ...args] = process.argv.slice(2);
const lib = load();
switch (cmd) {
  case 'import-blocks': {
    const file = resolve(args[0] ?? 'docs/corpus/workbook-blocks-2026-09-25.json');
    const blocks = JSON.parse(readFileSync(file, 'utf8')) as Record<string, any>[];
    let added = 0;
    for (const b of blocks) {
      const e = fromBlock(b, `${b.source}::${b.sheet}::r${b.row}`);
      if (e && addEntry(lib, e).added) added++;
    }
    save(lib); console.log(`imported ${added} new entries from ${blocks.length} blocks; library now ${lib.entries.length}`); break;
  }
  case 'import-quotes': {
    const file = resolve(args[0] ?? 'docs/library.json');
    const v1 = JSON.parse(readFileSync(file, 'utf8')) as { jobs: Record<string, any>[] };
    let added = 0;
    for (const j of v1.jobs) { const e = fromQuote(j); if (e && addEntry(lib, e).added) added++; }
    save(lib); console.log(`imported ${added} quotations; library now ${lib.entries.length}`); break;
  }
  case 'add': {
    const product = flag(args, 'product'); const qty = Number(flag(args, 'qty')); const price = Number(flag(args, 'price'));
    if (!product || !qty || !price) { console.error('usage: add --product "cake box" --size "10x10x5" --qty 1000 --price 55 [--material FC20] [--client Name] [--source "quote:file.pdf"] [--status quoted|won|lost] [--window yes|no] [--style lid-and-base]'); process.exit(1); }
    const e = makeEntry({
      product, size: flag(args, 'size') ?? null, qty, pricePerPc: price,
      material: flag(args, 'material') ?? null, client: flag(args, 'client') ?? null,
      window: flag(args, 'window') ? /^y/i.test(flag(args, 'window')!) : null,
      style: (flag(args, 'style') as any) ?? null, styleConfirmed: !!flag(args, 'style'),
      date: flag(args, 'date') ?? new Date().toISOString().slice(0, 10),
      source: { kind: 'manual', ref: flag(args, 'source') ?? `manual:${new Date().toISOString().slice(0, 10)}` },
      status: (flag(args, 'status') as any) ?? 'quoted', addedBy: flag(args, 'by') ?? 'founder',
    });
    const r = addEntry(lib, e); save(lib);
    console.log(r.added ? `added ${r.entry.id}: ${r.entry.family} ${r.entry.sizeKey ?? '(no size)'} ${r.entry.qty} @ ${r.entry.pricePerPc}` : `already filed as ${r.entry.id}`); break;
  }
  case 'find': {
    const fam = classifyFamily(args[0] ?? '').family; const size = parseSize(args[1]); const qty = args[2] ? Number(args[2]) : undefined;
    const r = findComparables(lib, fam, size, qty);
    console.log(`${fam} — basis: ${r.basis}`);
    for (const e of r.entries.slice(0, 12)) console.log(`  ${e.sizeKey ?? '(no size)'}  ${e.qty.toLocaleString()} pcs  ₱${e.pricePerPc}  ${e.date ?? ''}  ${e.source.kind}${e.client ? ' ' + e.client : ''}`);
    break;
  }
  case 'index': { save(lib); console.log(`index rebuilt: ${lib.entries.length} entries`); break; }
  default:
    console.log('commands: import-blocks <json> | import-quotes <library.json> | add --product .. --size .. --qty .. --price .. | find <family> [size] [qty] | index');
}
