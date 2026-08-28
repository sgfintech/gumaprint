// Exact guillotine nesting for identical blanks.
//
// Every sheet in this shop is cut on a guillotine: each cut runs edge to
// edge, all the way across whatever piece is in front of the blade. That
// is a real constraint, not a modelling convenience - a packing that a
// generic rectangle packer loves is worthless if the cutter cannot
// produce it in straight passes.
//
// So: recursive best-of { cut vertically at x | cut horizontally at y |
// lay out a uniform grid in either orientation }, memoised. Cuts are only
// tried at CANONICAL positions - sums i*w + j*h - because an optimal
// guillotine cut can always be slid to sit flush against the pieces it
// separates. That turns a hopeless continuous search into a small one.
//
// The founder's own rule R5 ("most economical outs: translation, 180
// opposition, vertical offset, 2 symmetric + 1 opposite") is what this
// mechanises. The depth-2 packer it replaces found his Beaumich 3-up;
// this finds it too, and keeps going where that one stopped.

export interface Placement { x: number; y: number; w: number; h: number; rotated: boolean }

export interface NestResult {
  count: number;
  placements: Placement[];
  /** Human-readable cut plan, in the order the guillotine would run. */
  pattern: string;
  /** Fraction of the sheet covered by blanks. */
  utilisation: number;
}

const EPS = 1e-9;
const key = (W: number, H: number) => `${Math.round(W * 1000)}x${Math.round(H * 1000)}`;

/** Canonical cut offsets inside a span: every i*a + j*b that fits. */
function canonical(span: number, a: number, b: number): number[] {
  const out = new Set<number>();
  for (let i = 0; i * a <= span + EPS; i++) {
    for (let j = 0; i * a + j * b <= span + EPS; j++) {
      const v = i * a + j * b;
      if (v > EPS && v < span - EPS) out.add(Number(v.toFixed(6)));
    }
  }
  return [...out].sort((p, q) => p - q);
}

interface Node { count: number; kind: 'grid' | 'v' | 'h' | 'empty'; at?: number; rotated?: boolean; cols?: number; rows?: number; a?: Node; b?: Node }

/** Max blanks of w x h (either orientation) inside W x H, guillotine-cuttable. */
export function nest(W: number, H: number, w: number, h: number, opts: { maxNodes?: number } = {}): NestResult {
  if (!(W > 0 && H > 0 && w > 0 && h > 0)) return { count: 0, placements: [], pattern: 'invalid', utilisation: 0 };
  const memo = new Map<string, Node>();
  let budget = opts.maxNodes ?? 200_000;

  const solve = (Wc: number, Hc: number): Node => {
    const k = key(Wc, Hc);
    const hit = memo.get(k);
    if (hit) return hit;
    if (budget-- <= 0) return { count: 0, kind: 'empty' };

    // uniform grids, both orientations
    let best: Node = { count: 0, kind: 'empty' };
    const gU = Math.floor((Wc + EPS) / w) * Math.floor((Hc + EPS) / h);
    if (gU > best.count) best = { count: gU, kind: 'grid', rotated: false, cols: Math.floor((Wc + EPS) / w), rows: Math.floor((Hc + EPS) / h) };
    const gR = Math.floor((Wc + EPS) / h) * Math.floor((Hc + EPS) / w);
    if (gR > best.count) best = { count: gR, kind: 'grid', rotated: true, cols: Math.floor((Wc + EPS) / h), rows: Math.floor((Hc + EPS) / w) };

    // a cut is only worth trying if the piece could hold more than a grid
    const ceiling = Math.floor((Wc * Hc + EPS) / (w * h));
    if (best.count < ceiling) {
      for (const x of canonical(Wc, w, h)) {
        if (x < Math.min(w, h) - EPS && Wc - x < Math.min(w, h) - EPS) continue;
        const a = solve(x, Hc), b = solve(Wc - x, Hc);
        if (a.count + b.count > best.count) best = { count: a.count + b.count, kind: 'v', at: x, a, b };
        if (best.count >= ceiling) break;
      }
    }
    if (best.count < ceiling) {
      for (const y of canonical(Hc, w, h)) {
        if (y < Math.min(w, h) - EPS && Hc - y < Math.min(w, h) - EPS) continue;
        const a = solve(Wc, y), b = solve(Wc, Hc - y);
        if (a.count + b.count > best.count) best = { count: a.count + b.count, kind: 'h', at: y, a, b };
        if (best.count >= ceiling) break;
      }
    }
    memo.set(k, best);
    return best;
  };

  const root = solve(W, H);
  const placements: Placement[] = [];
  const steps: string[] = [];

  const emit = (n: Node, ox: number, oy: number, Wc: number, Hc: number, depth: number) => {
    if (n.kind === 'grid' && n.count > 0) {
      const pw = n.rotated ? h : w, ph = n.rotated ? w : h;
      for (let c = 0; c < (n.cols ?? 0); c++) {
        for (let r = 0; r < (n.rows ?? 0); r++) {
          placements.push({ x: ox + c * pw, y: oy + r * ph, w: pw, h: ph, rotated: !!n.rotated });
        }
      }
      if (n.count) steps.push(`${'  '.repeat(depth)}${n.cols}x${n.rows} ${n.rotated ? 'rotated' : 'upright'}`);
    } else if (n.kind === 'v') {
      steps.push(`${'  '.repeat(depth)}cut down at ${n.at!.toFixed(2)}"`);
      emit(n.a!, ox, oy, n.at!, Hc, depth + 1);
      emit(n.b!, ox + n.at!, oy, Wc - n.at!, Hc, depth + 1);
    } else if (n.kind === 'h') {
      steps.push(`${'  '.repeat(depth)}cut across at ${n.at!.toFixed(2)}"`);
      emit(n.a!, ox, oy, Wc, n.at!, depth + 1);
      emit(n.b!, ox, oy + n.at!, Wc, Hc - n.at!, depth + 1);
    }
  };
  emit(root, 0, 0, W, H, 0);

  return {
    count: root.count,
    placements,
    pattern: steps.filter((s) => s.trim()).join(' | ').replace(/\s+\|/g, ' |') || 'none fit',
    utilisation: W * H > 0 ? (root.count * w * h) / (W * H) : 0,
  };
}

/** Usable area after gripper and trim are taken off the parent sheet. */
export interface SheetMargins { gripper?: number; trim?: number }
export function usable(W: number, H: number, m: SheetMargins = {}): { width: number; height: number } {
  const g = m.gripper ?? 0, t = m.trim ?? 0;
  return { width: Math.max(0, W - 2 * t), height: Math.max(0, H - 2 * t - g) };
}
