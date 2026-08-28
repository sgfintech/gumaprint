// One geometry type for every dieline source. A die is a set of straight
// segments on three roles - cut, crease, and everything else (dimension
// arrows, registration marks, the template's own header). Arcs and
// beziers are flattened on the way in, because nothing downstream cares
// about curvature: the gang-up packs a bounding box, and the panel
// structure comes from straight folds.

export type Role = 'cut' | 'crease' | 'other';
export interface Seg { role: Role; x1: number; y1: number; x2: number; y2: number }

export const MM_PER_IN = 25.4;
export const mmToIn = (mm: number) => mm / MM_PER_IN;
export const ptToMm = (pt: number) => (pt / 72) * MM_PER_IN;

export interface Box { minX: number; minY: number; maxX: number; maxY: number }

export function extentOf(segs: Seg[]): Box {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of segs) {
    minX = Math.min(minX, s.x1, s.x2); maxX = Math.max(maxX, s.x1, s.x2);
    minY = Math.min(minY, s.y1, s.y2); maxY = Math.max(maxY, s.y1, s.y2);
  }
  return { minX, minY, maxX, maxY };
}

/** Colour is how every die in the trade marks intent: red cuts, green
 *  creases. Tolerant match - "close enough to red" is red. */
export function roleFromRgb(r: number, g: number, b: number): Role {
  if (r > 0.6 && g < 0.4 && b < 0.4) return 'cut';
  if (g > 0.6 && r < 0.4 && b < 0.4) return 'crease';
  return 'other';
}

/** Flatten a cubic bezier into segments. */
export function bezier(
  x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, n = 8,
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t;
    pts.push([
      u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
      u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
    ]);
  }
  return pts;
}

/** Flatten an arc (degrees, CCW) into segments. */
export function arcPoints(cx: number, cy: number, r: number, a1: number, a2: number, step = 5): [number, number][] {
  let e = a2; while (e < a1) e += 360;
  const pts: [number, number][] = [];
  for (let a = a1; a < e; a += step) {
    const t = (a * Math.PI) / 180;
    pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
  }
  const t = (e * Math.PI) / 180;
  pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
  return pts;
}

export function chain(pts: [number, number][], role: Role): Seg[] {
  const out: Seg[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    out.push({ role, x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1] });
  }
  return out;
}
