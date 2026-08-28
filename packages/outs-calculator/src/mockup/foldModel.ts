// The fold model: the same dieline, standing up.
//
// A mockup is not a second model of the box. It is the SAME object the
// nester and the costing use, with fold angles applied - which is the
// whole reason the four pillars share one atom. Panels hang off panels,
// flaps hang off panels, every joint is a crease that exists on the flat
// blank, and folding is just walking that tree.
//
// Two skins, one geometry (his call, 2026-08-28): a client-facing render
// that sells the job, and an internal proof that shows whether the die
// actually closes. The checks below are what make the second one worth
// anything - a mockup that always looks fine proves nothing.

import { type BoxSpec, type StyleAParams, STYLE_A_DEFAULTS, toInches } from '../types.js';
import { styleABlank } from '../styleA.js';
import type { DielineAnalysis } from '../dieline/analyze.js';

export type PanelRole = 'body' | 'glue' | 'lid' | 'tuck' | 'dust' | 'bottom';
export type Anchor = 'right' | 'top' | 'bottom';

export interface FoldPanel {
  id: string;
  label: string;
  role: PanelRole;
  width: number;          // inches, along the blank
  height: number;         // inches, depth of the flap or height of the body
  /** Where this panel attaches to its parent, and how far it swings. */
  anchor: Anchor;
  foldDeg: number;        // 0 = flat, 90 = folded square to the parent
  children: FoldPanel[];
}

export interface FoldCheck {
  severity: 'error' | 'warn' | 'ok';
  what: string;
  detail: string;
}

export interface FoldModel {
  unit: 'in';
  box: { L: number; W: number; H: number };
  blank: { width: number; height: number };
  root: FoldPanel;
  checks: FoldCheck[];
  /** Set when the model came from a measured die rather than the generator. */
  measuredFrom?: string;
}

const r3 = (n: number) => Number(n.toFixed(3));

/** Style A: "top tuck end, bottom locked", panels W | L | W | L | glue. */
export function foldModelFromSpec(spec: BoxSpec, params: StyleAParams = STYLE_A_DEFAULTS): FoldModel {
  const L = toInches(spec.L, spec.unit);
  const W = toInches(spec.W, spec.unit);
  const H = toInches(spec.H, spec.unit);
  const b = styleABlank(spec, params);
  const [p1, p2, p3, p4] = b.panelWidths;

  // Flaps, per panel. The W panels carry dust flaps; one L panel carries
  // the lid and its tuck; the other L panel's top is a plain cut.
  const dust = (id: string): FoldPanel[] => [{
    id, label: 'dust flap', role: 'dust', width: 0, height: b.dustFlapDepth,
    anchor: 'top', foldDeg: 90, children: [],
  }];
  const lid = (): FoldPanel[] => [{
    id: 'lid', label: 'lid', role: 'lid', width: 0, height: b.lidDepth,
    anchor: 'top', foldDeg: 90,
    children: [{ id: 'tuck', label: 'tuck', role: 'tuck', width: 0, height: b.tuckDepth, anchor: 'top', foldDeg: 90, children: [] }],
  }];
  const bottom = (id: string, depth: number): FoldPanel => ({
    id, label: 'bottom lock', role: 'bottom', width: 0, height: depth,
    anchor: 'bottom', foldDeg: 90, children: [],
  });

  const panel = (id: string, label: string, width: number, tops: FoldPanel[], bottomDepth: number): FoldPanel => ({
    id, label, role: 'body', width: r3(width), height: r3(b.bodyHeight),
    anchor: 'right', foldDeg: 90,
    children: [...tops.map((t) => ({ ...t, width: r3(width) })), { ...bottom(`${id}-btm`, bottomDepth), width: r3(width) }],
  });

  const glue: FoldPanel = {
    id: 'glue', label: 'glue flap', role: 'glue',
    width: r3(b.glueFlapWidth), height: r3(b.bodyHeight),
    anchor: 'right', foldDeg: 90, children: [],
  };

  const side2 = panel('p4', 'back (L)', p4, [], b.bottomFlapDeepL);
  side2.children.push(glue as unknown as FoldPanel);   // glue hangs off the last panel
  const side1b = panel('p3', 'side (W)', p3, dust('p3-dust'), b.bottomFlapDeepW);
  side1b.children.push(side2);
  const front = panel('p2', 'front (L)', p2, lid(), b.bottomFlapDeepL);
  front.children.push(side1b);
  const root = panel('p1', 'side (W)', p1, dust('p1-dust'), b.bottomFlapDeepW);
  root.children.push(front);

  return {
    unit: 'in',
    box: { L: r3(L), W: r3(W), H: r3(H) },
    blank: { width: r3(b.totalWidth), height: r3(b.totalHeight) },
    root,
    checks: checkFold({ L, W, H }, b),
  };
}

