// Turn any dieline into the two things quoting actually needs: the TRUE
// blank size (what the gang-up packs) and the panel structure (what tells
// you the box it folds into).
//
// R6 stands - the bed is an output. So is the blank: when a real die
// exists we MEASURE it instead of predicting it. The Style A generator is
// only for a design that has no die yet.

import { parseDxf, type DxfEntity } from './dxf.js';
import { readPdf, type RoleSource } from './pdf.js';
import { type Seg, type Role, extentOf, mmToIn, arcPoints, chain } from './geom.js';

export interface DielineAnalysis {
  source: string;
  blankMm: { width: number; height: number };
  blankIn: { width: number; height: number };
  counts: { cut: number; crease: number; other: number };
  panelFoldsMm: number[];
  panelWidthsMm: number[];
  bodyMm: { yMin: number; yMax: number; height: number };
  flapsMm: { top: number; bottom: number; left: number; right: number };
  labels: string[];
  /** How the file marked cut vs crease. 'assumed-cut' means it marked
   *  neither, so the outline is trustworthy but the folds are not. */
  roleSource?: RoleSource;
}

const CUT = /^(cut|cutting|knife|blade|outer|trim)$/i;
const CREASE = /^(crease|creasing|fold|score|bend)$/i;
const near = (a: number, b: number, tol = 0.75) => Math.abs(a - b) <= tol;

/** DXF entities -> segments, using layer name first and colour as backup. */
export function segmentsFromDxf(ents: DxfEntity[]): Seg[] {
  const out: Seg[] = [];
  for (const e of ents) {
    if (e.kind === 'text') continue;
    const role: Role = CUT.test(e.layer) ? 'cut'
      : CREASE.test(e.layer) ? 'crease'
      : e.color === 1 ? 'cut' : e.color === 3 ? 'crease' : 'other';
    if (e.kind === 'line') out.push({ role, x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2 });
    else out.push(...chain(arcPoints(e.cx, e.cy, e.r, e.a1, e.a2), role));
  }
  return out;
}

export function analyzeSegments(all: Seg[], source: string, labels: string[] = []): DielineAnalysis {
  const die = all.filter((s) => s.role !== 'other');
  if (!die.length) throw new Error(`${source}: no cut/crease geometry found (is this a dieline?)`);
  const cut = die.filter((s) => s.role === 'cut');
  const crease = die.filter((s) => s.role === 'crease');

  const b = extentOf(die);
  const width = b.maxX - b.minX, height = b.maxY - b.minY;

  // Panel folds: vertical creases running (almost) the full body height.
  const vert = crease.filter((s) => near(s.x1, s.x2, 0.05))
    .map((s) => ({ x: s.x1, y1: Math.min(s.y1, s.y2), y2: Math.max(s.y1, s.y2), len: Math.abs(s.y2 - s.y1) }));
  // PDF paths arrive as many short segments; merge collinear runs by x.
  const byX = new Map<number, { y1: number; y2: number }>();
  for (const v of vert) {
    const key = [...byX.keys()].find((k) => near(k, v.x, 0.2)) ?? Number(v.x.toFixed(3));
    const cur = byX.get(key);
    byX.set(key, cur ? { y1: Math.min(cur.y1, v.y1), y2: Math.max(cur.y2, v.y2) } : { y1: v.y1, y2: v.y2 });
  }
  const runs = [...byX.entries()].map(([x, r]) => ({ x, ...r, len: r.y2 - r.y1 }));
  const longest = Math.max(0, ...runs.map((r) => r.len));
  const body = runs.filter((r) => r.len >= longest * 0.9).sort((p, q) => p.x - q.x);
  if (!body.length) {
    // No fold lines the file will admit to. The OUTLINE is still exact,
    // and the outline is what the gang-up needs - so measure it and be
    // honest that the panel structure is unknown.
    const r0 = (n: number) => Number(n.toFixed(3));
    return {
      source,
      blankMm: { width: r0(width), height: r0(height) },
      blankIn: { width: Number(mmToIn(width).toFixed(4)), height: Number(mmToIn(height).toFixed(4)) },
      counts: { cut: cut.length, crease: crease.length, other: all.length - die.length },
      panelFoldsMm: [], panelWidthsMm: [],
      bodyMm: { yMin: r0(b.minY), yMax: r0(b.maxY), height: r0(height) },
      flapsMm: { top: 0, bottom: 0, left: 0, right: 0 },
      labels,
    };
  }

  const bodyYMin = Math.min(...body.map((r) => r.y1));
  const bodyYMax = Math.max(...body.map((r) => r.y2));
  const folds: number[] = [];
  for (const r of body) if (!folds.some((f) => near(f, r.x))) folds.push(r.x);

  const r3 = (n: number) => Number(n.toFixed(3));
  return {
    source,
    blankMm: { width: r3(width), height: r3(height) },
    blankIn: { width: Number(mmToIn(width).toFixed(4)), height: Number(mmToIn(height).toFixed(4)) },
    counts: { cut: cut.length, crease: crease.length, other: all.length - die.length },
    panelFoldsMm: folds.map(r3),
    panelWidthsMm: folds.slice(1).map((f, i) => r3(f - folds[i])),
    bodyMm: { yMin: r3(bodyYMin), yMax: r3(bodyYMax), height: r3(bodyYMax - bodyYMin) },
    flapsMm: {
      top: r3(b.maxY - bodyYMax), bottom: r3(bodyYMin - b.minY),
      left: r3(folds[0] - b.minX), right: r3(b.maxX - folds[folds.length - 1]),
    },
    labels,
  };
}

export function analyzeDxf(src: string, name = 'dieline.dxf'): DielineAnalysis {
  const ents = parseDxf(src);
  const labels = ents.filter((e) => e.kind === 'text').map((e) => (e as { text: string }).text).filter(Boolean);
  return analyzeSegments(segmentsFromDxf(ents), name, labels);
}

export function analyzePdf(buf: Buffer, name = 'dieline.pdf'): DielineAnalysis {
  const { segs, roleSource } = readPdf(buf);
  return { ...analyzeSegments(segs, name), roleSource };
}

/** A measured die, in the inches the gang-up engine works in. */
export const blankFromDieline = (a: DielineAnalysis) =>
  ({ totalWidth: a.blankIn.width, totalHeight: a.blankIn.height });
