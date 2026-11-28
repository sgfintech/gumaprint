// The Box Library: every box the shop has ever priced, filed by FAMILY
// (his own product names), STYLE (the construction, when known), and SIZE
// (normalised to inches), with the evidence behind the price.
//
// Why a second library next to docs/library.json: v1 is a flat list of
// 121 priced rows the Worker searches by keyword. It cannot say what a
// "cake box" IS - one-piece or lid-and-base, glued or not - so the engine
// cannot price it. v2 records the construction as a first-class field,
// marked confirmed or assumed, and keeps the layout evidence (parent sheet,
// cuts, outs, waste, cost lines) that turns a past price into a test case.
//
// It grows three ways: workbook imports (the founder's archive), quotation
// imports, and - the one that matters from here on - every quote the founder
// approves in the Front Desk queue. See boxLibraryCli.ts for the commands.
//
// No filesystem in this module. Node callers read/write the JSON.

export type Unit = 'in' | 'cm';
const CM_PER_IN = 2.54;

/** Constructions. `builder` names the engine function that can lay the
 *  blank out; null = the engine cannot price this style yet. */
export const STYLES = [
  { id: 'top-tuck-end-bottom-locked', name: 'top tuck end, bottom locked', pieces: 1, builder: 'styleABlank',
    evidence: 'Kensotakara die, measured 2026-08-27; founder: "THE volume style"' },
  { id: 'lid-and-base', name: 'lid and base (2-piece)', pieces: 2, builder: null,
    evidence: 'founder 2026-09-25: PH cake boxes are lid-and-base, with or without window' },
  { id: 'hinged-tray', name: 'one-piece tray with hinged lid', pieces: 1, builder: null,
    evidence: 'orange cookie-box sample, 2026-08-27 (draft style C)' },
  { id: 'clamshell', name: 'clamshell', pieces: 1, builder: null,
    evidence: 'his quotations use the word: Boncodin, Bartolome, Ganzagan' },
  { id: 'sleeve', name: 'sleeve', pieces: 1, builder: null, evidence: 'workbook "sleeves 15x15x5 cm"; Deo packaging 2D' },
  { id: 'sleeve-and-drawer', name: 'sleeve and drawer', pieces: 2, builder: null, evidence: 'Match Box quotation "FC18 (Sleeve and drawer)"' },
  { id: 'rigid-chipboard', name: 'rigid chipboard box', pieces: 2, builder: null, evidence: 'workbook Chipboard Box blocks' },
  { id: 'corrugated', name: 'corrugated', pieces: 1, builder: null, evidence: 'workbook corrugated shelf box' },
  { id: 'flat', name: 'flat print (sticker/label/flyer)', pieces: 1, builder: null, evidence: '' },
] as const;
export type StyleId = (typeof STYLES)[number]['id'];

/** Product families in HIS vocabulary. `defaultStyle` is what the engine
 *  should assume when a client names the family and nothing else;
 *  `styleConfirmed` says whether he has stated it or we inferred it. */
