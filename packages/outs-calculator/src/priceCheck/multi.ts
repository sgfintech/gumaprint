// One supplier reply, several prices.
//
// The bot asks for three items in one message; the supplier answers the way
// people answer on a phone:
//
//   "FC18 25, FC20 28, carrier 18 24.50"
//   "1. 25  2. 28  3. 24.50"
//   "25\n28\n24.50"
//   "Foldcoate 18 - 25 per pc po"
//
// This splits the reply into pieces, decides which asked item each piece is
// about (by name, by the question number, or - last resort - by order), and
// reads the price in that piece with the same parser as a one-item reply.
// Anything it is unsure of stays pending with the raw text for the founder.

import { parseSupplierReply, type ParsedPrice, type PriceUnit } from './parse.js';

export interface AskedItem {
  id: number;          // price_check id
  label: string;       // "Foldcoate 18 sand 43x31"
  unit: PriceUnit;     // what we asked for
}

export interface ItemMatch {
  id: number;
  segment: string;
  parsed: ParsedPrice;
  how: 'single' | 'named' | 'numbered' | 'order';
}

// Trade shorthand the founder's suppliers actually type.
const SHORT: Record<string, string> = {
  foldcoat: 'fc|fold\\s*coat(?:e)?|foldcoat(?:e)?',
  foldcoate: 'fc|fold\\s*coat(?:e)?|foldcoat(?:e)?',
  carrier: 'cr|carrier',
  kraft: 'kraft|craft',
  duplex: 'duplex|dpx',
  ivory: 'ivory|iv',
  sbs: 'sbs',
  bristol: 'bristol',
  pvc: 'pvc',
  pet: 'pet',
  acetate: 'acetate',
  corrugated: 'corrugated|corru|korugado',
  carton: 'carton|karton',
};

const SIZE = /\d+(?:\.\d+)?\s*[x×]\s*\d+(?:\.\d+)?/gi;

/** A regex that finds this item in free text: first word (or its shorthand)
 *  plus the first stand-alone number in the label (the thickness / point). */
export function itemPattern(label: string): RegExp {
  const noSize = label.replace(SIZE, ' ');
  const words = noSize.toLowerCase().match(/[a-z]+|\d+(?:\.\d+)?/g) ?? [];
  const first = words.find((w) => /[a-z]/.test(w)) ?? '';
  const num = words.find((w) => /^\d/.test(w));
  const name = SHORT[first] ?? first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return num
    ? new RegExp(`(?:^|[^a-z0-9])(?:${name})\\s*[-#]?\\s*${num.replace('.', '\\.')}(?![0-9])`, 'i')
    : new RegExp(`(?:^|[^a-z0-9])(?:${name})(?![a-z])`, 'i');
}

/** Remove what is not the price: the item's own name + thickness, sheet
 *  sizes like 43x31, and a leading question number "1." / "1)" / "#1". */
function stripNoise(segment: string, label?: string): string {
  // Sizes (43x31), clock times (2pm, 10:30am) and dates (10/2) are not prices.
  let s = segment.replace(SIZE, ' ').replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, ' ').replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, ' ');
  if (label) s = s.replace(itemPattern(label), ' ');
  // Drop a question number only when a price is left after it ("2. 28"),
  // never the price itself ("25. salamat po").
  const dropped = s.replace(LEADING_NUMBER, ' ');
  return /\d/.test(dropped) ? dropped : s;
}

const LEADING_NUMBER = /^\s*(?:#|no\.?\s*)?(\d{1,2})\s*[.)]\s+/i;

/** Split on new lines, semicolons, and commas that are not thousands
 *  separators ("1,250" stays whole). Numbered lists written on one line
 *  ("1. 25 2. 28") are split before each number too. */
export function segments(text: string): string[] {
  return text
    .replace(/\s(?=(?:#|no\.?\s*)?\d{1,2}\s*[.)]\s+\S)/gi, '\n')
    .split(/\n|;|,(?!\d{3}(?!\d))/)
    .map((s) => s.trim())
    .filter((s) => /\d/.test(s));
}

const hasMoney = (s: string) => /\d/.test(s);

export function matchReply(text: string, asked: AskedItem[]): ItemMatch[] {
  const items = [...asked].sort((a, b) => a.id - b.id);
  if (!items.length) return [];

  // One question open: the whole reply is about it.
  if (items.length === 1) {
    const it = items[0];
    const parsed = parseSupplierReply(stripNoise(text, it.label), it.unit);
    return parsed.value == null ? [] : [{ id: it.id, segment: text.trim(), parsed, how: 'single' }];
  }

  const segs = segments(text);
  const out: ItemMatch[] = [];
  const taken = new Set<number>();
  const loose: string[] = [];

  for (const seg of segs) {
    const named = items.filter((it) => itemPattern(it.label).test(seg));
    let it: AskedItem | undefined;
    let how: ItemMatch['how'] = 'named';
    if (named.length === 1) it = named[0];
    else {
      const n = seg.match(LEADING_NUMBER);
      if (n && Number(n[1]) >= 1 && Number(n[1]) <= items.length) { it = items[Number(n[1]) - 1]; how = 'numbered'; }
    }
    if (!it || taken.has(it.id)) { loose.push(seg); continue; }
    const cleaned = stripNoise(seg, it.label);
    if (!hasMoney(cleaned)) { loose.push(seg); continue; }
    const parsed = parseSupplierReply(cleaned, it.unit);
    if (parsed.value == null) { loose.push(seg); continue; }
    out.push({ id: it.id, segment: seg, parsed, how });
    taken.add(it.id);
  }

  // Bare numbers, one per asked item, nothing named: read them in order,
  // but never with high confidence.
  const left = items.filter((it) => !taken.has(it.id));
  if (!out.length && loose.length === items.length) {
    loose.forEach((seg, i) => {
      const it = left[i];
      const parsed = parseSupplierReply(stripNoise(seg, it.label), it.unit);
      if (parsed.value == null) return;
      parsed.confidence = Math.min(parsed.confidence, 0.6);
      parsed.note = [parsed.note, 'matched by order - check it is the right item'].filter(Boolean).join('; ');
      out.push({ id: it.id, segment: seg, parsed, how: 'order' });
    });
  }
  return out;
}
