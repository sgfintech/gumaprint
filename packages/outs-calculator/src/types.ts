// Vocabulary is the founder's, verbatim: "outs", "running size",
// "top tuck end, bottom locked", W/H/L as the client supplies them.
// Every default in this package traces to a measured die file or a
// founder statement recorded in docs/OUTS-CALCULATOR-SPEC.md.

export type Unit = 'in' | 'cm';

/** Client-supplied finished box dimensions, exactly as intake asks:
 *  "W=? H=? L=?" — client may answer in inches or cm (PP-002 intake). */
export interface BoxSpec {
  L: number; // front/back panel width
  W: number; // side panel width (depth)
  H: number; // standing height (body panel height)
  unit: Unit;
}

export const CM_PER_IN = 2.54;
export const toInches = (v: number, unit: Unit): number =>
  unit === 'cm' ? v / CM_PER_IN : v;

/** Style A ("top tuck end, bottom locked") construction parameters.
 *  Values fitted from the Kensotakara die (2026-08-27); each one is
 *  FOUNDER-CONFIRMABLE and lives here, never hardcoded downstream. */
export interface StyleAParams {
  glueFlapWidth: number;      // in — measured 0.78
  tuckDepth: number;          // in — measured 0.71 (lid tuck flap)
  dustFlapDepth: number;      // in — measured 1.79 (on W panels)
  bottomFlapDeepL: number;    // in — measured 2.07 (lock flaps on L panels)
  bottomFlapDeepW: number;    // in — measured 1.97 (on W panels)
  /** Per-panel wrap allowances (candidate tacit rule, unconfirmed):
   *  panel3 (2nd W) measured +0.010; panel4 (back L) measured -0.014;
   *  body height measured +0.010 over H. */
  allowancePanel3: number;
  allowancePanel4: number;
  allowanceHeight: number;
}

export const STYLE_A_DEFAULTS: StyleAParams = {
  glueFlapWidth: 0.78,
  tuckDepth: 0.71,
  dustFlapDepth: 1.79,
  bottomFlapDeepL: 2.07,
  bottomFlapDeepW: 1.97,
  allowancePanel3: 0.010,
  allowancePanel4: -0.014,
  allowanceHeight: 0.010,
};

/** The flat blank: overall bounding size plus the panel breakdown,
 *  all in inches. Panel order is the founder's: W | L | W | L | glue. */
export interface StyleABlank {
  panelWidths: [number, number, number, number]; // W, L, W(+a3), L(+a4)
  bodyHeight: number;       // H + allowanceHeight
  lidDepth: number;         // = W (measured rule: lid depth equals W)
  tuckDepth: number;
  dustFlapDepth: number;
  bottomFlapDeepL: number;
  bottomFlapDeepW: number;
  glueFlapWidth: number;
  /** bounding box of the whole blank, flap tips included */
  totalWidth: number;
  totalHeight: number;
}

/** A stock sheet or running size, inches. */
export interface Sheet {
  width: number;
  height: number;
  name?: string;
}

export interface GangResult {
  outs: number;
  across: number;
  down: number;
  rotated: boolean; // blank rotated 90 deg on the sheet
  sheet: Sheet;
}