/** Does this thing actually close? These are the questions a blade maker
 *  asks, and the reason the proof skin exists. */
export function checkFold(
  box: { L: number; W: number; H: number },
  b: ReturnType<typeof styleABlank>,
): FoldCheck[] {
  const out: FoldCheck[] = [];
  const { L, W, H } = box;

  // The lid folds over the opening and must reach across its W dimension.
  const lidGap = b.lidDepth - W;
  out.push(Math.abs(lidGap) < 0.02
    ? { severity: 'ok', what: 'lid reach', detail: `lid depth ${r3(b.lidDepth)}" = W, covers the opening` }
    : { severity: lidGap < 0 ? 'error' : 'warn', what: 'lid reach',
        detail: `lid depth ${r3(b.lidDepth)}" vs opening W ${r3(W)}" — ${lidGap < 0 ? `short by ${r3(-lidGap)}", the lid will not close` : `over by ${r3(lidGap)}"`}` });

  // Dust flaps swing in from opposite sides, across the L dimension.
  const dustPair = 2 * b.dustFlapDepth;
  out.push(dustPair <= L + 0.02
    ? { severity: 'ok', what: 'dust flaps', detail: `2 x ${r3(b.dustFlapDepth)}" = ${r3(dustPair)}" into ${r3(L)}" — they clear` }
    : { severity: 'warn', what: 'dust flaps',
        detail: `2 x ${r3(b.dustFlapDepth)}" = ${r3(dustPair)}" into an opening only ${r3(L)}" across — they collide by ${r3(dustPair - L)}"` });

  // The tuck folds down inside the front panel.
  out.push(b.tuckDepth <= H
    ? { severity: 'ok', what: 'tuck depth', detail: `${r3(b.tuckDepth)}" tucks inside a ${r3(H)}" wall` }
    : { severity: 'error', what: 'tuck depth', detail: `tuck ${r3(b.tuckDepth)}" is deeper than the ${r3(H)}" wall` });

  // The glue flap lands on the first panel and must not run past it.
  out.push(b.glueFlapWidth <= Math.min(L, W)
    ? { severity: 'ok', what: 'glue flap', detail: `${r3(b.glueFlapWidth)}" lands inside the ${r3(Math.min(L, W))}" panel` }
    : { severity: 'error', what: 'glue flap', detail: `${r3(b.glueFlapWidth)}" is wider than the ${r3(Math.min(L, W))}" panel it glues to` });

  // Bottom lock flaps are MEANT to overlap - that is the lock. Only flag
  // when they cannot even meet.
  const lockReach = b.bottomFlapDeepL + b.bottomFlapDeepW;
  out.push(lockReach >= Math.min(L, W)
    ? { severity: 'ok', what: 'bottom lock', detail: `flaps reach ${r3(lockReach)}" across ${r3(Math.min(L, W))}" — they interlock` }
    : { severity: 'error', what: 'bottom lock', detail: `flaps reach only ${r3(lockReach)}" across ${r3(Math.min(L, W))}" — the bottom will not lock` });

  // Panel sum vs blank width - catches an arithmetic slip anywhere above.
  const sum = b.panelWidths.reduce((a, c) => a + c, 0) + b.glueFlapWidth;
  out.push(Math.abs(sum - b.totalWidth) < 0.005
    ? { severity: 'ok', what: 'blank width', detail: `panels + glue = ${r3(sum)}" = the blank` }
    : { severity: 'error', what: 'blank width', detail: `panels + glue = ${r3(sum)}" but the blank is ${r3(b.totalWidth)}"` });

  return out;
}