export interface Family {
  id: string;
  name: string;
  aliases: string[];
  defaultStyle: StyleId | null;
  styleConfirmed: boolean;
  note?: string;
}
export const FAMILIES: Family[] = [
  { id: 'cake-box', name: 'cake box', aliases: ['cake box', 'cakebox', 'kahon ng cake', 'bakery box'],
    defaultStyle: 'lid-and-base', styleConfirmed: true, note: 'founder 2026-09-25; FC 20 standard; window = premium' },
  { id: 'pastry-box', name: 'pastry box', aliases: ['pastry box', 'pastry'],
    defaultStyle: 'lid-and-base', styleConfirmed: false, note: 'workbook family; ran 1 set per 43x31 sheet - lid-and-base OR hinged, founder to confirm' },
  { id: 'cookie-box', name: 'cookie box', aliases: ['cookie box', 'cookies box', 'donut box', 'doughnut box'],
    defaultStyle: 'hinged-tray', styleConfirmed: false, note: 'orange sample; workbook COOKIE BOX 36x36 parent' },
  { id: 'choco-box', name: 'choco box', aliases: ['choco box', 'chocolate box', 'tsokolate'],
    defaultStyle: 'top-tuck-end-bottom-locked', styleConfirmed: false },
  { id: 'clamshell-box', name: 'clamshell box', aliases: ['clamshell', 'clam shell'],
    defaultStyle: 'clamshell', styleConfirmed: true, note: 'his own quotation wording' },
  { id: 'soap-box', name: 'soap box', aliases: ['soap box', 'sabon', 'soap'],
    defaultStyle: 'top-tuck-end-bottom-locked', styleConfirmed: true, note: 'founder 2026-08-27: beauty products = top tuck end, bottom locked' },
  { id: 'perfume-box', name: 'perfume box', aliases: ['perfume', 'pabango', 'cologne', 'fragrance', 'rejuv', 'nwhite', 'kagayaku'],
    defaultStyle: 'top-tuck-end-bottom-locked', styleConfirmed: true },
  { id: 'cosmetics-box', name: 'cosmetics box', aliases: ['cosmetic', 'cosmetics', 'skin care', 'skincare', 'serum', 'scrub', 'lotion', 'cream', 'iskin', 'yippuda', 'eye lash', 'eyelash', 'massager', 'deo'],
    defaultStyle: 'top-tuck-end-bottom-locked', styleConfirmed: true },
  { id: 'medicine-box', name: 'medicine box', aliases: ['medicine', 'gamot', 'pharma', 'capsule', 'supplement', 'condom', 'defense'],
    defaultStyle: 'top-tuck-end-bottom-locked', styleConfirmed: false },
  { id: 'diamond-box', name: 'diamond box', aliases: ['diamond box'], defaultStyle: null, styleConfirmed: false, note: 'workbook DIAMOND BOX 26x17 parent - construction unknown' },
  { id: 'shoe-box', name: 'shoe box', aliases: ['shoe box', 'shoebox', 'sapatos', 'shoexpress'], defaultStyle: 'lid-and-base', styleConfirmed: false },
  { id: 'gift-box', name: 'gift box', aliases: ['gift box', 'giveaway', 'souvenir', 'regalo', 'set box'], defaultStyle: null, styleConfirmed: false },
  { id: 'chipboard-box', name: 'chipboard box', aliases: ['chipboard', 'rigid box', 'hard box', 'scrapbook'], defaultStyle: 'rigid-chipboard', styleConfirmed: false },
  { id: 'corrugated-box', name: 'corrugated box', aliases: ['corrugated', 'corru', 'shelf box', 'pdq'], defaultStyle: 'corrugated', styleConfirmed: false },
  { id: 'sleeve', name: 'sleeve', aliases: ['sleeve', 'sleeves', 'match box', 'matchbox'], defaultStyle: 'sleeve', styleConfirmed: false },
  { id: 'sticker', name: 'sticker', aliases: ['sticker', 'label', 'decal', 'seal'], defaultStyle: 'flat', styleConfirmed: true },
  { id: 'packaging-box', name: 'packaging box', aliases: ['packaging', 'packing box', 'box', 'kahon', 'carton'], defaultStyle: 'top-tuck-end-bottom-locked', styleConfirmed: false, note: 'catch-all' },
];

export function classifyFamily(text: string): { family: string; confidence: 'name' | 'catch-all' } {
  const t = ` ${text.toLowerCase()} `;
  for (const f of FAMILIES) {
    if (f.id === 'packaging-box') continue;
    if (f.aliases.some((a) => t.includes(a))) return { family: f.id, confidence: 'name' };
  }
  return { family: 'packaging-box', confidence: 'catch-all' };
}

export interface Size { L: number; W: number; H: number; unit: Unit; asWritten: string }

/** Parse the wild formats his quotes and workbooks use. Returns null for
 *  2-D items, parent-sheet notations (two numbers >= 15 with no third) and
 *  anything it cannot read - never a guess. */
