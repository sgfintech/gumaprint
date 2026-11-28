// Front Desk parser (PP-001).
//
// Turns a raw Messenger message into intent + whatever spec slots it
// carries. Real inbox openers are terse, Taglish, and often carry the
// whole job in six characters: "hm 4x4x5 1k?".
//
// Deliberately rule-based, not a language model:
//   - it runs in milliseconds, offline, for free, on every inbound
//   - it is inspectable and TESTABLE against the founder's real threads
//   - a wrong number here becomes a wrong PRICE, and the price path must
//     never depend on something that cannot be pinned by a test
// The judgement calls a model IS good at (tone, odd phrasing, artwork
// description) sit downstream, on top of these slots - never under them.

export type Intent =
  | 'price'        // magkano / how much / quotation
  | 'moq'          // minimum order
  | 'sample'       // wants to see or receive a sample
  | 'leadtime'     // kailan matatapos / how long
  | 'greeting'     // hi / hello, nothing else
  | 'followup'     // status of an existing order
  | 'human'        // asked for a person - the bot steps aside
  | 'other';

export type Unit = 'in' | 'cm';

export interface ParsedInquiry {
  intents: Intent[];
  primaryIntent: Intent;
  product?: string;          // 'cake box', 'perfume box', ...
  productKeyword?: string;   // what to search the library with
  L?: number; W?: number; H?: number;
  unit?: Unit;
  unitStated: boolean;       // false = we ASSUMED inches (founder's default)
  quantity?: number;
  material?: string;
  finishes: { lamination?: boolean; goldStamping?: boolean; emboss?: boolean; gluing?: boolean };
  hasArtwork: boolean;       // mentions attached design/label/artwork
  // ---- the founder's second-tier intake (2026-09-25) ----
  /** true = "with window", false = "walang window" said outright. */
  window?: boolean;
  /** Client said they still need a layout made. Distinct from hasArtwork:
   *  "need design" mentions design but means the opposite. */
  needsDesign?: boolean;
  /** A repeat customer with boxes in hand - the one case where material
   *  preference is worth asking instead of applying the standard. */
  existingBoxes?: boolean;
  /** When they need it, verbatim ("Oct 5", "next week", "ASAP"). */
  neededBy?: string;
  raw: string;
}

/** Taglish + English triggers, lowercased, matched as substrings. */
const INTENT_WORDS: [Intent, string[]][] = [
  ['price',    ['magkano', 'mgkano', 'mganu', 'how much', 'hm ', 'hm?', 'h.m', 'price', 'presyo', 'quote', 'quotation', 'pricelist', 'price list', 'rate', 'cost', 'pabili', 'pa quote', 'paquote']],
  ['moq',      ['moq', 'minimum order', 'minimum qty', 'minimum quantity', 'pinakamaliit na order', 'least order']],
  ['sample',   ['sample', 'swatch', 'makita ko', 'pakita', 'picture ng', 'photo ng', 'may ganito ba', 'meron ba kayo']],
  ['leadtime', ['lead time', 'leadtime', 'how long', 'gaano katagal', 'kailan matatapos', 'kelan matatapos', 'ilang araw', 'ilang days', 'how many days', 'ilang linggo', 'ilang weeks', 'how many weeks', 'processing time', 'ang process', 'turnaround', 'rush']],
  // "Can I speak to a human" is the one message a bot must never answer
  // with its own script. Put first so it beats a price word in the same line.
  ['human',    ['human', 'real person', 'live person', 'agent', 'representative', 'speak to someone', 'talk to someone', 'may tao', 'tao po ba', 'makausap', 'kausapin', 'manager', 'owner', 'may-ari']],
  ['followup', ['status', 'update po', 'natapos na', 'nagawa na', 'kamusta na', 'follow up', 'follow-up']],
  ['greeting', ['hi', 'hello', 'good morning', 'good afternoon', 'good evening', 'gud pm', 'gud am', 'maam', "ma'am", 'sir', 'boss']],
];

