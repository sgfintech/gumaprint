# Calibration — clamshell 6.3 x 6.2 x 2.5, 4,000 pcs (2026-09-26)

The first job where the founder's **live** computation and his **own gang-up
drawing** sit next to the engine's draft. Source: his spreadsheet block
"Telegram Test" (rows 208–213) and his Illustrator artboard "43x31 — LARGE
PAPER", both shared 2026-09-26.

## His gang-up

One-piece clamshell blank, hinge on the long side, front locked, no glue.
Rows top→bottom: lid front wall (H) · lid top · hinge/back wall (H) · base
bottom · base front wall + lock. Side walls H wide; outer lock flaps (H wide,
full length) on the base row only; H×H corner flaps at the lid's front and
hinge corners. For 6.3 × 6.2 × 2.5 the blank is ≈ 16.3 × 20.15 in →
**2 outs on 43x31**, 1 per running (21.5 × 31).

Engine after `src/blanks/clamshell.ts`: blank 16.30 × 20.15, 2 up on 43x31,
1 per running, 2 runnings per large. **Layout reproduced.**

## His final costing (₱25/pc, third pass) vs the engine, same layout

Lamination, corrected twice and now settled by the founder:
**running sheet 22.5 × 18 = 405 sq in × ₱0.007/sq in = ₱2.835 per running sheet,
× 4,200 running sheets bought = ₱11,886.** Cost 64,836 → ₱25/pc (100,000, ×1.54).

So the engine's original *shape* (per sq-in of the running sheet) was right; two things
were not: it measured the blank's bounding box instead of the running sheet, and it
counted runnings needed instead of runnings bought. The per-large-sheet shape I built
after his second pass was wrong and has been removed.

| line | founder | engine (his rates, running 22.5×18) | note |
|---|---|---|---|
| Paper | 2,100 × 20 = 42,000 | 42,000 | ✓ |
| CTP | 350 × 4 = 1,400 | 1,400 | ✓ |
| Running 1st 1k | 1,600 | 1,600 | ✓ (400/colour) |
| Running succeeding | 3 × 1,000 = 3,000 | 4 × 1,000 = 4,000 | tier rounding — Q6 |
| Blade | 3,500 | 3,500 | ✓ |
| Diecut | 500 + 3 × 150 = 950 | 500 + 4 × 150 = 1,100 | tier rounding — Q6 |
| Lamination | 405 × 0.007 × 4,200 = 11,886 | 11,907 | ✓ (he rounded 2.835 → 2.83) |
| Lalamove | 500 | 500 | ✓ |
| Gluing | 0 | (no line) | ✓ clamshell |
| **Cost** | **64,836** | **66,007** | +1.8 % |
| Price/pc | ₱25.00 (×1.54) | ₱24.80 (×1.5, ceil 0.05) | within band |

**Tier rounding (Q6)** is the remaining 1.8 %: he charged 1st 1k + 3 succeeding on 4,200
runnings bought; the engine tiers all 4,200 (1st + 4). His 2022 workbook went both ways
(1,100 → 1st + 1; 5,100 → 1st + 4). Judgement, not data — engine stays conservative
until he states the rule.

**Terminology (founder, 2026-09-26).** *Waste* = the trim offcut of the 43x31 after the
paper cutter (2-up on 22.5×18 leaves a large one; 4-up on 21.5×15.5 leaves none). It never
goes through lamination, press or die; its cost is already in the paper line. The 100–200
extra runnings are the **allowance** — full running sheets that go through every
process. Lamination counts needed + allowance (4,000 + 200 = 4,200), never offcuts.

**Process order (founder, 2026-09-26):** print → laminate → stamping / emboss (if any) →
diecut → gluing. The allowance is carried from the press onward because every later
stage can spoil sheets; lamination therefore always sees needed + allowance. Finishes
(foil, emboss) sit on top of the lamination — relevant to the mock-up render order too.

**Knock-on effect, deliberately accepted:** counting lamination on runnings bought
(needed + allowance) moves the August golden case (Rejuv, 5k cosmetics) from his
notepad's 23,390 to 23,670 (+280 = 125 allowance runnings × 13×24.5 × 0.007) and the
pastry validation from −0.2 % to +1.5 %. Both tests updated with the reason. The
founder's instruction: "correct it now rather than later."

**Open: the running-sheet size in auto mode (Q7).** For this job his running sheet is
22.5 × 18 around a 16.3 × 20.15 blank — margins of ~2.4" and ~1.7". Auto mode still
uses the blank's bounding box as the bed, so an auto quote for this job laminates 328 sq
in instead of 405 (−19 % on that line). The rule (gripper + side lay + trim per press) is
his to state; until then faithful `layout` carries the real running size.

## What changed in the engine (2026-09-26)

- `src/blanks/clamshell.ts` — clamshell blank from his drawing; `quoteJob({ style: 'clamshell' })`
  uses it and drops gluing; Front Desk routes "clamshell" specs through it.