/** A model built from a die we MEASURED, not one we predicted. Panel
 *  widths and flap depths come from the file; anything the file does not
 *  say is left out rather than guessed. */
export function foldModelFromDieline(a: DielineAnalysis): FoldModel {
  const IN = (mm: number) => Number((mm / 25.4).toFixed(3));
  const widths = a.panelWidthsMm.map(IN);
  const bodyH = IN(a.bodyMm.height);
  const checks: FoldCheck[] = [];
  if (!widths.length) {
    checks.push({ severity: 'warn', what: 'panel structure',
      detail: 'this file marks no fold lines, so only the outline is known — the mockup cannot be folded from it' });
  }
  const glueW = IN(a.flapsMm.left);
  const topDepth = IN(a.flapsMm.top);
  const botDepth = IN(a.flapsMm.bottom);

  const mk = (i: number, w: number): FoldPanel => ({
    id: `m${i}`, label: `panel ${i + 1}`, role: 'body',
    width: w, height: bodyH, anchor: 'right', foldDeg: 90,
    children: [
      ...(topDepth > 0.05 ? [{ id: `m${i}-top`, label: 'top flap', role: 'dust' as PanelRole, width: w, height: topDepth, anchor: 'top' as Anchor, foldDeg: 90, children: [] }] : []),
      ...(botDepth > 0.05 ? [{ id: `m${i}-btm`, label: 'bottom flap', role: 'bottom' as PanelRole, width: w, height: botDepth, anchor: 'bottom' as Anchor, foldDeg: 90, children: [] }] : []),
    ],
  });

  let root: FoldPanel | null = null;
  let cursor: FoldPanel | null = null;
  widths.forEach((w, i) => {
    const p = mk(i, w);
    if (!root) { root = p; cursor = p; } else { cursor!.children.push(p); cursor = p; }
  });
  if (cursor && glueW > 0.05) {
    (cursor as FoldPanel).children.push({
      id: 'm-glue', label: 'glue flap', role: 'glue', width: glueW, height: bodyH,
      anchor: 'right', foldDeg: 90, children: [],
    });
  }
  if (!root) {
    root = { id: 'outline', label: 'blank outline', role: 'body', width: a.blankIn.width, height: a.blankIn.height, anchor: 'right', foldDeg: 0, children: [] };
  }

  // A four-panel wrap should close: opposite panels equal, and the pairs
  // sum to the box perimeter.
  if (widths.length === 3) {
    const [p1, p2, p3] = widths;
    if (Math.abs(p1 - p3) > 0.06) {
      checks.push({ severity: 'warn', what: 'opposite panels',
        detail: `panel 1 (${p1}") and panel 3 (${p3}") should match on a rectangular carton` });
    } else {
      checks.push({ severity: 'ok', what: 'opposite panels', detail: `${p1}" = ${p3}", the wrap squares up` });
    }
    checks.push({ severity: 'ok', what: 'implied box',
      detail: `L ${p1}" x W ${p2}" x H ${bodyH}" (4th panel is the blank's end panel)` });
  }

  return {
    unit: 'in',
    box: { L: widths[0] ?? 0, W: widths[1] ?? 0, H: bodyH },
    blank: { width: a.blankIn.width, height: a.blankIn.height },
    root,
    checks,
    measuredFrom: a.source,
  };
}
