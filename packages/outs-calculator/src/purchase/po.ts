// Purchase orders to suppliers - paper, board, corrugated, PVC and whatever
// else a job needs. The founder decides and taps; the bot writes the order in
// Taglish, sends it on Telegram, and reads what the supplier answers.
//
// Founder facts (2026-09-26): he buys the materials himself; paper goes
// straight to the press operator running the job; suppliers are paid in
// advance (GCash / bank) or on their own terms.
//
// Pure functions only - the store is in ./store.ts.

export type MaterialCategory = 'paper' | 'corrugated' | 'pvc' | 'other';
export const CATEGORY_LABEL: Record<MaterialCategory, string> = {
  paper: 'Paper / board',
  corrugated: 'Corrugated / carton',
  pvc: 'PVC / window film',
  other: 'Other',          // the placeholder for whatever comes up next
};

export type PayTerms = 'advance' | 'cod' | 'terms' | 'other';
export const PAY_TERMS_LABEL: Record<PayTerms, string> = {
  advance: 'Advance (GCash / bank)',
  cod: 'Cash on delivery',
  terms: 'Credit terms',
  other: 'Other',
};

export interface PoLine {
  category: MaterialCategory;
  label: string;           // "Foldcoate 18 sand"
  size?: string | null;    // "43x31"
  qty: number;
  unit: string;            // "pcs", "sheets", "reams", "rolls", "meters"...
  unitPrice?: number | null;
  note?: string | null;
}

export type PoStatus = 'draft' | 'sent' | 'confirmed' | 'declined' | 'paid' | 'delivered' | 'closed' | 'cancelled';

export const poNumber = (id: number) => 'PO #' + String(id).padStart(4, '0');

export function lineTotal(l: PoLine): number | null {
  return l.unitPrice != null && Number.isFinite(l.unitPrice) ? Math.round(l.qty * l.unitPrice * 100) / 100 : null;
}
export function poTotal(lines: PoLine[]): number | null {
  const t = lines.map(lineTotal);
  return t.every((x) => x != null) ? Math.round((t as number[]).reduce((a, b) => a + b, 0) * 100) / 100 : null;
}

const PESO = (n: number) => '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qtyText = (n: number) => n.toLocaleString('en-PH');

/** The order message. One line per item, where to deliver, when it is
 *  needed, how it will be paid, and what we need back. */
export function composeOrder(o: {
  id: number;
  contact: string | null;
  lines: PoLine[];
  deliverTo: string;
  neededBy: string | null;     // free text or yyyy-mm-dd
  payTerms: PayTerms;
  notes?: string | null;
}): string {
  const hi = o.contact ? `Good day po, ${o.contact}!` : 'Good day po!';
  const items = o.lines.map((l, i) => {
    const what = [l.label, l.size].filter(Boolean).join(' ');
    const price = l.unitPrice != null ? ` @ ${PESO(l.unitPrice)} = ${PESO(lineTotal(l) as number)}` : '';
    return `${i + 1}. ${what} — ${qtyText(l.qty)} ${l.unit}${price}${l.note ? ` (${l.note})` : ''}`;
  });
  const total = poTotal(o.lines);
  const pay: Record<PayTerms, string> = {
    advance: 'Bayad: advance po (GCash / bank). Pakisend po ang total at account details para ma-transfer namin agad.',
    cod: 'Bayad: cash on delivery po.',
    terms: 'Bayad: sa usual terms po natin.',
    other: 'Bayad: pag-usapan po natin.',
  };
  return [
    `${hi} Ito po ang assistant ng GumaPrint (Direct2Consumer Printing).`,
    `ORDER po — ${poNumber(o.id)}`,
    ...items,
    ...(total != null ? [`Total: ${PESO(total)} (sa huling presyo ninyo — pakisabi po kung may nagbago)`] : []),
    `Deliver po sa: ${o.deliverTo}`,
    ...(o.neededBy ? [`Kailangan po: ${prettyDate(o.neededBy)}`] : []),
    pay[o.payTerms],
    ...(o.notes ? [`Note: ${o.notes}`] : []),
    'Pakiconfirm po kung available at kailan ma-deliver. Maraming salamat po!',
  ].join('\n');
}

function prettyDate(s: string): string {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return s;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

// ---- reading what the supplier answers ------------------------------------

export type PoIntent = 'confirm' | 'decline' | 'delivered' | 'info';
export interface PoReading {
  intent: PoIntent;
  eta: string | null;        // the part of the text that says when
  amount: number | null;     // a peso amount they mentioned (total, new price)
  note: string;
}

const DECLINE = /\b(wala(?:ng)?\s*(?:na\s*)?(?:po(?:ng)?\s*)?(?:stock|stocks|available|supply)|out\s*of\s*stock|no\s*stock|ubos\s*na|sold\s*out|hindi\s*(?:po\s*)?(?:kaya|available|pwede))\b/i;
const DELIVERED = /\b(deliver(?:ed)?\s*na|na-?deliver|nai-?deliver|dumating\s*na|received\s*na|na-?receive|naihatid|nahatid\s*na|delivered)\b/i;
const CONFIRM = /\b(ok|okay|oks|okey|sige|noted|copy|confirm(?:ed)?|available|meron|mayroon|go|game|pwede)\b/i;
const WHEN = /\b(bukas|mamaya|today|ngayon|ngayong\s*araw|tomorrow|next\s*week|lunes|martes|miyerkules|huwebes|biyernes|sabado|linggo|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|\d{1,2}\s*(?::\d{2})?\s*(?:am|pm)|\d{1,2}\/\d{1,2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*\d{1,2})\b[^.,;\n]*/i;

export function readPoReply(text: string): PoReading {
  const t = text.trim();
  const when = t.match(WHEN);
  const money = t.replace(/\d+\s*[x×]\s*\d+/g, ' ').match(/(?:₱|php|p)\s*([0-9][0-9,]*(?:\.[0-9]+)?)|([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]+)?|[0-9]{3,}(?:\.[0-9]+)?)/i);
  const amount = money ? Number((money[1] ?? money[2]).replace(/,/g, '')) : null;
  const base = { eta: when ? when[0].trim() : null, amount: amount != null && Number.isFinite(amount) ? amount : null };
  if (DECLINE.test(t)) return { intent: 'decline', ...base, note: 'says not available' };
  if (DELIVERED.test(t)) return { intent: 'delivered', ...base, note: 'says it was delivered - confirm with the operator' };
  if (CONFIRM.test(t) || base.eta) return { intent: 'confirm', ...base, note: base.eta ? `confirmed, delivery: ${base.eta}` : 'confirmed' };
  return { intent: 'info', ...base, note: 'message about the order' };
}

/** Does this message look like it is about an order rather than a price? */
export function looksLikeOrderTalk(text: string): boolean {
  return /\bpo\s*#\s*\d+|\border\b/i.test(text) || DECLINE.test(text) || DELIVERED.test(text);
}

/** One nudge when an order has not been confirmed. */
export function composeOrderReminder(contact: string | null, id: number): string {
  return `Good day po${contact ? ', ' + contact : ''}! Paalala lang po sa ${poNumber(id)} ng GumaPrint — pakiconfirm po kung available at kailan ma-deliver. Salamat po!`;
}
