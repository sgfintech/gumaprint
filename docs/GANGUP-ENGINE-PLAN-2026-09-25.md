# Gang-up + Mock-up Engine — Plan (2026-09-25)

**Why this exists.** The founder's real quoting chain is: Messenger intake → gang-up in
Adobe Illustrator → parent sheets and running sheets → cost every process → 50–100 %
markup + his own adjustments → ₱/pc back to the client. It takes him 30 minutes to a day,
and the gang-up step is the trade secret: the archive workbooks and quotations record only
its *outputs* (cuts per parent, outs per running, runnings bought), never the method.
The pricing engine cannot be called complete until that step is automated and the result
can be *seen* before it is priced.

**One principle.** One geometry atom — blank → placements on a running strip → strips on
the parent — feeds three consumers: the cost model, the imposition/dieline render, and the
folded mock-up. The mock-up engine is the gang-up engine's *output*, not a sibling model.
Two models of the same box will drift, and a mock-up that can drift is worthless as proof.

## 1. Inventory — what already exists in `packages/outs-calculator/src`

| founder step | module(s) | state | gap |
|---|---|---|---|
| draw the blank | `styleA.ts`, `types.ts` (`STYLE_A_DEFAULTS`) | Style A (top tuck end, bottom locked) measured on the Kensotakara die | no lid-and-base, clamshell, hinged-tray builders → cake/pastry/clamshell cannot enter the gang-up |
| stack blanks in a bed | `stack.ts` (180° interleave, `INTERLEAVE_SAVING` 0.44 in, Beaumich-measured) | proven on 3 die files | identical blanks only; interleave is a constant, not derived from flap geometry |
| running strip | `strip.ts` (running size is an OUTPUT; 15.5-wide strips of 43x31) | founder-confirmed R6 | strip width fixed at 15.5 except by param; no grain, gripper, bleed, gutter as data |
| beds on the parent | `bedPack.ts` (mixed-orientation guillotine at bed level) | proven on Beaumich (3 beds/43x31) | — |
| exact nesting | `nest/guillotine.ts` (memoised canonical-cut search) | tested | identical rectangles only |
| route | `nest/choose.ts`, `nest/sheets.ts` | parents 43x31 + 19x28 confirmed; candidates carried | other parents in the workbook (31x26, 26x34, 28x30, 36x36, 38x22, 26x17) unconfirmed |
| sheets to buy | `plan.ts` (flat extra running) | R4 | workbook shows ≈10 % / min 100 pattern — pending founder yes |
| cost | `costModel.ts`, rate book | rates confirmed 2026-08 | press cost by sheet class, lamination per running, waste rule — proposals in `docs/corpus/WORKBOOK-TRUTHS-2026-09-25.md` |
| markup | `pricing.ts` ×1.5, ceil 0.05 | — | founder says 50–100 % + "add-minus tricks"; workbook median ×1.9 |
| mock-up | `mockup/foldModel.ts` (fold tree + `checkFold`) | Style A only | **no renderer** — nothing to look at |
| read a die file | `dieline/analyze.ts` (DXF/PDF), `dieline/cli.ts` | measures blank, panels, flaps, gang on 43x31 | quotes it as `L:1,W:1,H:1` with the die as the bed — fine for validation, not for intake |

Tests: `stack`, `strip`, `bedpack`, `nest`, `plan`, `costmodel`, `quote`, `mockup`,
`dieline`, `golden-rejuv`, `corpus1-dalya`, `validate-pastry`.

## 2. Target shape

```
src/
  blanks/            one builder per construction, all returning a Blank
    styleA.ts        (move) top tuck end, bottom locked
    lidAndBase.ts    2 blanks: lid + base (tray with glued or locked corners)
    clamshell.ts     1 blank: hinged lid + base, front lock
    hingedTray.ts    if founder says cake boxes are sometimes 1-piece
    index.ts         buildBlanks(spec, style, params) -> Blank[]
  gangup/
    stack.ts, strip.ts, bedPack.ts, nest/*   (existing, moved)
    multi.ts         gang a SET of blanks (lid + base) on one strip, or split across strips
    layout.ts        emits Layout { placements[], stripSize, stripsPerParent, parent }
  render/
    imposition.ts    SVG of the running strip / parent with every placement (his artboard)
    dieline.ts       SVG + DXF of one blank (cut / crease layers) for the blade maker
    folded.ts        SVG of the fold model standing up (client-facing + internal proof)
  pricing/
    rules.ts         founder-owned markup bands + named adjustments (never bundled into the Worker)
```

### Layout — the contract every consumer reads

```ts
interface Placement { blankId: string; x: number; y: number; rot: 0 | 90 | 180 | 270 }
interface Layout {
  parent: { w: number; l: number };            // 43 x 31
  strip:  { w: number; l: number };            // running size, an OUTPUT
  stripsPerParent: number;                     // cuts per parent
  placements: Placement[];                     // outs per strip = placements.length
  blanks: Record<string, Blank>;               // geometry each placement refers to
  notes: string[];                             // "interleaved 180°", "grain across", ...
}
```

