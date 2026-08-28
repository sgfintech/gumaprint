// DXF dieline reader.
//
// Why this exists: the founder lost "tons of files, layout, actual
// gangups" during his 2-3 year layoff. Every die he ever made still
// exists somewhere as a DXF or a vector PDF - in his archive, in a blade
// maker's mail, in a template download. A reader turns any of them back
// into a blank the gang-up engine can lay out.
//
// The dialect in the wild is deliberately ancient: AC1006 (AutoCAD R10),
// LINE + ARC + TEXT only, on layers named cut / crease / dimensions, with
// the universal die colours (1 = red = cut, 3 = green = crease). No
// polylines, no blocks, no splines. That is a two-hour parser, not a
// subscription.

export interface DxfLine { kind: 'line'; layer: string; color: number; x1: number; y1: number; x2: number; y2: number }
export interface DxfArc { kind: 'arc'; layer: string; color: number; cx: number; cy: number; r: number; a1: number; a2: number }
export interface DxfText { kind: 'text'; layer: string; color: number; x: number; y: number; height: number; text: string }
export type DxfEntity = DxfLine | DxfArc | DxfText;

/** Read the (code, value) pair stream. */
function pairs(src: string): [number, string][] {
  const raw = src.split(/\r?\n/);
  const out: [number, string][] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const code = Number(raw[i].trim());
    if (!Number.isFinite(code)) continue;
    out.push([code, raw[i + 1] ?? '']);
  }
  return out;
}

export function parseDxf(src: string): DxfEntity[] {
  const ps = pairs(src);
  const ents: DxfEntity[] = [];
  let i = 0;
  // seek ENTITIES
  while (i < ps.length && !(ps[i][0] === 2 && ps[i][1].trim() === 'ENTITIES')) i++;
  i++;
  let cur: { type: string; v: Map<number, string> } | null = null;
  const flush = () => {
    if (!cur) return;
    const n = (c: number, d = 0) => { const s = cur!.v.get(c); return s == null ? d : Number(s); };
    const layer = (cur.v.get(8) ?? '').trim();
    const color = n(62, 0);
    if (cur.type === 'LINE') ents.push({ kind: 'line', layer, color, x1: n(10), y1: n(20), x2: n(11), y2: n(21) });
    else if (cur.type === 'ARC') ents.push({ kind: 'arc', layer, color, cx: n(10), cy: n(20), r: n(40), a1: n(50), a2: n(51) });
    else if (cur.type === 'TEXT') ents.push({ kind: 'text', layer, color, x: n(10), y: n(20), height: n(40), text: (cur.v.get(1) ?? '').trim() });
    cur = null;
  };
  for (; i < ps.length; i++) {
    const [code, val] = ps[i];
    const v = val.trim();
    if (code === 0) {
      flush();
      if (v === 'ENDSEC' || v === 'EOF') break;
      cur = { type: v, v: new Map() };
    } else if (cur && !cur.v.has(code)) {
      cur.v.set(code, val);
    }
  }
  flush();
  return ents;
}