export function parseSize(asWritten: string | null | undefined): Size | null {
  if (!asWritten) return null;
  const s = asWritten.replace(/[”"″]/g, '"').toLowerCase();
  const unit: Unit = /\bcm\b|cm\s*$|cm[^a-z]/.test(s) ? 'cm' : 'in';
  // labelled: L: 6.3 H: 6.2 W: 2.25  (any order)
  const lab: Record<string, number> = {};
  for (const m of s.matchAll(/\b([lwh])\s*[:=]?\s*(\d*\.?\d+)/g)) lab[m[1]] = Number(m[2]);
  if (lab.l != null && lab.w != null && lab.h != null) return { L: lab.l, W: lab.w, H: lab.h, unit, asWritten };
  // AxBxC
  const m = s.match(/(\d*\.?\d+)\s*[x×*]\s*(\d*\.?\d+)\s*[x×*]\s*(\d*\.?\d+)/);
  if (m) return { L: Number(m[1]), W: Number(m[2]), H: Number(m[3]), unit, asWritten };
  return null;
}

export const inches = (s: Size) => ({
  L: s.unit === 'cm' ? s.L / CM_PER_IN : s.L,
  W: s.unit === 'cm' ? s.W / CM_PER_IN : s.W,
  H: s.unit === 'cm' ? s.H / CM_PER_IN : s.H,
});

/** Size class by the longest inner dimension, in inches. Coarse on purpose:
 *  it is a filing drawer, not a measurement. */
export type SizeClass = 'XS' | 'S' | 'M' | 'L' | 'XL';
export function sizeClass(s: Size): SizeClass {
  const { L, W, H } = inches(s);
  const max = Math.max(L, W, H);
  return max < 3 ? 'XS' : max < 6 ? 'S' : max < 10 ? 'M' : max < 14 ? 'L' : 'XL';
}
/** "10x10x5in" - the key exact-size history is filed under. */
export function sizeKey(s: Size): string {
  const r = (n: number) => String(Math.round(n * 100) / 100);
  return `${r(s.L)}x${r(s.W)}x${r(s.H)}${s.unit}`;
}

export interface Evidence {
  parentSheet?: string | null;
  paperPricePerSheet?: number | null;
  cutsPerParent?: number | null;
  runnings?: number | null;
  outs?: number | null;
  wasteRunnings?: number | null;
  totalCost?: number | null;
  net?: number | null;
  markup?: number | null;
  costLines?: { name: string; amount: number }[];
  notes?: string;
}

export interface BoxEntry {
  id: string;
  family: string;
  familyConfidence: 'name' | 'catch-all';
  style: StyleId | null;
  styleConfirmed: boolean;
  productAsWritten: string;
  size: Size | null;
  sizeKey: string | null;
  sizeClass: SizeClass | null;
  material?: string | null;
  finishes?: string[];
  window?: boolean | null;
  qty: number;
  pricePerPc: number;
  total?: number | null;
  client?: string | null;
  date?: string | null;                 // when priced, if known
  source: { kind: 'workbook' | 'quotation' | 'front-desk' | 'manual'; ref: string };
  status: 'historical' | 'quoted' | 'won' | 'lost';
  evidence?: Evidence;
  addedAt: string;
  addedBy: string;
}

export interface BoxLibrary {
  version: 2;
  generated: string;
  families: Family[];
  styles: typeof STYLES;
  entries: BoxEntry[];
}

export const emptyLibrary = (): BoxLibrary =>
  ({ version: 2, generated: new Date().toISOString(), families: FAMILIES, styles: STYLES, entries: [] });

/** Dedupe key: same source row priced twice is one fact. */
const dedupeKey = (e: BoxEntry) => `${e.source.kind}|${e.source.ref}|${e.qty}|${e.pricePerPc}`;

export function addEntry(lib: BoxLibrary, e: Omit<BoxEntry, 'id' | 'addedAt'> & { addedAt?: string }): { added: boolean; entry: BoxEntry } {
  const full: BoxEntry = { ...e, id: '', addedAt: e.addedAt ?? new Date().toISOString() } as BoxEntry;
  const key = dedupeKey(full);
  const dup = lib.entries.find((x) => dedupeKey(x) === key);
  if (dup) return { added: false, entry: dup };
  full.id = `${full.family}-${lib.entries.length + 1}`;
  lib.entries.push(full);
  return { added: true, entry: full };
}

/** Build an entry from a free-form description + numbers (CLI `add`,
 *  and the Front Desk approval hook). Style comes from the family unless given. */
export function makeEntry(input: {
  product: string; size?: string | null; qty: number; pricePerPc: number;
  material?: string | null; finishes?: string[]; window?: boolean | null; client?: string | null;
  date?: string | null; source: BoxEntry['source']; status?: BoxEntry['status'];
  style?: StyleId | null; styleConfirmed?: boolean; evidence?: Evidence; total?: number | null; addedBy?: string;
}): Omit<BoxEntry, 'id' | 'addedAt'> {
  const { family, confidence } = classifyFamily(input.product + ' ' + (input.size ?? ''));
  const fam = FAMILIES.find((f) => f.id === family)!;
  const size = parseSize(input.size);
  return {
    family, familyConfidence: confidence,
    style: input.style ?? fam.defaultStyle,
    styleConfirmed: input.style ? (input.styleConfirmed ?? false) : fam.styleConfirmed,
    productAsWritten: input.product,
    size, sizeKey: size ? sizeKey(size) : null, sizeClass: size ? sizeClass(size) : null,
    material: input.material ?? null, finishes: input.finishes ?? [], window: input.window ?? null,
    qty: input.qty, pricePerPc: input.pricePerPc, total: input.total ?? input.qty * input.pricePerPc,
    client: input.client ?? null, date: input.date ?? null,
    source: input.source, status: input.status ?? 'historical',
    evidence: input.evidence, addedBy: input.addedBy ?? 'unknown',
  };
}

/** Exact-size history first, then family + size class, then family. */
export function findComparables(lib: BoxLibrary, family: string, size: Size | null, qty?: number): { basis: 'exact-size' | 'size-class' | 'family'; entries: BoxEntry[] } {
  const inFam = lib.entries.filter((e) => e.family === family);
  if (size) {
    const key = sizeKey(size);
    const exact = inFam.filter((e) => e.sizeKey === key);
    if (exact.length) return { basis: 'exact-size', entries: byQty(exact, qty) };
    const cls = sizeClass(size);
    const near = inFam.filter((e) => e.sizeClass === cls);
    if (near.length) return { basis: 'size-class', entries: byQty(near, qty) };
  }
  return { basis: 'family', entries: byQty(inFam, qty) };
}
const byQty = (es: BoxEntry[], qty?: number) =>
  qty ? [...es].sort((a, b) => Math.abs(Math.log(a.qty / qty)) - Math.abs(Math.log(b.qty / qty))) : es;

/** The human index: family -> size -> quantity ladder. */
export function renderIndex(lib: BoxLibrary): string {
  const out: string[] = [];
  out.push('# Box Library — index', '', `_Generated ${lib.generated.slice(0, 10)} from ${lib.entries.length} priced entries. Rebuild with \`npm run library:index\`. Prices are as priced at the time (2022–23 workbook, dated quotations, or Front Desk approvals); the year matters._`, '');
  out.push('## Families and their construction', '', '| family | default style | confirmed? | note |', '|---|---|---|---|');
  for (const f of lib.families) {
    const n = lib.entries.filter((e) => e.family === f.id).length;
    if (!n) continue;
    const st = lib.styles.find((s) => s.id === f.defaultStyle);
    out.push(`| **${f.name}** (${n}) | ${st ? st.name : '— unknown —'}${st && !st.builder ? ' · *engine has no builder yet*' : ''} | ${f.styleConfirmed ? 'founder' : 'assumed'} | ${f.note ?? ''} |`);
  }
  out.push('');
  for (const f of lib.families) {
    const es = lib.entries.filter((e) => e.family === f.id);
    if (!es.length) continue;
    out.push(`## ${f.name}`, '');
    const groups = new Map<string, BoxEntry[]>();
    for (const e of es) {
      const k = e.sizeKey ?? (e.evidence?.parentSheet ? `(no box size — parent ${e.evidence.parentSheet})` : '(no size)');
      groups.set(k, [...(groups.get(k) ?? []), e]);
    }
    const keys = [...groups.keys()].sort();
    out.push('| size | class | qty | ₱/pc | material · finish | outs/sheet · cuts · waste | markup | source |', '|---|---|---|---|---|---|---|---|');
    for (const k of keys) {
      for (const e of groups.get(k)!.sort((a, b) => a.qty - b.qty)) {
        const ev = e.evidence ?? {};
        const lay = [ev.outs != null ? `${ev.outs} out` : null, ev.cutsPerParent != null ? `${ev.cutsPerParent}/parent` : null, ev.wasteRunnings != null && ev.wasteRunnings >= 0 ? `+${Math.round(ev.wasteRunnings)}` : null].filter(Boolean).join(' · ');
        out.push(`| ${k} | ${e.sizeClass ?? ''} | ${e.qty.toLocaleString()} | ${e.pricePerPc} | ${[e.material, ...(e.finishes ?? [])].filter(Boolean).join(' · ')} | ${lay} | ${ev.markup ? '×' + ev.markup : ''} | ${e.source.kind}${e.client ? ' · ' + e.client : ''} |`);
      }
    }
    out.push('');
  }
  return out.join('\n');
}
