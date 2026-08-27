import {
  type BoxSpec, type StyleAParams, type StyleABlank,
  STYLE_A_DEFAULTS, toInches,
} from './types.js';

/** Build the Style A ("top tuck end, bottom locked") flat blank from the
 *  client spec, using the founder's construction as measured on the
 *  Kensotakara die (docs/OUTS-CALCULATOR-SPEC.md rules R2):
 *
 *  Body row:  W | L | W(+a3) | L(+a4) | glue flap
 *  Above:     dust flaps on the W panels; tuck LID over the front L panel
 *             (lid depth = W, then tuck flap); back L panel top is a cut.
 *  Below:     locked-bottom flaps on all four panels (deeper on L).
 */
export function styleABlank(
  spec: BoxSpec,
  params: StyleAParams = STYLE_A_DEFAULTS,
): StyleABlank {
  const L = toInches(spec.L, spec.unit);
  const W = toInches(spec.W, spec.unit);
  const H = toInches(spec.H, spec.unit);

  const panelWidths: [number, number, number, number] = [
    W,
    L,
    W + params.allowancePanel3,
    L + params.allowancePanel4,
  ];
  const bodyHeight = H + params.allowanceHeight;
  const lidDepth = W; // measured: lid depth == W (tuck reaches over the opening)

  const totalWidth =
    panelWidths.reduce((a, b) => a + b, 0) + params.glueFlapWidth;

  // Vertical extent, flap tips included:
  //   tuck + lid above the fold line, body, deepest bottom flap below.
  const above = Math.max(lidDepth + params.tuckDepth, params.dustFlapDepth);
  const below = Math.max(params.bottomFlapDeepL, params.bottomFlapDeepW);
  const totalHeight = above + bodyHeight + below;

  return {
    panelWidths,
    bodyHeight,
    lidDepth,
    tuckDepth: params.tuckDepth,
    dustFlapDepth: params.dustFlapDepth,
    bottomFlapDeepL: params.bottomFlapDeepL,
    bottomFlapDeepW: params.bottomFlapDeepW,
    glueFlapWidth: params.glueFlapWidth,
    totalWidth,
    totalHeight,
  };
}
