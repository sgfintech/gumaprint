// Vector-PDF dieline reader - zero dependencies, node:zlib only.
//
// This is the one that gets his archive back. Every die he still has as
// a PDF (his own folders, a client's mail, a blade maker's proof) carries
// the exact geometry, and a dieline PDF is a flat content stream: SCN
// sets the colour, m/l/c/h build the path, S strokes it. Red is cut,
// green is crease, everything else is the template's own furniture.

import { inflateSync, inflateRawSync } from 'node:zlib';
import { type Seg, type Role, roleFromRgb, bezier, chain, ptToMm } from './geom.js';

/** How a die marks its intent, in order of reliability:
 *   1. colour   - red cuts, green creases (template generators, CAD exports)
 *   2. dashes   - solid cuts, dashed creases (the older drafting convention,
 *                 and what most Illustrator dies from a blade maker use)
 *  A file that uses neither is still measurable: everything stroked is
 *  treated as cut, which gives the right outline even when it cannot tell
 *  you where the folds are. */
export type RoleSource = 'colour' | 'dash' | 'assumed-cut';

/** Pull every inflatable content stream out of a PDF. */
function contentStreams(buf: Buffer): string[] {
  const s = buf.toString('latin1');
  const out: string[] = [];
  const re = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const start = m.index + m[0].length;
    const end = s.indexOf('endstream', start);
    if (end < 0) continue;
    const raw = Buffer.from(s.slice(start, end), 'latin1');
    let text: string | null = null;
    for (const f of [inflateSync, inflateRawSync]) {
      try { text = f(raw).toString('latin1'); break; } catch { /* not this one */ }
    }
    if (text == null) { const t = raw.toString('latin1'); if (/[\d.]+\s+[\d.]+\s+m\b/.test(t)) text = t; }
    if (text && /[\d.]+\s+[\d.]+\s+m\b/.test(text)) out.push(text);
  }
  return out;
}