Cost reads `stripsPerParent` and `placements.length`. Render reads `placements` +
`blanks`. Mock-up reads `blanks` only. Nobody recomputes anything.

## 3. Validation — the workbook as a regression suite

Every workbook block in `docs/corpus/workbook-blocks-2026-09-25.json` that carries a box
size is a gang-up answer without the method. The engine must reproduce these before it
prices anything on `auto`:

| box | parent | expected | source block |
|---|---|---|---|
| cake 12x12x3.5 (lid-and-base) | 43x31 | 1 out/strip, 1 cut/parent | workbook |
| cake 11x9x3 | 43x31 | 1 out, 1 cut | workbook |
| pastry 10x10x5 | 43x31 | 1 out, 1 cut | workbook |
| pastry 6x9x2 | 43x31 | 2 out, 1 cut (2k) · 3 out, 4 cuts (5k) | workbook |
| pastry 7x7x2 | 43x31 | 2 out, 1 cut | workbook |
| soap 12x6x6 | 43x31 | 2 out, 2 cuts | workbook |
| soap 4.4x3.5x2.25 | 43x31 | 8 out, 4 cuts | workbook |
| soap 6.2x6.2x3 cm | 43x31 | 3–4 out, 2 cuts | workbook |
| choco 6.2x6.2x3 cm | 43x31 | 6 out, 4 cuts | workbook |
| **clamshell 6.3x6.2x2.5 (founder gang-up, 2026-09-26)** | 43x31 | **2 outs, 1 per running, 2,100 large for 4,000 — reproduced by `blanks/clamshell.ts`** | his Illustrator artboard + costing block |
| Beaumich (die) | 43x31 | 3 up in 15.5x27, 3 beds/parent | die file |
| Dalya, Rejuv, Kensotakara (dies) | 43x31 | per existing golden tests | die files |

Rule: a miss is never patched with a fudge factor. It is logged as a question, the founder
answers with the rule he actually uses, the rule lands in code with the row as its test.
Perfume rows (parent only, no box size) stay out until sizes are recovered.

Going forward: every Illustrator gang-up the founder still does by hand is exported as
SVG/PDF and dropped on `npm run die` — a new ground-truth layout at zero extra effort.

## 4. Order of work — each step ends green against §3

1. **Blank builders** — lid-and-base and clamshell (needs interview §5). Done when the
   four cake/pastry rows and the Boncodin/Brent clamshell sizes produce blanks with
   founder-approved dimensions.
2. **Gang-up v2** — multi-blank layout emitting `Layout`; lid + base together or split.
   Done when every §3 row matches outs and cuts.
3. **Render** — imposition SVG, dieline SVG/DXF, folded SVG from the same `Layout`.
   Done when the founder looks at the 12x12x3.5 imposition and says "that's how I'd lay
   it".
4. **Costing rewire** — press cost by sheet class, lamination per running, waste rule,
   route chooser fed by `Layout`. Done when workbook `total_cost` is reproduced within
   ±5 % on the §3 rows (2022–23 rates).
5. **Pricing rules** — markup bands per family/quantity and the founder's named
   adjustments in `pricing/rules.ts`; Front Desk `hold` tier reads the engine draft +
   library comparables. Done when the founder approves three live drafts unedited.
6. **Graduation** — per family, `hold` → `auto` when the library holds enough *won*
   entries in the size class and the engine lands within ±10 % of them.

## 5. Interview — construction questions (founder answers go here, then into code)

**Lid-and-base (cake / pastry)**
1. Lid inner size = base outer + how much clearance per side (⅛"? 3 mm?) — same on L and W?
2. Lid height vs base height: lid = full base height (telescoping), a fixed depth
   (e.g. 1.5"), or a fraction?
3. Corners: glued (glue flaps on the short walls) or locked/tucked (no glue, "1-2-3
   bottom" style)? Same answer for lid and base?
4. Is the window on the lid top panel only? Standard window inset from the edge?
5. Lid and base ganged on the SAME running strip, or separate strips/parents? Same board
   (FC20) for both?

**Clamshell**
6. One blank: base tray + hinged lid tray + front lock tab? Which wall is the hinge —
   the long side (L) or the short side (W)? Lock: tuck tab into a slot, or friction?

**Sheet & press (for §4)**
7. Which of 31x26, 26x34, 28x30, 36x36, 38x22, 26x17 do you actually stock/buy today?
8. Big press sheet size (4-colour machine) — max and typical running size?
9. Grain: do you insist on grain along the box height, or take whatever fits?
10. Gripper margin and gutter you leave in Illustrator (inches or mm)?

## 6. Out of scope (deliberately)

- Learning the gang-up from prices. The engine is physics; prices are evidence.
- Ganging *different jobs* on one sheet (combo runs). Later, once single-job ganging is
  proven.
- A GUI. The founder's first look is an SVG opened in a browser; the admin console can
  host it after that.
