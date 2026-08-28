// R5/R6 core: how many RUNNING BEDS fit on a large parent sheet.
//
// The founder's "3 layouts: 2 symmetrical, one opposite" is a GUILLOTINE
// packing with MIXED ORIENTATION - and it happens at the BED level, not
// the blank level. Proven by the Beaumich job (2023):
//   bed 15.5 x 27, parent 43 x 31
//   - two beds upright side by side  (2 x 15.5 = 31 wide, 27 long)
//   - the leftover 31 x 16 strip takes ONE MORE bed rotated 90 deg
//     (27 wide <= 31, 15.5 long <= 16)
//   => 3 beds per large sheet, which is exactly what his workbook
//      implies (575 large x 3 beds x 3 outs = 5,175 pcs).
// A uniform-orientation packer only finds 2 - and would have overstated
// his paper cost by 50%. THIS is the step the founder says makes or
// breaks the quotation.

export interface Parent { width: number; length: number }

export interface BedPacking {
  count: number;
  pattern: string; // human-readable: what the cut plan is
}

const uniform = (W: number, H: number, bw: number, bh: number) => {
  const a = Math.floor(W / bw) * Math.floor(H / bh);
  const b = Math.floor(W / bh) * Math.floor(H / bw);
  return a >= b
    ? { count: a, pattern: `${Math.floor(W / bw)}x${Math.floor(H / bh)} upright` }
    : { count: b, pattern: `${Math.floor(W / bh)}x${Math.floor(H / bw)} rotated` };
};

/** Guillotine packing with rotation, depth-limited (depth 2 is enough for
 *  the founder's observed 2+1 patterns; depth 3 catches rarer splits). */
export function packBeds(
  parentW: number,
  parentH: number,
  bedW: number,
  bedH: number,
  depth = 2,
): BedPacking {
  if (bedW <= 0 || bedH <= 0) return { count: 0, pattern: 'invalid bed' };
  let best = uniform(parentW, parentH, bedW, bedH);
  if (depth <= 0) return best;

  const cuts = (extent: number) => {
    const set = new Set<number>();
    for (const d of [bedW, bedH]) {
      for (let k = 1; k * d < extent; k++) set.add(Number((k * d).toFixed(4)));
    }
    return [...set];
  };

  for (const x of cuts(parentW)) {
    const l = packBeds(x, parentH, bedW, bedH, depth - 1);
    const r = packBeds(parentW - x, parentH, bedW, bedH, depth - 1);
    if (l.count + r.count > best.count) {
      best = { count: l.count + r.count, pattern: `cut at ${x}" across | ${l.pattern} + ${r.pattern}` };
    }
  }
  for (const y of cuts(parentH)) {
    const t = packBeds(parentW, y, bedW, bedH, depth - 1);
    const b = packBeds(parentW, parentH - y, bedW, bedH, depth - 1);
    if (t.count + b.count > best.count) {
      best = { count: t.count + b.count, pattern: `cut at ${y}" along | ${t.pattern} + ${b.pattern}` };
    }
  }
  return best;
}

/** Beds per large sheet, trying the parent both ways round. */
export function bedsPerLarge(
  bedW: number,
  bedH: number,
  parent: Parent = { width: 31, length: 43 },
): BedPacking {
  const a = packBeds(parent.width, parent.length, bedW, bedH);
  const b = packBeds(parent.length, parent.width, bedW, bedH);
  return b.count > a.count ? b : a;
}