/** Product vocabulary -> the keyword the 121-job library indexes on. */
const PRODUCTS: [string, string[]][] = [
  ['cake box',       ['cake box', 'cakebox', 'kahon ng cake', 'pastry box', 'pastry', 'bakery box']],
  // His own family names from the quoting workbook and quotations (2026-09-25).
  ['clamshell box',  ['clamshell', 'clam shell']],
  ['cookie box',     ['cookie box', 'cookies box', 'donut box', 'doughnut box']],
  ['choco box',      ['choco box', 'chocolate box', 'tsokolate']],
  ['chipboard box',  ['chipboard', 'rigid box', 'hard box']],
  ['sleeve',         ['sleeve', 'box sleeve', 'sleeves']],
  ['pizza box',      ['pizza box', 'pizza']],
  ['perfume box',    ['perfume', 'pabango', 'cologne', 'fragrance']],
  ['cosmetics box',  ['cosmetic', 'cosmetics', 'skin care', 'skincare', 'serum', 'lotion', 'soap box', 'sabon']],
  ['medicine box',   ['medicine', 'gamot', 'pharma', 'capsule box', 'supplement']],
  ['food box',       ['food box', 'burger box', 'fries box', 'takeout', 'take out', 'lunch box', 'meal box']],
  ['shoe box',       ['shoe box', 'shoebox', 'sapatos']],
  ['gift box',       ['gift box', 'giveaway', 'souvenir box', 'regalo']],
  ['packaging box',  ['packaging', 'packing box', 'box', 'kahon', 'carton']],
  ['sticker',        ['sticker', 'label', 'decal']],
  ['flyer',          ['flyer', 'flier', 'leaflet', 'brochure', 'pamphlet']],
  ['calling card',   ['calling card', 'business card', 'name card']],
  ['tarpaulin',      ['tarpaulin', 'tarp', 'streamer', 'banner']],
];

const MATERIALS: [string, string[]][] = [
  ['Foldcoate 18 sand', ['foldcote 18', 'foldcoate 18', 'fold cote 18', '18 sand', 'foldcote18']],
  ['Foldcoate 20 sand', ['foldcote 20', 'foldcoate 20', 'fold cote 20', '20 sand', 'foldcote20']],
  ['Carrier 18',        ['carrier 18', 'carrier18']],
  ['Carrier 20',        ['carrier 20', 'carrier20']],
];

const has = (hay: string, needles: string[]): boolean => needles.some((n) => hay.includes(n));

/** "1,000" / "1k" / "5K" / "2m" / "1000pcs" -> number. */
function parseCount(raw: string): number {
  const s = raw.replace(/,/g, '').trim().toLowerCase();
  const m = s.match(/^([\d.]+)\s*([km])?$/);
  if (!m) return NaN;
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return NaN;
  if (m[2] === 'k') return n * 1_000;
  if (m[2] === 'm') return n * 1_000_000;
  return n;
}

/** Dimensions. Handles 4x4x5, 4 x 4.2 x 5, L=4 W=4.2 H=5, 10×10×5. */
function parseDims(text: string): { L?: number; W?: number; H?: number; consumed: string[] } {
  const consumed: string[] = [];

  // Labeled form wins - it says which is which.
  const labeled: Record<string, number> = {};
  const labelRe = /\b([lwh])\s*[:=]?\s*(\d+(?:\.\d+)?)/gi;
  for (const m of text.matchAll(labelRe)) {
    labeled[m[1].toLowerCase()] = Number(m[2]);
    consumed.push(m[0]);
  }
  if (labeled.l != null && labeled.w != null && labeled.h != null) {
    return { L: labeled.l, W: labeled.w, H: labeled.h, consumed };
  }

  // Bare AxBxC. The founder's own intake order is L x W x H.
  const triple = text.match(/(\d+(?:\.\d+)?)\s*[x×\*]\s*(\d+(?:\.\d+)?)\s*[x×\*]\s*(\d+(?:\.\d+)?)/i);
  if (triple) {
    consumed.push(triple[0]);
    return { L: Number(triple[1]), W: Number(triple[2]), H: Number(triple[3]), consumed };
  }
  // Two dimensions (flyers, stickers, labels) - no height.
  const pair = text.match(/(\d+(?:\.\d+)?)\s*[x×\*]\s*(\d+(?:\.\d+)?)/i);
  if (pair) {
    consumed.push(pair[0]);
    return { L: Number(pair[1]), W: Number(pair[2]), consumed };
  }
  return { consumed };
}

