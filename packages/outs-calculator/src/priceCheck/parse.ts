// Reading a supplier's price reply.
//
// The text path of Price Intelligence (docs/PRICE-INTELLIGENCE-PLAN, step 4):
// the bot asks "Magkano po ngayon ang Foldcoate 18, 43x31, per ream?" and the
// supplier types back whatever they type back - "1250", "P1,250 per ream",
// "25/sheet", "25 pesos each po", "1,250 ream 500s". This turns that into a
// number, a unit, and a confidence the founder can see before he approves.
//
// Nothing here is clever on purpose. A wrong parse becomes a PROPOSED price
// with a low confidence and the raw text next to it; the founder decides.

export type PriceUnit = 'sheet' | 'ream' | 'pc' | 'per_1k' | 'plate' | 'sqin' | 'flat' | 'unknown';

export interface ParsedPrice {
  value: number | null;      // the number as written
  unit: PriceUnit;           // the unit as written (or the unit we asked for)
  perSheet: number | null;   // normalised to per-sheet when a ream size is known
  confidence: number;        // 0..1
  note: string;              // why the confidence is what it is
}

/** Founder 2026-09-26: Foldcoat and most board sells PER PIECE (per sheet);
 *  only book papers sell per ream. A ream is assumed 500 sheets. */
export const SHEETS_PER_REAM = 500;

const UNIT_WORDS: [RegExp, PriceUnit][] = [
  [/\b(per\s*)?(ream|rim)s?\b|\/\s*ream|\/\s*rim/i, 'ream'],
  [/\b(per\s*)?(sheet|sht|pirasong\s*sheet)s?\b|\/\s*sheet|\/\s*sht/i, 'sheet'],
  [/\b(per\s*)?(pc|pcs|piece|pieces|piraso|each|isa)\b|\/\s*pc/i, 'pc'],
  [/\b(per|kada)\s*(1\s*k|1,?000|thousand|libo)\b|\/\s*1k/i, 'per_1k'],
  [/\b(per\s*)?plates?\b|\/\s*plate/i, 'plate'],
  [/\b(per\s*)?(sq\.?\s*in|square\s*inch)/i, 'sqin'],
];

/** Pull the first money-looking number: "P1,250", "₱ 25.50", "1250", "25/sheet". */
function firstNumber(text: string): number | null {
  const cleaned = text.replace(/[₱]/g, ' P ');
  // prefer a number preceded by a peso marker
  const m = cleaned.match(/(?:php|p|peso[s]?)\s*([0-9][0-9,]*(?:\.[0-9]+)?)/i)
    ?? cleaned.match(/([0-9][0-9,]*(?:\.[0-9]+)?)/);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function parseSupplierReply(text: string, askedUnit: PriceUnit): ParsedPrice {
  const t = text.trim();
  const value = firstNumber(t);
  if (value == null) return { value: null, unit: 'unknown', perSheet: null, confidence: 0, note: 'no number in the reply' };

  let unit: PriceUnit = 'unknown';
  for (const [re, u] of UNIT_WORDS) { if (re.test(t)) { unit = u; break; } }

  let confidence = 0.5;
  const notes: string[] = [];
  if (unit === 'unknown') { unit = askedUnit; confidence = 0.55; notes.push(`no unit in the reply - assumed ${askedUnit} (the unit we asked for)`); }
  else if (unit === askedUnit) { confidence = 0.9; notes.push('unit matches what we asked'); }
  else { confidence = 0.7; notes.push(`replied per ${unit}, we asked per ${askedUnit}`); }

  // Several numbers in one reply (a price list, "1250 for FC18 and 1400 for FC20")
  // is not something to trust blindly.
  const numbers = t.match(/[0-9][0-9,]*(?:\.[0-9]+)?/g) ?? [];
  const distinct = new Set(numbers.map((n) => n.replace(/,/g, '')));
  // Sizes like 43x31 or thicknesses like 18 are numbers too; only worry when
  // there is more than one money-sized number.
  const moneyish = [...distinct].map(Number).filter((n) => n >= 3);
  if (moneyish.length > 2) { confidence = Math.min(confidence, 0.4); notes.push(`${moneyish.length} numbers in the reply - which one is the price?`); }

  // Sanity bands per unit - a "sheet" price of 1,250 is almost certainly a ream.
  if (unit === 'sheet' && value > 200) { unit = 'ream'; confidence = Math.min(confidence, 0.5); notes.push('too big for a sheet price - reading it as per ream'); }
  if (unit === 'ream' && value < 100) { confidence = Math.min(confidence, 0.4); notes.push('too small for a ream price'); }

  // "per pc" on paper means per sheet - that is how Foldcoat is sold.
  const perSheet = unit === 'sheet' || unit === 'pc' ? value : unit === 'ream' ? value / SHEETS_PER_REAM : null;
  if (unit === 'ream') notes.push(`per sheet = ${value} / ${SHEETS_PER_REAM} (ream assumed ${SHEETS_PER_REAM} sheets)`);

  return { value, unit, perSheet, confidence, note: notes.join('; ') };
}

/** The question the bot sends. Taglish, polite, one line per item, and it says
 *  what it is. Items are the founder's own names for the stock or process. */
export function composeAsk(supplierName: string | null, items: { label: string; unit: PriceUnit }[]): string {
  const unitWord: Record<PriceUnit, string> = {
    sheet: 'per sheet (per pc)', ream: 'per ream', pc: 'per piece', per_1k: 'per 1,000', plate: 'per plate', sqin: 'per square inch', flat: '', unknown: '',
  };
  const hi = supplierName ? `Good day po${supplierName ? ', ' + supplierName : ''}!` : 'Good day po!';
  const lines = items.map((i, n) => `${n + 1}. ${i.label}${unitWord[i.unit] ? ' — ' + unitWord[i.unit] : ''}`);
  return [
    `${hi} Ito po ang assistant ng GumaPrint (Direct2Consumer Printing).`,
    `Pakibigay po ng current price ninyo para sa:`,
    ...lines,
    `Pwede po i-reply na lang dito ang presyo at unit (hal. "1,250 per ream"). Maraming salamat po!`,
  ].join('\n');
}

/** From a parsed reply to the number the rate book stores. Paper rates are
 *  per large sheet; process rates are in the unit we asked for. */
export function proposedForKey(itemKey: string, askedUnit: PriceUnit, parsed: ParsedPrice): number | null {
  if (parsed.value == null) return null;
  if (itemKey.startsWith('paper:')) return parsed.perSheet;            // rate book = per large sheet (per pc or per ream / 500)
  if (parsed.unit === askedUnit || parsed.unit === 'unknown') return parsed.value;
  return null;                                                          // replied in a unit we cannot convert
}

/** One polite nudge when a price question has gone unanswered for a day. */
export function composeReminder(contact: string | null, labels: string[]): string {
  return [
    `Good day po${contact ? ', ' + contact : ''}! Paalala lang po mula sa assistant ng GumaPrint.`,
    'Pakibigay na lang po ng current price ninyo para sa:',
    ...labels.map((l, i) => `${i + 1}. ${l}`),
    'Kahit isang reply lang po, hal. "FC18 25, FC20 28". Salamat po!',
  ].join('\n');
}
