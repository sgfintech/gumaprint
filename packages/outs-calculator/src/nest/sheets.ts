// Parent sheets and presses - as DATA, and only what he has actually said.
//
// This is the variable that was missing when the engine failed the pastry
// box at volume. It modelled ONE parent (43x31) and ONE route, so cost
// stayed near-linear in quantity and the price could not fall the way his
// real ladder falls. In his own words: "when I got the 2M pcs boxes, I
// opted for the 4color machine, compared to small quantities PO jobs that
// normally goes to small machine operators, 19x28 machines."
//
// Same discipline as the rate book and the shop policy: an entry is
// `confirmed` only when he said it. Candidates are carried so the chooser
// can SHOW him what a different route would be worth, but they never
// price a live quote unless he turns them on.

export interface ParentSheet {
  name: string;
  width: number;        // inches
  height: number;
  /** Rate-book key for the paper price, when the shop buys this size. */
  rateKey?: string;
  confirmed: boolean;
  source: string;
}

export interface Press {
  name: string;
  maxSheetW: number;    // largest sheet the press will take, inches
  maxSheetH: number;
  minSheetW: number;    // smallest it will grip
  minSheetH: number;
  colors: number;       // heads: 1 = small shop, 4 = the big machine
  confirmed: boolean;
  source: string;
}

/** 43x31 is the only parent he has confirmed. Everything else is here so
 *  the chooser can quantify what asking his supplier would be worth. */
export const PARENT_SHEETS: ParentSheet[] = [
  { name: '43x31', width: 43, height: 31, rateKey: '', confirmed: true,
    source: 'founder: the supplier large sheet, inches ("43x31 my mistake")' },
  { name: '25x38', width: 25, height: 38, confirmed: false, source: 'CANDIDATE - common trade size; confirm with his paper supplier' },
  { name: '23x35', width: 23, height: 35, confirmed: false, source: 'CANDIDATE - common trade size; confirm' },
  { name: '28x40', width: 28, height: 40, confirmed: false, source: 'CANDIDATE - big-press stock; confirm' },
];

export const PRESSES: Press[] = [
  { name: 'small 19x28', maxSheetW: 19, maxSheetH: 28, minSheetW: 6, minSheetH: 8, colors: 1, confirmed: true,
    source: 'founder: "small quantities PO jobs that normally goes to small machine operators, 19x28 machines"' },
  { name: 'big 4-colour', maxSheetW: 43, maxSheetH: 31, minSheetW: 12, minSheetH: 15, colors: 4, confirmed: false,
    source: 'CANDIDATE - he routed the 2M-pc job to "the 4color machine"; ASK: what sheet size does it take?' },
];

export const fitsPress = (w: number, h: number, p: Press): boolean =>
  ((w <= p.maxSheetW && h <= p.maxSheetH) || (h <= p.maxSheetW && w <= p.maxSheetH))
  && Math.min(w, h) >= Math.min(p.minSheetW, p.minSheetH);

export interface BedOption {
  width: number; height: number;
  cols: number; rows: number;
  rotated: boolean;      // blank laid on its side within the bed
  interleaved: boolean;  // rows meshed 180deg (R3/R5) instead of stacked
  upsPerBed: number;
}

/** R6, mechanised: the BED IS AN OUTPUT of the gang-up. Beds are not
 *  arbitrary rectangles and they are not equal splits of the parent -
 *  they are exactly what a grid of blanks needs, which is why his
 *  Beaumich bed came out 15.5x27 and his standard one 15.5x21.5.
 *
 *  Two heights per grid: plain stacking, and rows meshed 180deg so the
 *  lock flaps interleave (R3) - the thing that makes 3 x 9.29" blanks
 *  fit a 27" bed. */
export function bedOptions(
  blankW: number, blankH: number, press: Press,
  opts: { maxCols?: number; maxRows?: number; interleaveSaving?: number } = {},
): BedOption[] {
  const maxCols = opts.maxCols ?? 8, maxRows = opts.maxRows ?? 8;
  const saving = opts.interleaveSaving ?? 0;
  const out: BedOption[] = [];
  const push = (w: number, h: number, cols: number, rows: number, rotated: boolean, interleaved: boolean) => {
    if (w <= 0 || h <= 0) return;
    if (!fitsPress(w, h, press)) return;
    out.push({
      width: Number(w.toFixed(4)), height: Number(h.toFixed(4)),
      cols, rows, rotated, interleaved, upsPerBed: cols * rows,
    });
  };
  for (const rotated of [false, true]) {
    const bw = rotated ? blankH : blankW;
    const bh = rotated ? blankW : blankH;
    for (let cols = 1; cols <= maxCols; cols++) {
      for (let rows = 1; rows <= maxRows; rows++) {
        push(cols * bw, rows * bh, cols, rows, rotated, false);
        // Interleaving is NOT a free geometric trick - it works because
        // the lock flaps at the head and foot of a blank mesh when the
        // next blank is turned 180deg. That only happens along the
        // blank's own height axis, so a rotated bed gets no saving.
        if (saving > 0 && rows > 1 && !rotated) {
          push(cols * bw, rows * bh - (rows - 1) * saving, cols, rows, rotated, true);
        }
      }
    }
  }
  return out;
}
