// The rate book: every price the engine uses, each carrying its
// provenance and a staleness flag (PP-002: supplier prices expire;
// ALL 2022-23 archive rates are stale-by-definition until a live job
// or supplier reconfirmation refreshes them).

export interface Rate {
  value: number;
  asOf: string;      // when the founder last confirmed it
  stale: boolean;    // true = quote must surface a reconfirm warning
  source: string;    // where it came from (workbook, golden case, ...)
}

const r = (value: number, asOf: string, stale: boolean, source: string): Rate =>
  ({ value, asOf, stale, source });

export interface RateBook {
  paperPerLarge: Record<string, Rate>; // by material name
  ctpPerPlate: Rate;
  offsetFirstPer1kPerColor: Rate;
  offsetSucceedingPer1kPerColor: Rate;
  diecutFirstPer1k: Rate;
  diecutSucceedingPer1k: Rate;
  diecutMinimum: Rate;
  lamPlasticPerSqIn: Rate;
  gluingPerPc: Rate;
  bladeNewDie: Rate;      // cutting die (blade), one-off per NEW design
  stampingPerPc: Rate;
  stampingCliche: Rate;   // one-off stamping die
  embossPerPc: Rate;
  embossDie: Rate;        // one-off emboss die
  deliveryLalamove: Rate;
  damageRate: Rate;   // fraction of yield lost to damages
  finishRoundTo: Rate; // finish count rounded to nearest N (founder: 100)
  marginPct: Rate;    // 0.5 = founder's 50%
  quoteRoundStep: Rate;
}

/** Seeded from the archive + the golden case. Replace entries as the
 *  founder reconfirms with suppliers/operators — never edit history,
 *  just update value/asOf/stale. */
export const DEFAULT_RATE_BOOK: RateBook = {
  paperPerLarge: {
    'Foldcoate 18 sand': r(20.3, '~2023', true, 'workbook Paper_&_Running'),
    'Foldcoate 20 sand': r(23.6, '~2023', true, 'workbook Paper_&_Running'),
    'Carrier 18':        r(24.2, '~2023', true, 'workbook Paper_&_Running'),
    'Carrier 20':        r(26.0, '~2023', true, 'workbook Paper_&_Running'),
    'golden-case paper': r(18.0, '2026-08-27', false, 'founder golden case'),
  },
  ctpPerPlate:                  r(225, '2026-08-27', false, 'golden case'),
  offsetFirstPer1kPerColor:     r(400, '2026-08-27', false, 'golden case'),
  offsetSucceedingPer1kPerColor:r(200, '2026-08-27', false, 'golden case'),
  diecutFirstPer1k:             r(500, '2026-08-27', false, 'golden case'),
  diecutSucceedingPer1k:        r(200, '2026-08-27', false, 'golden case'),
  diecutMinimum:                r(800, '2026-08-27', false, 'founder: minimum diecut charge, applied when tiers fall below it'),
  lamPlasticPerSqIn:            r(0.007, '2026-08-27', false, 'golden case'),
  gluingPerPc:                  r(0.5, '2026-08-28', false, 'founder: settle at 0.50 for testing (2023 actual 0.35)'),
  bladeNewDie:                  r(3000, '2026-08-28', false, 'founder: ~3k today for a 15.5x21.5 / 15.5x27 bed; scales with die size; RECONFIRM with blade maker'),
  stampingPerPc:                r(0.4, '~2023', true, 'workbook Beau Mich block'),
  stampingCliche:               r(1050, '2026-08-28', false, 'founder: 900-1200 today by stamping area (midpoint); RECONFIRM'),
  embossPerPc:                  r(0.4, '~2023', true, 'workbook (rate assumed = stamping; CONFIRM)'),
  embossDie:                    r(450, '~2023', true, 'workbook Emboss column'),
  deliveryLalamove:             r(1000, '2026-08-27', false, 'golden case / workbook constant'),
  damageRate:                   r(0.05, '2026-08-27', false, 'golden case (5376 -> ~5100)'),
  finishRoundTo:                r(100, '2026-08-28', false, 'founder: always round up/down to nearest 100'),
  marginPct:                    r(0.5, '2026-08-27', false, 'founder: add the margin, 50%'),
  quoteRoundStep:               r(0.05, '2026-08-27', false, 'golden case rounding'),
};

/** Names of every stale rate a quote ACTUALLY uses - surfaced on the
 *  quote so nobody prices real money on a 2023 number without knowing.
 *  Processes the job does not use are never warned about. */
export interface RateUsage {
  lamination?: boolean;
  gluing?: boolean;
  stamping?: boolean;
  emboss?: boolean;
  delivery?: boolean;
}

export function staleRatesUsed(
  book: RateBook,
  material: string,
  used: RateUsage = { lamination: true, gluing: true, delivery: true },
): string[] {
  const out: string[] = [];
  const mat = book.paperPerLarge[material];
  if (mat?.stale) out.push(`paper: ${material} (as of ${mat.asOf})`);
  const check: [string, Rate, boolean][] = [
    ['CTP', book.ctpPerPlate, true],
    ['offset first-1k', book.offsetFirstPer1kPerColor, true],
    ['offset succeeding-1k', book.offsetSucceedingPer1kPerColor, true],
    ['diecut first-1k', book.diecutFirstPer1k, true],
    ['diecut succeeding-1k', book.diecutSucceedingPer1k, true],
    ['diecut minimum', book.diecutMinimum, true],
    ['blade (new die)', book.bladeNewDie, true],
    ['plastic lamination', book.lamPlasticPerSqIn, !!used.lamination],
    ['gluing', book.gluingPerPc, !!used.gluing],
    ['gold stamping', book.stampingPerPc, !!used.stamping],
    ['stamping cliche', book.stampingCliche, !!used.stamping],
    ['emboss', book.embossPerPc, !!used.emboss],
    ['emboss die', book.embossDie, !!used.emboss],
    ['delivery', book.deliveryLalamove, !!used.delivery],
  ];
  for (const [name, rate, isUsed] of check) {
    if (isUsed && rate.stale) out.push(`${name} (as of ${rate.asOf})`);
  }
  return out;
}