export function parseInquiry(raw: string): ParsedInquiry {
  const text = raw.toLowerCase();
  const padded = ` ${text} `;

  // ---- intents ----
  const intents: Intent[] = [];
  for (const [intent, words] of INTENT_WORDS) if (has(padded, words)) intents.push(intent);
  // A greeting only counts as THE intent when it is all there is.
  const substantive = intents.filter((i) => i !== 'greeting');
  const primaryIntent: Intent = substantive.includes('human') ? 'human'
    : (substantive[0] ?? (intents.includes('greeting') ? 'greeting' : 'other'));

  // ---- dimensions (pull them out before hunting for quantity) ----
  const dims = parseDims(text);
  let rest = text;
  for (const c of dims.consumed) rest = rest.replace(c, ' ');

  // ---- unit ----
  let unit: Unit | undefined;
  let unitStated = false;
  if (/\b(cm|centimeter|centimetre|cms)\b/.test(text)) { unit = 'cm'; unitStated = true; }
  else if (/\b(in|inch|inches|")\b/.test(text)) { unit = 'in'; unitStated = true; }
  else if (dims.L != null) { unit = 'in'; }   // founder default: suppliers speak inches

  // ---- quantity ----
  let quantity: number | undefined;
  const qtyRe = /([\d.,]+\s*[km]?)\s*(pcs|pc|pieces|piece|pirasa|boxes|box|sets|units|copies)\b/i;
  const qm = rest.match(qtyRe);
  if (qm) {
    const n = parseCount(qm[1]);
    if (Number.isFinite(n)) quantity = n;
  }
  if (quantity == null) {
    // bare "1k" / "5k" / "2m"
    const km = rest.match(/\b([\d.,]+)\s*([km])\b/i);
    if (km) { const n = parseCount(km[1] + km[2]); if (Number.isFinite(n)) quantity = n; }
  }
  if (quantity == null) {
    // a lone large-ish round number, e.g. "... 5000?"
    const bare = rest.match(/\b(\d{3,7})\b/);
    if (bare) { const n = Number(bare[1]); if (n >= 50) quantity = n; }
  }

  // ---- product ----
  let product: string | undefined;
  for (const [name, words] of PRODUCTS) {
    if (has(padded, words)) { product = name; break; }
  }

  // ---- material ----
  let material: string | undefined;
  for (const [name, words] of MATERIALS) if (has(padded, words)) { material = name; break; }

  // ---- second-tier intake ----
  // Window: the PH term is simply "window". "walang window" / "no window"
  // is an answer too, and must not read as "with window".
  let window: boolean | undefined;
  if (/\b(walang|wala|without|no|hindi)\s+(po\s+)?(ng\s+)?window\b/.test(text)) window = false;
  else if (/\bwindow\b/.test(text)) window = true;

  const needsDesign = /\b(need|needs|kailangan|wala|walang|gawa|gawin|make|create|pagawa|pa-design|padesign|magpagawa)\b[^.?!]{0,25}\b(design|layout|artwork)\b/.test(text)
    || /\b(design|layout|artwork)\b[^.?!]{0,15}\b(wala|walang|need|needed|pa)\b/.test(text)
    || undefined;
  const hasArtwork = !needsDesign
    && /\b(design|artwork|art work|layout|label|attached|attachment|dieline|die line|logo)\b/.test(text);

  const existingBoxes = /\b(existing|current|dati|dating|previous|same as before|same box|old box|may sample ako|nauna|reorder|re-order|repeat order)\b/.test(text) || undefined;

  // Deadline: only when the CLIENT states one. Kept verbatim; the founder
  // reads it, the engine never does.
  let neededBy: string | undefined;
  const STANDALONE_WHEN = /^\s*(?:sa\s+|by\s+|on\s+|before\s+|bago\s+)?((?:next|this|end of|end of the|early|late|mid)\s+(?:week|month|year|\w+day)|\d+\s*(?:days?|weeks?|months?|araw|linggo|buwan)(?:\s+from now)?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,?\s*\d{4})?|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|lunes|martes|miyerkules|huwebes|biyernes|sabado|linggo)|tomorrow|bukas|christmas|pasko|new year)\s*(?:po)?\s*[.!]?\s*$/i;
  if (/\b(asap|urgent|rush|agad|ngayon na)\b/.test(text)) neededBy = 'ASAP';
  else if (STANDALONE_WHEN.test(raw)) neededBy = raw.replace(/\s*po\s*[.!]?\s*$/i, '').trim();
  else {
    const dl = raw.match(/\b(?:by|before|on or before|deadline(?: is)?|due|needed? (?:it |them |by |on )?|kailangan(?: ko| namin| po)?(?: ng| sa| by| bago)?|para sa|for)\s+([A-Za-z0-9][^.,!?\n]{2,30})/i);
    if (dl && /\b(\d{1,2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|saturday|sunday|lunes|martes|miyerkules|huwebes|biyernes|sabado|linggo|week|month|tomorrow|bukas|today|ngayon|christmas|pasko|birthday|wedding|event)\b/i.test(dl[1])) {
      neededBy = dl[1].trim();
    }
  }

  return {
    intents,
    primaryIntent,
    product,
    productKeyword: product,
    L: dims.L, W: dims.W, H: dims.H,
    unit, unitStated,
    quantity,
    material,
    finishes: {
      lamination:   /\b(lamina|laminated|matte|matt|glossy|gloss)\b/.test(text) || undefined,
      goldStamping: /\b(gold stamp|gold foil|foil|stamping|hot stamp)\b/.test(text) || undefined,
      emboss:       /\b(emboss|embossed|deboss)\b/.test(text) || undefined,
      gluing:       /\b(glue|glued|gluing|pandikit)\b/.test(text) || undefined,
    },
    hasArtwork,
    window,
    needsDesign,
    existingBoxes,
    neededBy,
    raw,
  };
}