type M = [number, number, number, number, number, number]; // a b c d e f
const IDENT: M = [1, 0, 0, 1, 0, 0];
const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5],
];
const apply = (m: M, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

export interface PdfReadResult { segs: Seg[]; roleSource: RoleSource }

interface RawSeg { x1: number; y1: number; x2: number; y2: number; colour: Role | null; dashed: boolean }

export function readPdf(buf: Buffer): PdfReadResult {
  const raw: RawSeg[] = [];
  let sawColourRole = false;
  let sawDash = false;
  for (const src of contentStreams(buf)) {
    const toks = src.match(/\[[^\]]*\]|\/[^\s/[\]<>()]+|<<|>>|[-+]?[\d.]+|[A-Za-z*'"]+/g) ?? [];
    let ctm: M = IDENT;
    const stack: { ctm: M; colouredRole: Role | null; dashed: boolean }[] = [];
    let colouredRole: Role | null = null;   // null = colour said nothing useful
    let dashed = false;
    let cur: [number, number][] = [];       // current subpath, device space
    let path: [number, number][][] = [];    // all subpaths of the current path
    let startPt: [number, number] | null = null;
    const nums: number[] = [];
    const take = (n: number) => nums.splice(Math.max(0, nums.length - n), n);

    for (const t of toks) {
      if (/^[-+]?[\d.]+$/.test(t)) { nums.push(Number(t)); continue; }
      if (t.startsWith('[')) {                       // dash array from `d`
        dashed = /[\d.]/.test(t.slice(1, -1));
        if (dashed) sawDash = true;
        continue;
      }
      if (t.startsWith('/') || t === '<<' || t === '>>') { continue; }
      switch (t) {
        case 'q': stack.push({ ctm, colouredRole, dashed }); break;
        case 'Q': { const s = stack.pop(); if (s) { ctm = s.ctm; colouredRole = s.colouredRole; dashed = s.dashed; } break; }
        case 'cm': { const [a, b, c, d, e, f] = take(6); ctm = mul([a, b, c, d, e, f], ctm); break; }
        case 'RG': case 'SCN': case 'SC': {
          const v = take(3);
          if (v.length === 3) {
            const r = roleFromRgb(v[0], v[1], v[2]);
            colouredRole = r === 'other' ? null : r;
            if (colouredRole) sawColourRole = true;
          } else colouredRole = null;
          break;
        }
        case 'G': { take(1); colouredRole = null; break; }
        case 'K': { take(4); colouredRole = null; break; }
        case 'm': { const [x, y] = take(2); if (cur.length > 1) path.push(cur); cur = [apply(ctm, x, y)]; startPt = cur[0]; break; }
        case 'l': { const [x, y] = take(2); cur.push(apply(ctm, x, y)); break; }
        case 'c': {
          const [x1, y1, x2, y2, x3, y3] = take(6);
          const p0 = cur[cur.length - 1];
          if (p0) {
            const a = apply(ctm, x1, y1), b = apply(ctm, x2, y2), c = apply(ctm, x3, y3);
            cur.push(...bezier(p0[0], p0[1], a[0], a[1], b[0], b[1], c[0], c[1]));
          }
          break;
        }
        case 'v': {
          // current point doubles as the first control point
          const [x2, y2, x3, y3] = take(4);
          const p0 = cur[cur.length - 1];
          if (p0) {
            const b2 = apply(ctm, x2, y2), b3 = apply(ctm, x3, y3);
            cur.push(...bezier(p0[0], p0[1], p0[0], p0[1], b2[0], b2[1], b3[0], b3[1]));
          }
          break;
        }
        case 'y': {
          // final point doubles as the second control point
          const [x1, y1, x3, y3] = take(4);
          const p0 = cur[cur.length - 1];
          if (p0) {
            const b1 = apply(ctm, x1, y1), b3 = apply(ctm, x3, y3);
            cur.push(...bezier(p0[0], p0[1], b1[0], b1[1], b3[0], b3[1], b3[0], b3[1]));
          }
          break;
        }
        case 'h': { if (startPt && cur.length) cur.push(startPt); break; }
        case 're': {
          const [x, y, w, hh] = take(4);
          const r = [apply(ctm, x, y), apply(ctm, x + w, y), apply(ctm, x + w, y + hh), apply(ctm, x, y + hh)];
          path.push([...r, r[0]]);
          break;
        }
        case 'S': case 's': {
          if (t === 's' && startPt && cur.length) cur.push(startPt);
          if (cur.length > 1) path.push(cur);
          for (const sp of path) {
            for (let k = 0; k + 1 < sp.length; k++) {
              raw.push({ x1: sp[k][0], y1: sp[k][1], x2: sp[k + 1][0], y2: sp[k + 1][1], colour: colouredRole, dashed });
            }
          }
          cur = []; path = []; nums.length = 0;
          break;
        }
        case 'f': case 'F': case 'f*': case 'B': case 'B*': case 'b': case 'b*': case 'n': {
          cur = []; path = []; nums.length = 0; break;
        }
        default: nums.length = 0;
      }
    }
  }
  // Decide how to read intent only after seeing the WHOLE file. A die
  // that colours its lines is trusted absolutely: anything uncoloured in
  // such a file is furniture (the template's own header table, dimension
  // arrows) and must not be mistaken for the blank outline. Only a file
  // with no colour coding at all falls back to the dash convention.
  const roleSource: RoleSource = sawColourRole ? 'colour' : sawDash ? 'dash' : 'assumed-cut';
  const roleOf = (r: RawSeg): Role =>
    roleSource === 'colour' ? (r.colour ?? 'other')
    : roleSource === 'dash' ? (r.dashed ? 'crease' : 'cut')
    : 'cut';
  const segs: Seg[] = raw.map((r) => ({
    role: roleOf(r), x1: ptToMm(r.x1), y1: ptToMm(r.y1), x2: ptToMm(r.x2), y2: ptToMm(r.y2),
  }));
  return { segs, roleSource };
}

export const segmentsFromPdf = (buf: Buffer): Seg[] => readPdf(buf).segs;