- Lamination = running-sheet area × per-sq-in rate × **runnings bought** (quote and
  route chooser). `lamPlasticPerLarge` removed.
- Tests: `test/clamshell.test.ts` (7), golden Rejuv and pastry updated to the bought basis.
  165/165 green.

## Rate book entries to make (his numbers, 2026-09-26) — run in the console or:

```
npm run rates paper "Foldcoate 18 sand" 20 by=Sam why="Telegram test 2026-09-26"
npm run rates set ctpPerPlate 350 by=Sam why="Telegram test 2026-09-26"
npm run rates set bladeNewDie 3500 by=Sam why="Telegram test 2026-09-26"
npm run rates set diecutSucceedingPer1k 150 by=Sam why="Telegram test 2026-09-26"
npm run rates set offsetSucceedingPer1kPerColor 250 by=Sam why="1,000 per 1k for 4 colours"
npm run rates set lamPlasticPerSqIn 0.007 by=Sam why="reconfirmed 2026-09-26"
npm run rates set deliveryLalamove 500 by=Sam why="this job; per-trip table later"
```

(Paper assumes Q4 = FC18. The Worker reads these from Neon on every delivery, so
no deploy is needed for a rate change.)

## Open questions

- Q1 "Bed 125 · 500 · 2500" — the three uncosted cells after Paper.
- Q3 Running 1st 1k row 1 = 500 but total = 1,600 (= 400 × 4): 400 or 500 today?
- Q4 Paper ₱20/large — FC18?
- Q5 Lock tab depth on the base front wall (drawing reads ~¼") — confirm.
- Q6 Tier rounding: charge the waste thousand or not?
- Q7 Running-sheet margins in auto mode (22.5 × 18 around a 16.3 × 20.15 blank — per press?).
- ~~Q2 Lamination~~ — settled: running-sheet area × 0.007/sq in × runnings bought.

## Library

Three passes filed for `clamshell-box 6.3x6.2x2.5in · 4,000`: ₱20 and ₱22 (superseded),
**₱25 (final)**. The JSON keeps all three until a `supersede` command exists; the ₱25 row
is the one comparables should trust.

---

# Test ledger (the Telegram test set)

## Test #1 — clamshell 6.3×6.2×2.5, 1,000 pcs → founder ₱35/pc

| line | founder | engine | note |
|---|---|---|---|
| Paper | 600 × 20 = 12,000 | 12,000 | 500 needed + 100 allowance large ✓ |
| CTP | 1,400 | 1,400 | ✓ |
| Running | 1st 1k only = 1,600 | 1,600 | ✓ — **1,200 bought, tiered on 1,000 needed** |
| Succeeding | 0 | 0 | ✓ |
| Blade | 3,500 | 3,500 | ✓ |
| Diecut | **850** (minimum) | 850 | tier 500 → minimum ₱850 (his note: "min if below 1000 pcs, the min payment is 850") ✓ |
| Lamination | 1,200 × 2.83 = 3,396 | 3,402 | ✓ (2.835 vs 2.83) |
| Lalamove | 500 | 500 | ✓ |
| Gluing | 0 | — | ✓ |
| **Cost** | **23,246** | **23,252** | ₱6 = his 2.83 vs 2.835 ✓ |
| Price/pc | ₱35 (×1.51) | ₱34.90 | |

**Rules settled by this test:**
- **Minimum charge per finishing process = ₱850** (diecut, and "same thing for stamping /
  emboss / lamination"). Was 800 in the Aug rule. Rate book: `diecutMinimum` 850 +
  new `lamMinimum`, `stampingMinimum`, `embossMinimum` 850, each applied when the
  computed line falls below it (Q8 and Q9 closed — the ₱350 was 850 − 500).
- **Q6 closed:** press and diecut tiers count the runnings
*needed* (1,000 → 1st 1k only; 4,000 → 1st + 3), never the allowance runnings. Applied
to `quote.ts` and the route chooser; test #0 (4,000 pcs) now reproduces 64,836 within ₱21.

**Observed, not yet a rule (Q10):** the allowance was **100 large sheets** on both jobs
(600 = 500 + 100; 2,100 = 2,000 + 100), i.e. 200 runnings at 2 per large. The engine's
default is a flat 125 runnings (Aug, Rejuv at 3 per large). Is the allowance "100 large"
regardless of quantity and outs?

## Open questions after test #1

- Q1 "Bed 125 · 500 · 1200" — the uncosted cells (1200 here = runnings bought?).
- Q3 Running 1st 1k row 1 = 500 but total = 1,600: 400 or 500 per colour today?
- Q4 Paper ₱20/large — FC18?
- Q5 Lock tab depth ≈ ¼" — confirm.
- Q7 Running-sheet margin rule (22.5 × 18 around 16.3 × 20.15: gripper + flaps, by instinct).
- Q10 Allowance = 100 large sheets, always?
- ~~Q2~~ lamination · ~~Q6~~ tiers · ~~Q8~~ ₱350 = diecut minimum · ~~Q9~~ minimum 850 — settled.
